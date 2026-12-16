import { z } from 'zod';
import { CUSTOMER_STATUSES } from '../types.js';
import { supportedLocaleSchema } from './auth.js';

export const customerStatusSchema = z.enum(CUSTOMER_STATUSES);

export const createCustomerRequestSchema = z.object({
  name: z.string().trim().min(1).max(200),
  givenName: z.string().trim().min(1).max(100).nullable().optional(),
  familyName: z.string().trim().min(1).max(100).nullable().optional(),
  defaultJobTypeId: z.string().uuid().nullable().optional(),
  baseTemplateId: z.string().uuid().nullable().optional(),
  defaultRequiresSignoff: z.boolean().default(false),
  defaultSiteName: z.string().trim().min(1).max(200).optional(),
  defaultSiteAddress: z.string().trim().max(400).nullable().optional(),
});

export const updateCustomerRequestSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  givenName: z.string().trim().min(1).max(100).nullable().optional(),
  familyName: z.string().trim().min(1).max(100).nullable().optional(),
  defaultJobTypeId: z.string().uuid().nullable().optional(),
  baseTemplateId: z.string().uuid().nullable().optional(),
  defaultRequiresSignoff: z.boolean().optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export const createSiteRequestSchema = z.object({
  customerId: z.string().uuid(),
  name: z.string().trim().min(1).max(200),
  address: z.string().trim().max(400).nullable().optional(),
  defaultJobTypeId: z.string().uuid().nullable().optional(),
  baseTemplateId: z.string().uuid().nullable().optional(),
  requiresSignoffOverride: z.boolean().nullable().optional(),
});

export const updateSiteRequestSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  address: z.string().trim().max(400).nullable().optional(),
  defaultJobTypeId: z.string().uuid().nullable().optional(),
  baseTemplateId: z.string().uuid().nullable().optional(),
  requiresSignoffOverride: z.boolean().nullable().optional(),
  isActive: z.boolean().optional(),
});

export const createJobTypeRequestSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9._-]+$/),
  name: z.string().trim().min(1).max(200),
  sourceLanguage: supportedLocaleSchema.default('sv'),
  description: z.string().trim().max(1000).nullable().optional(),
});

export const updateJobTypeRequestSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  sourceLanguage: supportedLocaleSchema.optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const triggerSyncRequestSchema = z.object({
  dryRun: z.boolean().default(false),
  activeWindowDays: z.number().int().min(1).max(3650).optional(),
});

export const triggerRetentionRequestSchema = z.object({
  dryRun: z.boolean().default(true),
});

export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type CreateCustomerRequest = z.infer<typeof createCustomerRequestSchema>;
export type UpdateCustomerRequest = z.infer<typeof updateCustomerRequestSchema>;
export type CreateSiteRequest = z.infer<typeof createSiteRequestSchema>;
export type UpdateSiteRequest = z.infer<typeof updateSiteRequestSchema>;
export type CreateJobTypeRequest = z.infer<typeof createJobTypeRequestSchema>;
export type UpdateJobTypeRequest = z.infer<typeof updateJobTypeRequestSchema>;
export type TriggerSyncRequest = z.infer<typeof triggerSyncRequestSchema>;
export type TriggerRetentionRequest = z.infer<typeof triggerRetentionRequestSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
