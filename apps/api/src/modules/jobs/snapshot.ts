import {
  resolveJobTemplateChoice,
  type SupportedLocale,
  type TimeEntryDto,
} from '@checklist/shared';
import type { TimeEntry } from '@checklist/time-tracking';
import type { ApiRepos } from '../../types.js';
import { notFound } from '../../http-errors.js';
import { resolveSiteStructuredEstimate } from '../templates/structured-loader.js';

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
  const customer = site?.customerId ? await repos.master.findCustomerById(tenantId, site.customerId) : null;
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
    const rooms = await repos.siteStructure.listSiteRooms(tenantId, job.siteId, true);
    if (rooms.length === 0) {
      return repos.job.createChecklistSnapshot(tenantId, jobId, [], {
        estimatedMinutes: 0,
        priceSnapshot: null,
      });
    }
  }

  const jobAddons = await repos.siteStructure.listJobAddons(tenantId, jobId);
  const { resolved, priceEstimate } = await resolveSiteStructuredEstimate({
    repos,
    tenantId,
    siteId: job.siteId,
    templateId: template?.id ?? null,
    jobTypeId: job.jobTypeId,
    visitNumber: job.visitNumber,
    scheduledDate: job.scheduledDate,
    explicitAddons: jobAddons
      .filter((ja) => ja.status === 'included' || ja.status === 'approved')
      .map((ja) => ({ addonId: ja.addonId, quantity: ja.quantity })),
  });

  return repos.job.createChecklistSnapshot(
    tenantId,
    jobId,
    resolved.items.map((item) => ({
      itemKey: item.itemKey,
      sectionName: item.sectionName,
      siteRoomId: item.siteRoomId ?? null,
      roomLabel: item.roomLabel ?? null,
      floor: item.floor ?? null,
      sourceLanguage: item.sourceLanguage,
      sourceText: item.sourceText,
      instructions: item.instructions ?? null,
      prerequisites: item.prerequisites ?? null,
      frequencyType: item.frequencyType ?? 'every_visit',
      estimatedMinutes: item.estimatedMinutes ?? 0,
      origin: item.origin,
      addonId: item.addonId ?? null,
      sortOrder: item.sortOrder,
    })),
    {
      estimatedMinutes: resolved.totalEstimatedMinutes,
      priceSnapshot: priceEstimate,
    },
  );
}
