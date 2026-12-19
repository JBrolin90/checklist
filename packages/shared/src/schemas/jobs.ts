import { z } from 'zod';
import { CLOCK_EVENT_SOURCES, JOB_STATUSES } from '../types.js';
import { supportedLocaleSchema } from './auth.js';
import { attachJobAddonRequestSchema } from './structured.js';

export const jobStatusSchema = z.enum(JOB_STATUSES);
export const clockEventSourceSchema = z.enum(CLOCK_EVENT_SOURCES);

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format');

export const clockEventLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().nonnegative().optional(),
});

export const clockEventMetadataSchema = z.object({
  source: clockEventSourceSchema,
  location: clockEventLocationSchema.optional(),
});

export const createJobRequestSchema = z.object({
  siteId: z.string().uuid(),
  jobTypeId: z.string().uuid().optional(),
  templateId: z.string().uuid().nullable().optional(),
  scheduledDate: isoDateSchema,
  scheduledStartTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, 'Time must use HH:MM format')
    .nullable()
    .optional(),
  employeeUserIds: z.array(z.string().uuid()).min(1).max(50),
  requiresSignoffOverride: z.boolean().nullable().optional(),
  visitNumber: z.number().int().min(1).max(100_000).optional(),
  addons: z.array(attachJobAddonRequestSchema).max(50).optional(),
});

export const updateJobAssignmentsRequestSchema = z.object({
  employeeUserIds: z.array(z.string().uuid()).min(1).max(50),
});

export const updateJobStatusRequestSchema = z.object({
  status: jobStatusSchema,
});

export const toggleChecklistItemRequestSchema = z.object({
  isCompleted: z.boolean(),
  expectedVersion: z.number().int().nonnegative().optional(),
});

export const createJobNoteRequestSchema = z.object({
  jobChecklistItemId: z.string().uuid().nullable().optional(),
  sourceLanguage: supportedLocaleSchema,
  originalText: z.string().trim().min(1).max(2000),
});

export const clockStartRequestSchema = z.object({
  metadata: clockEventMetadataSchema.default({ source: 'manual_mobile' }),
});

export const clockStopRequestSchema = z.object({
  metadata: clockEventMetadataSchema.default({ source: 'manual_mobile' }),
});

export const signOffJobRequestSchema = z.object({
  comment: z.string().trim().max(1000).optional(),
});

export const myJobsQuerySchema = z.object({
  date: isoDateSchema.optional(),
  locale: supportedLocaleSchema.optional(),
});

export type CreateJobRequest = z.infer<typeof createJobRequestSchema>;
export type UpdateJobAssignmentsRequest = z.infer<typeof updateJobAssignmentsRequestSchema>;
export type UpdateJobStatusRequest = z.infer<typeof updateJobStatusRequestSchema>;
export type ToggleChecklistItemRequest = z.infer<typeof toggleChecklistItemRequestSchema>;
export type CreateJobNoteRequest = z.infer<typeof createJobNoteRequestSchema>;
export type ClockStartRequest = z.infer<typeof clockStartRequestSchema>;
export type ClockStopRequest = z.infer<typeof clockStopRequestSchema>;
export type SignOffJobRequest = z.infer<typeof signOffJobRequestSchema>;
export type MyJobsQuery = z.infer<typeof myJobsQuerySchema>;
