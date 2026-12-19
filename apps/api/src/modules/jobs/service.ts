import type {
  AttachJobAddonRequest,
  CreateJobNoteRequest,
  CreateJobRequest,
  JobDto,
  JobNoteDto,
  SupportedLocale,
  TimeEntryDto,
} from '@checklist/shared';
import type { ClockEventMetadata } from '@checklist/time-tracking';
import type { AuthUser } from '../../types.js';
import { hasRole } from '../auth/guard.js';
import { badRequest, conflict, notFound } from '../../http-errors.js';
import {
  addJobNote,
  deleteScheduledJob,
  recordJobTimeAction,
  signOffJobSession,
  toggleChecklistItem,
  type JobExecutionDeps,
} from './execution.js';
import { hydrateJobTranslations } from './job-hydration.js';
import { ensureJobSnapshot, mapTimeEntryToDto } from './snapshot.js';

export class JobService {
  private readonly deps: JobExecutionDeps;

  constructor(deps: JobExecutionDeps) {
    this.deps = deps;
  }

  async createJob(tenantId: string, input: CreateJobRequest) {
    const site = await this.deps.repos.master.findSiteById(tenantId, input.siteId);
    if (!site) throw notFound('Site not found');
    if (!site.customerId) {
      throw badRequest('Premise must be connected to a customer before creating a job');
    }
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

    if (input.scheduledStartTime) {
      const duplicate = await this.deps.repos.job.findDuplicateActiveJob(tenantId, {
        siteId: site.id,
        jobTypeId: jobType.id,
        scheduledDate: input.scheduledDate,
        scheduledStartTime: input.scheduledStartTime,
      });
      if (duplicate) {
        throw conflict(
          'An active job already exists for this site, job type, date, and start time',
        );
      }
    }

    if (input.templateId) {
      const explicitTpl = await this.deps.repos.template.findTemplateById(
        tenantId,
        input.templateId,
      );
      if (!explicitTpl) throw notFound('Template not found');
    }

    for (const addonInput of input.addons ?? []) {
      const addon = await this.deps.repos.catalog.findAddonById(tenantId, addonInput.addonId);
      if (!addon) throw notFound('Add-on not found');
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
      scheduledStartTime: input.scheduledStartTime ?? null,
      requiresSignoff,
      visitNumber: input.visitNumber ?? site.completedVisitCount + 1,
    });

    if (input.addons && input.addons.length > 0) {
      await this.deps.repos.siteStructure.attachJobAddons(
        tenantId,
        input.addons.map((a) => ({
          jobId: job.id,
          addonId: a.addonId,
          quantity: a.quantity ?? 1,
          status: 'included',
        })),
      );
    }

    const assignments = await this.deps.repos.job.assignEmployees(
      tenantId,
      job.id,
      input.employeeUserIds,
    );
    await this.deps.repos.retention.reactivateCustomer(tenantId, customer.id, this.deps.clock.now());

    return { job, assignments };
  }

  async attachAddonToJob(
    tenantId: string,
    jobId: string,
    input: AttachJobAddonRequest,
    actorUserId: string,
  ) {
    const job = await this.deps.repos.job.findJobById(tenantId, jobId);
    if (!job) throw notFound('Job not found');
    const addon = await this.deps.repos.catalog.findAddonById(tenantId, input.addonId);
    if (!addon) throw notFound('Add-on not found');
    if (job.snapshotGeneratedAt) {
      throw badRequest('Cannot attach add-on after checklist snapshot has been generated');
    }
    const [attached] = await this.deps.repos.siteStructure.attachJobAddons(tenantId, [
      {
        jobId,
        addonId: input.addonId,
        quantity: input.quantity ?? 1,
        status: 'included',
        requestedByUserId: actorUserId,
      },
    ]);
    return attached!;
  }

  async getJobDetail(
    tenantId: string,
    jobId: string,
    viewerLanguage: SupportedLocale,
  ): Promise<JobDto> {
    const snapshotItems = await ensureJobSnapshot(this.deps.repos, tenantId, jobId);
    const job = await this.deps.repos.job.findJobById(tenantId, jobId);
    if (!job) throw notFound('Job not found');
    const site = await this.deps.repos.master.findSiteById(tenantId, job.siteId);
    if (!site) throw notFound('Site not found');

    const [assignments, notes, photos, timeEntries, jobAddons] = await Promise.all([
      this.deps.repos.job.listJobAssignments(tenantId, jobId),
      this.deps.repos.execution.listJobNotes(tenantId, jobId),
      this.deps.repos.execution.listJobPhotos(tenantId, jobId),
      this.deps.timeTracking.listEntries(tenantId, jobId),
      this.deps.repos.siteStructure.listJobAddons(tenantId, jobId),
    ]);

    const hydrated = await hydrateJobTranslations(
      this.deps.repos,
      this.deps.translations,
      tenantId,
      viewerLanguage,
      snapshotItems,
      notes,
      jobAddons,
    );

    return {
      id: job.id,
      tenantId: job.tenantId,
      siteId: job.siteId,
      customerId: site.customerId ?? '',
      jobTypeId: job.jobTypeId,
      templateId: job.templateId,
      scheduledDate: job.scheduledDate,
      scheduledStartTime: job.scheduledStartTime ?? null,
      status: job.status,
      requiresSignoff: job.requiresSignoff,
      signedOffByUserId: job.signedOffByUserId,
      signedOffAt: job.signedOffAt?.toISOString() ?? null,
      startedAt: job.startedAt?.toISOString() ?? null,
      completedAt: job.completedAt?.toISOString() ?? null,
      visitNumber: job.visitNumber,
      estimatedMinutes: job.estimatedMinutes,
      priceSnapshot: job.priceSnapshot ?? null,
      addons: hydrated.addons,
      assignments: assignments.map((a) => ({
        jobId: a.jobId,
        employeeUserId: a.employeeUserId,
        assignedAt: a.assignedAt.toISOString(),
      })),
      items: hydrated.items,
      notes: hydrated.notes,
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

  async listJobsForActor(actor: AuthUser, date?: string, scope?: 'date' | 'active') {
    const targetDate = date ?? this.deps.clock.now().toISOString().slice(0, 10);
    if (hasRole(actor, 'ops_lead', 'sys_admin')) {
      if (scope === 'active' && !date) {
        return this.deps.repos.job.listActiveAndTodayJobs(actor.tenantId, targetDate);
      }
      return this.deps.repos.job.listJobsByDate(actor.tenantId, targetDate);
    }
    const merged = new Map<
      string,
      Awaited<ReturnType<typeof this.deps.repos.job.listJobsByDate>>[number]
    >();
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

  deleteJob(tenantId: string, jobId: string) {
    return deleteScheduledJob(this.deps, tenantId, jobId);
  }
}
