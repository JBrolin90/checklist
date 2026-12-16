import {
  resolveJitChecklist,
  resolveJobTemplateChoice,
  type SupportedLocale,
  type TimeEntryDto,
} from '@checklist/shared';
import type { TimeEntry } from '@checklist/time-tracking';
import type { ApiRepos } from '../../types.js';
import { notFound } from '../../http-errors.js';

export function toLocale(value: string): SupportedLocale {
  return value === 'sv' || value === 'es' ? value : 'en';
}

export function mapTimeEntryToDto(entry: TimeEntry): TimeEntryDto {
  return {
    id: entry.id,
    tenantId: entry.tenantId,
    jobId: entry.jobId,
    employeeUserId: entry.employeeUserId,
    startedAt: entry.startedAt,
    stoppedAt: entry.stoppedAt,
    startMetadata: entry.startMeta,
    stopMetadata: entry.stopMeta,
  };
}

export async function ensureJobSnapshot(repos: ApiRepos, tenantId: string, jobId: string) {
  const job = await repos.job.findJobById(tenantId, jobId);
  if (!job) throw notFound('Job not found');
  if (job.snapshotGeneratedAt) {
    return repos.job.listChecklistItems(tenantId, jobId);
  }

  const site = await repos.master.findSiteById(tenantId, job.siteId);
  const customer = site ? await repos.master.findCustomerById(tenantId, site.customerId) : null;
  const effectiveDefaultJobTypeId = site?.defaultJobTypeId ?? customer?.defaultJobTypeId ?? null;

  const jtDefault = await repos.template.findDefaultTemplateByJobType(tenantId, job.jobTypeId);
  const jtFallback = jtDefault
    ? null
    : await repos.template.findTemplateByJobType(tenantId, job.jobTypeId);

  const resolution = resolveJobTemplateChoice({
    explicitJobTemplateId: job.templateId,
    siteBaseTemplateId: site?.baseTemplateId ?? null,
    customerBaseTemplateId: customer?.baseTemplateId ?? null,
    effectiveDefaultJobTypeId,
    jobTypeId: job.jobTypeId,
    jobTypeDefaultTemplateId: jtDefault?.id ?? null,
    firstLinkedJobTypeTemplateId: jtFallback?.id ?? null,
  });

  const template = resolution.templateId
    ? await repos.template.findTemplateById(tenantId, resolution.templateId)
    : null;
  if (!template) {
    return repos.job.createChecklistSnapshot(tenantId, jobId, []);
  }

  const [baseItems, siteOverrides] = await Promise.all([
    repos.template.listTemplateItems(tenantId, template.id, true),
    repos.template.listSiteOverrides(tenantId, job.siteId, template.id, true),
  ]);

  const resolved = resolveJitChecklist(
    baseItems.map((i) => ({
      id: i.id,
      itemKey: i.itemKey,
      sectionName: i.sectionName,
      sourceLanguage: toLocale(i.sourceLanguage),
      sourceText: i.sourceText,
      sortOrder: i.sortOrder,
      isActive: i.isActive,
    })),
    siteOverrides.map((o) => ({
      id: o.id,
      overrideType: o.overrideType,
      targetTemplateItemId: o.targetTemplateItemId,
      sectionName: o.sectionName,
      sourceLanguage: o.sourceLanguage ? toLocale(o.sourceLanguage) : null,
      sourceText: o.sourceText,
      sortOrder: o.sortOrder,
      cadenceInterval: o.cadenceInterval,
      cadenceOffset: o.cadenceOffset,
      isActive: o.isActive,
    })),
  );

  return repos.job.createChecklistSnapshot(
    tenantId,
    jobId,
    resolved.map((item) => ({
      itemKey: item.itemKey,
      sectionName: item.sectionName,
      sourceLanguage: item.sourceLanguage,
      sourceText: item.sourceText,
      sortOrder: item.sortOrder,
    })),
  );
}
