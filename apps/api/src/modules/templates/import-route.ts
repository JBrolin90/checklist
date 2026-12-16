import type { FastifyInstance } from 'fastify';
import {
  SUPPORTED_LOCALES,
  templateImportRequestSchema,
  type SupportedLocale,
  type TemplateImportPayload,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { badRequest, HttpError, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';

function readMultipartField(fields: Record<string, unknown>, key: string): string | undefined {
  const entry = fields[key];
  if (entry && typeof entry === 'object' && 'value' in entry && typeof entry.value === 'string') {
    const trimmed = entry.value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}

function classifyParseError(err: unknown): HttpError {
  const message = err instanceof Error ? err.message : String(err);
  const isUserDocError =
    message.includes('Unsupported template file extension') ||
    message.includes('Invalid JSON') ||
    message.includes('no extractable text') ||
    message.includes('contains no non-empty rows') ||
    message.includes('is empty') ||
    message.includes('Invalid ZIP') ||
    message.includes('does not contain') ||
    (err instanceof Error && err.name === 'ZodError');

  if (isUserDocError) {
    return badRequest(message);
  }
  return new HttpError(502, 'LLM_PARSE_FAILED', message);
}

async function resolveImportLinks(
  ctx: ApiContext,
  tenantId: string,
  payload: TemplateImportPayload,
): Promise<{
  links: Array<{ jobTypeId: string; isDefault: boolean }>;
  primaryJobType: Awaited<ReturnType<ApiContext['repos']['master']['findJobTypeById']>>;
  isLegacySingleTarget: boolean;
}> {
  if (payload.jobTypeLinks && payload.jobTypeLinks.length > 0) {
    let firstJt = null;
    for (const link of payload.jobTypeLinks) {
      const jt = await ctx.repos.master.findJobTypeById(tenantId, link.jobTypeId);
      if (!jt) throw notFound('Job type not found');
      if (!firstJt) firstJt = jt;
    }
    return { links: payload.jobTypeLinks, primaryJobType: firstJt, isLegacySingleTarget: false };
  }

  const ids = new Set<string>();
  let primaryJobType: Awaited<ReturnType<ApiContext['repos']['master']['findJobTypeById']>> = null;

  const addJobType = (jt: Awaited<ReturnType<ApiContext['repos']['master']['findJobTypeById']>>) => {
    if (!jt) throw notFound('Job type not found');
    if (!primaryJobType) primaryJobType = jt;
    ids.add(jt.id);
  };

  for (const id of payload.jobTypeIds ?? []) {
    addJobType(await ctx.repos.master.findJobTypeById(tenantId, id));
  }
  if (payload.jobTypeId) {
    addJobType(await ctx.repos.master.findJobTypeById(tenantId, payload.jobTypeId));
  }
  for (const code of payload.jobTypeCodes ?? []) {
    addJobType(await ctx.repos.master.findJobTypeByCode(tenantId, code));
  }
  if (payload.jobTypeCode) {
    addJobType(await ctx.repos.master.findJobTypeByCode(tenantId, payload.jobTypeCode));
  }

  const isLegacySingleTarget =
    !payload.jobTypeIds?.length &&
    !payload.jobTypeCodes?.length &&
    Boolean(payload.jobTypeId || payload.jobTypeCode);

  const links = Array.from(ids).map((jobTypeId) => ({ jobTypeId, isDefault: true }));
  return { links, primaryJobType, isLegacySingleTarget };
}

export async function registerTemplateImportRoute(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.post(
    '/api/v1/templates/parse-document',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const file = await request.file();
      if (!file) {
        throw badRequest('Multipart template document upload is required');
      }

      const buffer = await file.toBuffer();
      if (buffer.length === 0) {
        throw badRequest('Uploaded template file is empty');
      }

      const templateName = readMultipartField(file.fields, 'templateName');
      const rawLang = readMultipartField(file.fields, 'defaultSourceLanguage');
      let defaultSourceLanguage: SupportedLocale | undefined;
      if (rawLang) {
        if (!(SUPPORTED_LOCALES as readonly string[]).includes(rawLang)) {
          throw badRequest(`Invalid defaultSourceLanguage "${rawLang}"`);
        }
        defaultSourceLanguage = rawLang as SupportedLocale;
      }

      const allJobTypes = await ctx.repos.master.listJobTypes(actor.tenantId);

      try {
        const parsed = await ctx.templateDocumentParser(buffer, file.filename || 'upload.txt', {
          templateName,
          defaultSourceLanguage,
          availableJobTypes: allJobTypes.map((jt) => ({ code: jt.code, name: jt.name })),
        });

        const codeToId = new Map(allJobTypes.map((jt) => [jt.code.toLowerCase(), jt.id]));
        const suggestedJobTypeIds = (parsed.draft.jobTypeCodes ?? [])
          .map((code) => codeToId.get(code.toLowerCase()))
          .filter((id): id is string => Boolean(id));

        return {
          extractedFormat: parsed.extractedFormat,
          draft: parsed.draft,
          suggestedJobTypeIds,
        };
      } catch (err: unknown) {
        throw classifyParseError(err);
      }
    },
  );

  app.post(
    '/api/v1/templates/import',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const { payload, dryRun, mode } = parseOrThrow(templateImportRequestSchema, request.body);
      const { links, primaryJobType, isLegacySingleTarget } = await resolveImportLinks(
        ctx,
        actor.tenantId,
        payload,
      );

      let targetTemplate = payload.templateId
        ? await ctx.repos.template.findTemplateById(actor.tenantId, payload.templateId)
        : null;
      if (payload.templateId && !targetTemplate) {
        throw notFound('Template not found');
      }

      if (!targetTemplate && isLegacySingleTarget && mode !== 'create' && primaryJobType) {
        targetTemplate =
          (await ctx.repos.template.findDefaultTemplateByJobType(
            actor.tenantId,
            primaryJobType.id,
          )) ??
          (await ctx.repos.template.findTemplateByJobType(actor.tenantId, primaryJobType.id));
      }

      const action = targetTemplate ? 'update' : 'create';

      if (dryRun) {
        return reply.status(200).send({
          dryRun: true,
          action,
          jobType: primaryJobType,
          jobTypes: links,
          templateName: payload.templateName,
          itemCount: payload.items.length,
          items: payload.items,
        });
      }

      const template = targetTemplate
        ? (await ctx.repos.template.updateTemplate(actor.tenantId, targetTemplate.id, {
            name: payload.templateName,
            defaultSourceLanguage: payload.defaultSourceLanguage,
            isActive: true,
          }))!
        : await ctx.repos.template.createTemplate(actor.tenantId, {
            name: payload.templateName,
            defaultSourceLanguage: payload.defaultSourceLanguage,
            jobTypeLinks: links,
          });

      if (targetTemplate && links.length > 0) {
        await ctx.repos.template.setTemplateJobTypes(actor.tenantId, template.id, links);
      }

      const items = await ctx.repos.template.replaceTemplateItems(
        actor.tenantId,
        template.id,
        payload.items.map((item) => ({
          itemKey: item.itemKey,
          sectionName: item.sectionName ?? null,
          sourceLanguage: item.sourceLanguage,
          sourceText: item.sourceText,
          instructions: item.instructions ?? null,
          prerequisites: item.prerequisites ?? null,
          frequencyType: item.frequencyType ?? 'every_visit',
          cadenceInterval: item.cadenceInterval ?? null,
          cadenceOffset: item.cadenceOffset ?? null,
          calendarUnit: item.calendarUnit ?? null,
          estimatedMinutes: item.estimatedMinutes ?? 0,
          sortOrder: item.sortOrder,
        })),
      );

      const savedLinks = await ctx.repos.template.listTemplateJobTypes(actor.tenantId, template.id);
      return reply.status(action === 'create' ? 201 : 200).send({
        dryRun: false,
        action,
        template,
        jobTypes: savedLinks.map((l) => ({ jobTypeId: l.jobTypeId, isDefault: l.isDefault })),
        items,
      });
    },
  );
}
