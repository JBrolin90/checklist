import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  createCatalogItemSchema,
  createEmployeeRecordSchema,
  setRoomBlockItemLinksSchema,
  updateCatalogItemSchema,
  updateEmployeeRecordSchema,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { resolveViewerLanguage } from '../translations/service.js';
import { toLocale } from '../jobs/snapshot.js';
import { buildManualTranslationEntries } from './edit-language.js';
import { registerCatalogSanitizeRoutes } from './sanitize-route.js';
import {
  lookupCatalogItemsCacheOnly,
  registerTranslatePendingRoute,
} from './translate-pending-route.js';

const langQuerySchema = z.object({
  lang: z.string().optional(),
  locale: z.string().optional(),
  hydrate: z.enum(['cache', 'full']).optional(),
});

export async function registerLibraryRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  // --- Decoupled Employee Records (allows dual Customer + Employee linking on one User) ---
  app.get(
    '/api/v1/employee-records',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const [records, allUsers] = await Promise.all([
        ctx.repos.library.listEmployeeRecords(actor.tenantId),
        ctx.repos.auth.listUsers(actor.tenantId),
      ]);
      const usersByEmp = new Map<string, string[]>();
      for (const u of allUsers) {
        if (u.employeeId) {
          const arr = usersByEmp.get(u.employeeId) ?? [];
          arr.push(u.id);
          usersByEmp.set(u.employeeId, arr);
        }
      }
      return {
        employees: records.map((r) => ({
          ...r,
          linkedUserIds: usersByEmp.get(r.id) ?? [],
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  );

  app.post(
    '/api/v1/employee-records',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(createEmployeeRecordSchema, request.body);
      const record = await ctx.repos.library.createEmployeeRecord(actor.tenantId, body);
      return reply.status(201).send({
        employee: { ...record, linkedUserIds: [], createdAt: record.createdAt.toISOString() },
      });
    },
  );

  app.patch(
    '/api/v1/employee-records/:employeeId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { employeeId } = request.params as { employeeId: string };
      assertUuid(employeeId, 'employeeId');
      const body = parseOrThrow(updateEmployeeRecordSchema, request.body);
      const updated = await ctx.repos.library.updateEmployeeRecord(actor.tenantId, employeeId, body);
      if (!updated) throw notFound('Employee record not found');
      return { employee: { ...updated, createdAt: updated.createdAt.toISOString() } };
    },
  );

  // --- Unified Catalog Items Library (tasks + bookable add-ons) ---
  app.get(
    '/api/v1/catalog-items',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const query = parseOrThrow(langQuerySchema, request.query ?? {});
      const viewerLang = resolveViewerLanguage(
        query.lang ?? query.locale,
        actor.preferredLanguage,
        request.headers['accept-language'],
      );
      const items = await ctx.repos.library.listCatalogItems(actor.tenantId, false);
      const ids = items.map((i) => i.id);
      const [legacyLinks, roomLinks] = await Promise.all([
        ids.length > 0 ? ctx.repos.library.listCatalogItemRoomBlocks(actor.tenantId, ids) : [],
        ctx.repos.library.listRoomBlockItemLinks(actor.tenantId),
      ]);

      const blocksByItem = new Map<string, string[]>();
      for (const l of legacyLinks) {
        const arr = blocksByItem.get(l.itemId) ?? [];
        arr.push(l.roomBlockId);
        blocksByItem.set(l.itemId, arr);
      }
      const linkedBlocksByItem = new Map<string, string[]>();
      for (const l of roomLinks) {
        if (!l.isActive) continue;
        const arr = linkedBlocksByItem.get(l.itemId) ?? [];
        if (!arr.includes(l.roomBlockId)) arr.push(l.roomBlockId);
        linkedBlocksByItem.set(l.itemId, arr);
      }

      if (query.hydrate === 'cache') {
        const cached = await lookupCatalogItemsCacheOnly(ctx, actor.tenantId, viewerLang, items);
        return {
          viewerLanguage: viewerLang,
          missingTranslationItemIds: cached.missingItemIds,
          items: items.map((i) => ({
            ...i,
            sourceLanguage: toLocale(i.sourceLanguage),
            translatedText:
              i.sourceLanguage === viewerLang ? i.sourceText : (cached.textMap.get(i.id) ?? i.sourceText),
            translatedInstructions: i.instructions
              ? i.sourceLanguage === viewerLang
                ? i.instructions
                : (cached.instrMap.get(i.id) ?? i.instructions)
              : null,
            translatedPrerequisites: i.prerequisites
              ? i.sourceLanguage === viewerLang
                ? i.prerequisites
                : (cached.preMap.get(i.id) ?? i.prerequisites)
              : null,
            translatedUnitLabel: i.unitLabel
              ? i.sourceLanguage === viewerLang
                ? i.unitLabel
                : (cached.unitMap.get(i.id) ?? i.unitLabel)
              : null,
            translated: i.sourceLanguage === viewerLang || cached.textMap.has(i.id),
            applicableRoomBlockIds: blocksByItem.get(i.id) ?? [],
            linkedRoomBlockIds: linkedBlocksByItem.get(i.id) ?? [],
          })),
        };
      }

      const [trText, trInstr, trPre, trUnit] = await Promise.all([
        ctx.translationOrchestrator.translateEntries(
          actor.tenantId,
          'checklist_item',
          viewerLang,
          items.map((i) => ({ key: i.id, sourceLanguage: i.sourceLanguage, sourceText: i.sourceText })),
        ),
        ctx.translationOrchestrator.translateEntries(
          actor.tenantId,
          'checklist_instruction',
          viewerLang,
          items
            .filter((i) => i.instructions)
            .map((i) => ({ key: i.id, sourceLanguage: i.sourceLanguage, sourceText: i.instructions! })),
        ),
        ctx.translationOrchestrator.translateEntries(
          actor.tenantId,
          'checklist_prerequisite',
          viewerLang,
          items
            .filter((i) => i.prerequisites)
            .map((i) => ({ key: i.id, sourceLanguage: i.sourceLanguage, sourceText: i.prerequisites! })),
        ),
        ctx.translationOrchestrator.translateEntries(
          actor.tenantId,
          'addon_name',
          viewerLang,
          items
            .filter((i) => i.unitLabel)
            .map((i) => ({ key: i.id, sourceLanguage: i.sourceLanguage, sourceText: i.unitLabel! })),
        ),
      ]);

      return {
        viewerLanguage: viewerLang,
        missingTranslationItemIds: [],
        items: items.map((i) => ({
          ...i,
          sourceLanguage: toLocale(i.sourceLanguage),
          translatedText: trText.get(i.id)?.translatedText ?? i.sourceText,
          translatedInstructions: i.instructions ? (trInstr.get(i.id)?.translatedText ?? i.instructions) : null,
          translatedPrerequisites: i.prerequisites ? (trPre.get(i.id)?.translatedText ?? i.prerequisites) : null,
          translatedUnitLabel: i.unitLabel ? (trUnit.get(i.id)?.translatedText ?? i.unitLabel) : null,
          translated: trText.get(i.id)?.translated ?? false,
          applicableRoomBlockIds: blocksByItem.get(i.id) ?? [],
          linkedRoomBlockIds: linkedBlocksByItem.get(i.id) ?? [],
        })),
      };
    },
  );

  app.post(
    '/api/v1/catalog-items',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(createCatalogItemSchema, request.body);
      const { applicableRoomBlockIds, ...data } = body;
      const item = await ctx.repos.library.createCatalogItem(actor.tenantId, data);
      if (applicableRoomBlockIds && applicableRoomBlockIds.length > 0) {
        await ctx.repos.library.setCatalogItemRoomBlocks(actor.tenantId, item.id, applicableRoomBlockIds);
      }
      return reply.status(201).send({
        item: { ...item, sourceLanguage: toLocale(item.sourceLanguage), applicableRoomBlockIds: applicableRoomBlockIds ?? [] },
      });
    },
  );

  app.patch(
    '/api/v1/catalog-items/:itemId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { itemId } = request.params as { itemId: string };
      assertUuid(itemId, 'itemId');
      const body = parseOrThrow(updateCatalogItemSchema, request.body);
      const { applicableRoomBlockIds, editingLanguage, ...patch } = body;
      const existing = await ctx.repos.library.findCatalogItemById(actor.tenantId, itemId);
      if (!existing) throw notFound('Catalog item not found');

      let updated = existing;
      if (editingLanguage && editingLanguage !== existing.sourceLanguage) {
        const { sourceLanguage: _sl, sourceText, instructions, prerequisites, unitLabel, ...metaPatch } = patch;
        const entries = buildManualTranslationEntries(existing, editingLanguage, {
          sourceText,
          instructions,
          prerequisites,
          unitLabel,
        });
        if (entries.length > 0) {
          await ctx.repos.translation.upsertBatch(actor.tenantId, entries);
        }
        if (Object.keys(metaPatch).length > 0) {
          const res = await ctx.repos.library.updateCatalogItem(actor.tenantId, itemId, metaPatch);
          if (res) updated = res;
        }
      } else {
        const res = await ctx.repos.library.updateCatalogItem(actor.tenantId, itemId, patch);
        if (!res) throw notFound('Catalog item not found');
        updated = res;
      }

      if (applicableRoomBlockIds !== undefined) {
        await ctx.repos.library.setCatalogItemRoomBlocks(actor.tenantId, itemId, applicableRoomBlockIds);
      }
      const links = await ctx.repos.library.listCatalogItemRoomBlocks(actor.tenantId, [itemId]);
      return {
        item: {
          ...updated,
          sourceLanguage: toLocale(updated.sourceLanguage),
          applicableRoomBlockIds: links.map((l) => l.roomBlockId),
        },
      };
    },
  );

  await registerCatalogSanitizeRoutes(app, ctx);
  await registerTranslatePendingRoute(app, ctx);

  // --- Room Type <-> Catalog Item Links (Reference + Sparse Metadata Overrides) ---
  app.get(
    '/api/v1/room-blocks/:blockId/item-links',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { blockId } = request.params as { blockId: string };
      assertUuid(blockId, 'blockId');
      const links = await ctx.repos.library.listRoomBlockItemLinks(actor.tenantId, [blockId]);
      return { links };
    },
  );

  app.put(
    '/api/v1/room-blocks/:blockId/item-links',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { blockId } = request.params as { blockId: string };
      assertUuid(blockId, 'blockId');
      const block = await ctx.repos.catalog.findRoomBlockById(actor.tenantId, blockId);
      if (!block) throw notFound('Room block not found');
      const body = parseOrThrow(setRoomBlockItemLinksSchema, request.body);
      const links = await ctx.repos.library.setRoomBlockItemLinks(actor.tenantId, blockId, body.links);
      return { links };
    },
  );
}
