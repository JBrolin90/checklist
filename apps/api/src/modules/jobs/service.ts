import type {
  CreateJobNoteRequest,
  CreateJobRequest,
  JobChecklistItemDto,
  JobDto,
  JobNoteDto,
  SupportedLocale,
  TimeEntryDto,
} from '@checklist/shared';
import type { ClockEventMetadata } from '@checklist/time-tracking';
import type { AuthUser } from '../../types.js';
import { hasRole } from '../auth/guard.js';
import { badRequest, notFound } from '../../http-errors.js';
import {
  addJobNote,
  recordJobTimeAction,
  signOffJobSession,
  toggleChecklistItem,
  type JobExecutionDeps,
} from './execution.js';
import { ensureJobSnapshot, mapTimeEntryToDto, toLocale } from './snapshot.js';

export class JobService {
  private readonly deps: JobExecutionDeps;

  constructor(deps: JobExecutionDeps) {
    this.deps = deps;
  }

  async createJob(tenantId: string, input: CreateJobRequest) {
    const site = await this.deps.repos.master.findSiteById(tenantId, input.siteId);
    if (!site) throw notFound('Site not found');
    const customer = await this.deps.repos.master.findCustomerById(tenantId, site.customerId);
    if (!customer) throw notFound('Customer not found');

    const resolvedJobTypeId =
      input.jobTypeId ?? site.defaultJobTypeId ?? customer.defaultJobTypeId;
    if (!resolvedJobTypeId) {
      throw badRequest(
        'jobTypeId is required when neither site nor customer has a defaultJobTypeId',
      );
    }

    const jobType = await this.deps.repos.master.findJobTypeById(tenantId, resolvedJobTypeId);
    if (!jobType) throw notFound('Job type not found');

    if (input.templateId) {
      const explicitTpl = await this.deps.repos.template.findTemplateById(
        tenantId,
        input.templateId,
      );
      if (!explicitTpl) throw notFound('Template not found');
    }

    const requiresSignoff =
      input.requiresSignoffOverride ??
      site.requiresSignoffOverride ??
      customer.defaultRequiresSignoff;

    const job = await this.deps.repos.job.createJob(tenantId, {
      siteId: site.id,
      jobTypeId: jobType.id,
      templateId: input.templateId ?? null,
      scheduledDate: input.scheduledDate,
      requiresSignoff,
    });
    const assignments = await this.deps.repos.job.assignEmployees(
      tenantId,
      job.id,
      input.employeeUserIds,
    );
    await this.deps.repos.retention.reactivateCustomer(tenantId, customer.id, this.deps.clock.now());

    return { job, assignments };
  }

  async getJobDetail(
    tenantId: string,
    jobId: string,
    viewerLanguage: SupportedLocale,
  ): Promise<JobDto> {
    const job = await this.deps.repos.job.findJobById(tenantId, jobId);
    if (!job) throw notFound('Job not found');
    const site = await this.deps.repos.master.findSiteById(tenantId, job.siteId);
    if (!site) throw notFound('Site not found');

    const snapshotItems = await ensureJobSnapshot(this.deps.repos, tenantId, jobId);
    const [assignments, notes, photos, timeEntries] = await Promise.all([
      this.deps.repos.job.listJobAssignments(tenantId, jobId),
      this.deps.repos.execution.listJobNotes(tenantId, jobId),
      this.deps.repos.execution.listJobPhotos(tenantId, jobId),
      this.deps.timeTracking.listEntries(tenantId, jobId),
    ]);

    const uniqueSections = new Map<string, { key: string; sourceLanguage: string; sourceText: string }>();
    for (const item of snapshotItems) {
      if (!item.sectionName) continue;
      const key = `${item.sourceLanguage}::${item.sectionName}`;
      if (!uniqueSections.has(key)) {
        uniqueSections.set(key, {
          key,
          sourceLanguage: item.sourceLanguage,
          sourceText: item.sectionName,
        });
      }
    }

    const [translatedItems, translatedSections, translatedNotes] = await Promise.all([
      this.deps.translations.translateEntries(
        tenantId,
        'checklist_item',
        viewerLanguage,
        snapshotItems.map((item) => ({
          key: item.id,
          sourceLanguage: item.sourceLanguage,
          sourceText: item.sourceText,
        })),
      ),
      this.deps.translations.translateEntries(
        tenantId,
        'checklist_section',
        viewerLanguage,
        Array.from(uniqueSections.values()),
      ),
      this.deps.translations.translateEntries(
        tenantId,
        'employee_note',
        viewerLanguage,
        notes.map((note) => ({
          key: note.id,
          sourceLanguage: note.sourceLanguage,
          sourceText: note.originalText,
        })),
      ),
    ]);

    return {
      id: job.id,
      tenantId: job.tenantId,
      siteId: job.siteId,
      customerId: site.customerId,
      jobTypeId: job.jobTypeId,
      templateId: job.templateId,
      scheduledDate: job.scheduledDate,
      status: job.status,
      requiresSignoff: job.requiresSignoff,
      signedOffByUserId: job.signedOffByUserId,
      signedOffAt: job.signedOffAt?.toISOString() ?? null,
      startedAt: job.startedAt?.toISOString() ?? null,
      completedAt: job.completedAt?.toISOString() ?? null,
      assignments: assignments.map((a) => ({
        jobId: a.jobId,
        employeeUserId: a.employeeUserId,
        assignedAt: a.assignedAt.toISOString(),
      })),
      items: snapshotItems.map((item): JobChecklistItemDto => {
        const tr = translatedItems.get(item.id);
        const secKey = item.sectionName ? `${item.sourceLanguage}::${item.sectionName}` : null;
        const secTr = secKey ? translatedSections.get(secKey) : undefined;
        return {
          id: item.id,
          jobId: item.jobId,
          itemKey: item.itemKey,
          sectionName: item.sectionName ?? null,
          sourceLanguage: toLocale(item.sourceLanguage),
          sourceText: item.sourceText,
          translatedText: tr?.translatedText ?? item.sourceText,
          translated: tr?.translated ?? false,
          translatedSectionName: secTr?.translatedText ?? item.sectionName ?? null,
          sectionTranslated: item.sectionName ? (secTr?.translated ?? false) : undefined,
          isCompleted: item.isCompleted,
          completedByUserId: item.completedByUserId,
          completedAt: item.completedAt?.toISOString() ?? null,
          sortOrder: item.sortOrder,
          version: item.version,
        };
      }),
      notes: notes.map((note): JobNoteDto => {
        const tr = translatedNotes.get(note.id);
        return {
          id: note.id,
          jobId: note.jobId,
          jobChecklistItemId: note.jobChecklistItemId,
          authorUserId: note.authorUserId,
          sourceLanguage: toLocale(note.sourceLanguage),
          originalText: note.originalText,
          translatedText: tr?.translatedText ?? note.originalText,
          translated: tr?.translated ?? false,
          createdAt: note.createdAt.toISOString(),
        };
      }),
      photos: photos.map((photo) => ({
        id: photo.id,
        jobId: photo.jobId,
        jobChecklistItemId: photo.jobChecklistItemId,
        uploadedByUserId: photo.uploadedByUserId,
        mimeType: 'image/jpeg',
        sizeBytes: photo.sizeBytes,
        sha256: photo.sha256,
        url: `/api/v1/jobs/${job.id}/photos/${photo.id}`,
        createdAt: photo.createdAt.toISOString(),
      })),
      timeEntries: timeEntries.map(mapTimeEntryToDto),
      serverTimestamp: this.deps.clock.now().toISOString(),
    };
  }

