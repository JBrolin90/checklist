import { z } from 'zod';
import { dwellingTypeSchema } from '../dwelling-types.js';
import { CUSTOMER_STATUSES, CUSTOMER_TYPES } from '../types.js';
import { supportedLocaleSchema } from './auth.js';
import { pricingModeSchema } from './structured.js';

export const customerStatusSchema = z.enum(CUSTOMER_STATUSES);
export const customerTypeSchema = z.enum(CUSTOMER_TYPES);

export const updateTenantDurationSettingsSchema = z.object({
  baselineOccupants: z.number().int().min(0).max(50),
  extraMinutesPerOccupant: z.number().int().min(0).max(120),
  extraMinutesPerPet: z.number().int().min(0).max(120),
});

export const createCustomerRequestSchema = z.object({
  name: z.string().trim().min(1).max(200),
  givenName: z.string().trim().min(1).max(100).nullable().optional(),
  familyName: z.string().trim().min(1).max(100).nullable().optional(),
  email: z.string().trim().email().max(255).nullable().optional(),
  phone: z.string().trim().max(64).nullable().optional(),
  defaultJobTypeId: z.string().uuid().nullable().optional(),
  baseTemplateId: z.string().uuid().nullable().optional(),
  customerType: customerTypeSchema.nullable().optional(),
  isRutEligible: z.boolean().nullable().optional(),
  hourlyRateOverrideOre: z.number().int().min(0).max(10_000_000).nullable().optional(),
  perSqmRateOverrideOre: z.number().int().min(0).max(10_000_000).nullable().optional(),
  defaultRequiresSignoff: z.boolean().default(false),
  defaultSiteName: z.string().trim().min(1).max(200).optional(),
  defaultSiteAddress: z.string().trim().max(400).nullable().optional(),
});

export const updateCustomerRequestSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  givenName: z.string().trim().min(1).max(100).nullable().optional(),
  familyName: z.string().trim().min(1).max(100).nullable().optional(),
  email: z.string().trim().email().max(255).nullable().optional(),
  phone: z.string().trim().max(64).nullable().optional(),
  defaultJobTypeId: z.string().uuid().nullable().optional(),
  baseTemplateId: z.string().uuid().nullable().optional(),
  customerType: customerTypeSchema.nullable().optional(),
  isRutEligible: z.boolean().nullable().optional(),
  hourlyRateOverrideOre: z.number().int().min(0).max(10_000_000).nullable().optional(),
  perSqmRateOverrideOre: z.number().int().min(0).max(10_000_000).nullable().optional(),
  defaultRequiresSignoff: z.boolean().optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export const createSiteRequestSchema = z.object({
  customerId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1).max(200),
  address: z.string().trim().max(400).nullable().optional(),
  defaultJobTypeId: z.string().uuid().nullable().optional(),
  baseTemplateId: z.string().uuid().nullable().optional(),
  requiresSignoffOverride: z.boolean().nullable().optional(),
  areaSqm: z.number().int().min(1).max(100_000).nullable().optional(),
  defaultVisitFrequency: z.string().trim().max(64).nullable().optional(),
  isRutEligible: z.boolean().nullable().optional(),
  hourlyRateOverrideOre: z.number().int().min(0).max(10_000_000).nullable().optional(),
  perSqmRateOverrideOre: z.number().int().min(0).max(10_000_000).nullable().optional(),
  travelFeeOre: z.number().int().min(0).max(10_000_000).default(0),
  materialFeeOre: z.number().int().min(0).max(10_000_000).default(0),
  firstVisitExtraMinutes: z.number().int().min(0).max(1440).default(0),
  occupantCount: z.number().int().min(0).max(500).nullable().optional(),
  petCount: z.number().int().min(0).max(100).default(0),
  dwellingType: dwellingTypeSchema.nullable().optional(),
});

export const updateSiteRequestSchema = z.object({
  customerId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1).max(200).optional(),
  address: z.string().trim().max(400).nullable().optional(),
  defaultJobTypeId: z.string().uuid().nullable().optional(),
  baseTemplateId: z.string().uuid().nullable().optional(),
  requiresSignoffOverride: z.boolean().nullable().optional(),
  areaSqm: z.number().int().min(1).max(100_000).nullable().optional(),
  defaultVisitFrequency: z.string().trim().max(64).nullable().optional(),
  isRutEligible: z.boolean().nullable().optional(),
  hourlyRateOverrideOre: z.number().int().min(0).max(10_000_000).nullable().optional(),
  perSqmRateOverrideOre: z.number().int().min(0).max(10_000_000).nullable().optional(),
  travelFeeOre: z.number().int().min(0).max(10_000_000).optional(),
  materialFeeOre: z.number().int().min(0).max(10_000_000).optional(),
  firstVisitExtraMinutes: z.number().int().min(0).max(1440).optional(),
  occupantCount: z.number().int().min(0).max(500).nullable().optional(),
  petCount: z.number().int().min(0).max(100).optional(),
  dwellingType: dwellingTypeSchema.nullable().optional(),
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
  parentJobTypeId: z.string().uuid().nullable().optional(),
  aliases: z.array(z.string().trim().min(1).max(120)).max(30).default([]),
  sourceLanguage: supportedLocaleSchema.default('sv'),
  description: z.string().trim().max(1000).nullable().optional(),
  pricingMode: pricingModeSchema.default('hourly'),
  defaultHourlyRateOre: z.number().int().min(0).max(10_000_000).nullable().optional(),
  defaultPerSqmRateOre: z.number().int().min(0).max(10_000_000).nullable().optional(),
  defaultIsRutEligible: z.boolean().default(true),
  vatRateBps: z.number().int().min(0).max(10_000).default(2500),
  category: z.enum(['residential', 'commercial', 'property']).nullable().optional(),
});

export const updateJobTypeRequestSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  parentJobTypeId: z.string().uuid().nullable().optional(),
  aliases: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
  sourceLanguage: supportedLocaleSchema.optional(),
  editingLanguage: supportedLocaleSchema.optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  pricingMode: pricingModeSchema.optional(),
  defaultHourlyRateOre: z.number().int().min(0).max(10_000_000).nullable().optional(),
  defaultPerSqmRateOre: z.number().int().min(0).max(10_000_000).nullable().optional(),
  defaultIsRutEligible: z.boolean().optional(),
  vatRateBps: z.number().int().min(0).max(10_000).optional(),
  category: z.enum(['residential', 'commercial', 'property']).nullable().optional(),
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

export type CreateCustomerRequest = z.input<typeof createCustomerRequestSchema>;
export type UpdateCustomerRequest = z.infer<typeof updateCustomerRequestSchema>;
export type CreateSiteRequest = z.input<typeof createSiteRequestSchema>;
export type UpdateSiteRequest = z.infer<typeof updateSiteRequestSchema>;
export type CreateJobTypeRequest = z.input<typeof createJobTypeRequestSchema>;
export type UpdateJobTypeRequest = z.infer<typeof updateJobTypeRequestSchema>;
export type TriggerSyncRequest = z.infer<typeof triggerSyncRequestSchema>;
export type TriggerRetentionRequest = z.infer<typeof triggerRetentionRequestSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
export type UpdateTenantDurationSettingsRequest = z.infer<typeof updateTenantDurationSettingsSchema>;
