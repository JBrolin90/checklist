import {
  resolveJitChecklist,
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

  const template = await repos.template.findTemplateByJobType(tenantId, job.jobTypeId);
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
      sourceLanguage: toLocale(i.sourceLanguage),
      sourceText: i.sourceText,
      sortOrder: i.sortOrder,
      isActive: i.isActive,
    })),
    siteOverrides.map((o) => ({
      id: o.id,
      overrideType: o.overrideType,
      targetTemplateItemId: o.targetTemplateItemId,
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
      sourceLanguage: item.sourceLanguage,
      sourceText: item.sourceText,
      sortOrder: item.sortOrder,
    })),
  );
}