  async getMyJobsToday(
    tenantId: string,
    employeeUserId: string,
    date: string | undefined,
    viewerLanguage: SupportedLocale,
  ): Promise<JobDto[]> {
    const targetDate = date ?? this.deps.clock.now().toISOString().slice(0, 10);
    const assigned = await this.deps.repos.job.listJobsForEmployeeOnDate(
      tenantId,
      employeeUserId,
      targetDate,
    );
    const details: JobDto[] = [];
    for (const job of assigned) {
      details.push(await this.getJobDetail(tenantId, job.id, viewerLanguage));
    }
    return details;
  }

  async listJobsForActor(actor: AuthUser, date?: string) {
    const targetDate = date ?? this.deps.clock.now().toISOString().slice(0, 10);
    if (hasRole(actor, 'ops_lead', 'sys_admin')) {
      return this.deps.repos.job.listJobsByDate(actor.tenantId, targetDate);
    }
    const merged = new Map<string, Awaited<ReturnType<typeof this.deps.repos.job.listJobsByDate>>[number]>();
    if (hasRole(actor, 'employee')) {
      const empJobs = await this.deps.repos.job.listJobsForEmployeeOnDate(
        actor.tenantId,
        actor.userId,
        targetDate,
      );
      for (const j of empJobs) merged.set(j.id, j);
    }
    if (hasRole(actor, 'customer') && actor.customerId) {
      const custJobs = await this.deps.repos.job.listJobsForCustomer(
        actor.tenantId,
        actor.customerId,
      );
      for (const j of custJobs) merged.set(j.id, j);
    }
    return Array.from(merged.values());
  }

  toggleItem(
    tenantId: string,
    jobId: string,
    itemId: string,
    actorUserId: string,
    isCompleted: boolean,
  ) {
    return toggleChecklistItem(this.deps, tenantId, jobId, itemId, actorUserId, isCompleted);
  }

  addNote(
    tenantId: string,
    jobId: string,
    authorUserId: string,
    input: CreateJobNoteRequest,
    viewerLanguage: SupportedLocale,
  ): Promise<JobNoteDto> {
    return addJobNote(this.deps, tenantId, jobId, authorUserId, input, viewerLanguage);
  }

  recordTimeAction(
    tenantId: string,
    jobId: string,
    employeeUserId: string,
    action: 'start' | 'stop',
    metadata: ClockEventMetadata,
  ): Promise<TimeEntryDto> {
    return recordJobTimeAction(this.deps, tenantId, jobId, employeeUserId, action, metadata);
  }

  signOffJob(tenantId: string, jobId: string, customerUserId: string) {
    return signOffJobSession(this.deps, tenantId, jobId, customerUserId);
  }
}
