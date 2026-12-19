import type {
  CreateJobNoteRequest,
  JobChecklistItemDto,
  JobNoteDto,
  SupportedLocale,
  TimeEntryDto,
} from '@checklist/shared';
import {
  ActiveTimeSessionExistsError,
  NoActiveTimeSessionError,
  type ClockEventMetadata,
  type TimeTrackingProvider,
} from '@checklist/time-tracking';
import type { ApiRepos, Clock } from '../../types.js';
import { badRequest, conflict, notFound } from '../../http-errors.js';
import type { SseHub } from '../realtime/sse-hub.js';
import type { TranslationOrchestrator } from '../translations/service.js';
import { mapTimeEntryToDto, toLocale } from './snapshot.js';

export interface JobExecutionDeps {
  repos: ApiRepos;
  translations: TranslationOrchestrator;
  timeTracking: TimeTrackingProvider;
  sseHub: SseHub;
  clock: Clock;
}

export async function toggleChecklistItem(
  deps: JobExecutionDeps,
  tenantId: string,
  jobId: string,
  itemId: string,
  actorUserId: string,
  isCompleted: boolean,
) {
  const job = await deps.repos.job.findJobById(tenantId, jobId);
  if (!job) throw notFound('Job not found');
  if (job.status === 'scheduled') {
    await deps.repos.job.updateJobStatus(tenantId, jobId, 'in_progress', {
      startedAt: deps.clock.now(),
    });
  }

  const result = await deps.repos.execution.toggleChecklistItem(tenantId, {
    jobId,
    itemId,
    actorUserId,
    isCompleted,
  });
  if (!result) throw notFound('Checklist item not found');

  if (isCompleted && result.item.frequencyType === 'calendar') {
    await deps.repos.siteStructure.recordSiteItemCompletion(
      tenantId,
      job.siteId,
      result.item.itemKey,
      result.event.occurredAt,
    );
  }

  const itemDto: JobChecklistItemDto = {
    id: result.item.id,
    jobId: result.item.jobId,
    itemKey: result.item.itemKey,
    sectionName: result.item.sectionName ?? null,
    siteRoomId: result.item.siteRoomId ?? null,
    roomLabel: result.item.roomLabel ?? null,
    sourceLanguage: toLocale(result.item.sourceLanguage),
    sourceText: result.item.sourceText,
    instructions: result.item.instructions ?? null,
    prerequisites: result.item.prerequisites ?? null,
    frequencyType: result.item.frequencyType,
    estimatedMinutes: result.item.estimatedMinutes,
    origin: result.item.origin,
    addonId: result.item.addonId ?? null,
    isCompleted: result.item.isCompleted,
    completedByUserId: result.item.completedByUserId,
    completedAt: result.item.completedAt?.toISOString() ?? null,
    sortOrder: result.item.sortOrder,
    version: result.item.version,
  };

  deps.sseHub.broadcast(tenantId, jobId, {
    type: 'item_toggled',
    jobId,
    item: itemDto,
    actorUserId,
    occurredAt: result.event.occurredAt.toISOString(),
  });

  return { item: itemDto, event: result.event };
}

export async function addJobNote(
  deps: JobExecutionDeps,
  tenantId: string,
  jobId: string,
  authorUserId: string,
  input: CreateJobNoteRequest,
  viewerLanguage: SupportedLocale,
): Promise<JobNoteDto> {
  const note = await deps.repos.execution.addJobNote(tenantId, {
    jobId,
    jobChecklistItemId: input.jobChecklistItemId ?? null,
    authorUserId,
    sourceLanguage: input.sourceLanguage,
    originalText: input.originalText,
  });

  const translatedMap = await deps.translations.translateEntries(
    tenantId,
    'employee_note',
    viewerLanguage,
    [{ key: note.id, sourceLanguage: note.sourceLanguage, sourceText: note.originalText }],
  );
  const tr = translatedMap.get(note.id);

  const dto: JobNoteDto = {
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

  deps.sseHub.broadcast(tenantId, jobId, {
    type: 'note_added',
    jobId,
    note: dto,
    occurredAt: dto.createdAt,
  });
  return dto;
}

export async function recordJobTimeAction(
  deps: JobExecutionDeps,
  tenantId: string,
  jobId: string,
  employeeUserId: string,
  action: 'start' | 'stop',
  metadata: ClockEventMetadata,
): Promise<TimeEntryDto> {
  try {
    const entry =
      action === 'start'
        ? await deps.timeTracking.startSession(tenantId, jobId, employeeUserId, metadata)
        : await deps.timeTracking.stopSession(tenantId, jobId, employeeUserId, metadata);

    if (action === 'start') {
      const job = await deps.repos.job.findJobById(tenantId, jobId);
      if (job && job.status === 'scheduled') {
        await deps.repos.job.updateJobStatus(tenantId, jobId, 'in_progress', {
          startedAt: deps.clock.now(),
        });
      }
    }

    const dto = mapTimeEntryToDto(entry);
    deps.sseHub.broadcast(tenantId, jobId, {
      type: 'time_entry_updated',
      jobId,
      timeEntry: dto,
      occurredAt: deps.clock.now().toISOString(),
    });
    return dto;
  } catch (err) {
    if (err instanceof ActiveTimeSessionExistsError || err instanceof NoActiveTimeSessionError) {
      throw conflict(err.message);
    }
    throw err;
  }
}

export async function signOffJobSession(
  deps: JobExecutionDeps,
  tenantId: string,
  jobId: string,
  customerUserId: string,
) {
  const job = await deps.repos.job.findJobById(tenantId, jobId);
  if (!job) throw notFound('Job not found');
  if (!job.requiresSignoff) {
    throw badRequest('Sign-off is not enabled for this job');
  }
  const updated = await deps.repos.job.recordCustomerSignoff(tenantId, jobId, customerUserId);
  if (!updated) throw notFound('Job not found');
  if (job.status !== 'completed') {
    await deps.repos.siteStructure.incrementSiteVisitCount(tenantId, job.siteId);
  }

  deps.sseHub.broadcast(tenantId, jobId, {
    type: 'job_status_changed',
    jobId,
    status: updated.status,
    occurredAt: deps.clock.now().toISOString(),
  });
  return updated;
}

export async function deleteScheduledJob(
  deps: JobExecutionDeps,
  tenantId: string,
  jobId: string,
): Promise<{ deleted: true; jobId: string }> {
  const job = await deps.repos.job.findJobById(tenantId, jobId);
  if (!job) throw notFound('Job not found');
  if (job.status !== 'scheduled') {
    throw conflict('Only unstarted scheduled jobs can be deleted');
  }
  await deps.repos.job.deleteJob(tenantId, jobId);
  return { deleted: true, jobId };
}
