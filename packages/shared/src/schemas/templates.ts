import { z } from 'zod';
import { OVERRIDE_TYPES } from '../types.js';
import { supportedLocaleSchema } from './auth.js';

export const overrideTypeSchema = z.enum(OVERRIDE_TYPES);

export const itemKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-zA-Z0-9._-]+$/);

export const sectionNameSchema = z.string().trim().min(1).max(120).nullable().optional();

export const templateJobTypeLinkSchema = z.object({
  jobTypeId: z.string().uuid(),
  isDefault: z.boolean().default(false),
});

export const templateItemInputSchema = z.object({
  itemKey: itemKeySchema,
  sectionName: sectionNameSchema,
  sourceLanguage: supportedLocaleSchema,
  sourceText: z.string().trim().min(1).max(500),
  sortOrder: z.number().int().min(0).max(100_000),
  isActive: z.boolean().default(true),
});

export const createTemplateRequestSchema = z.object({
  jobTypeId: z.string().uuid().optional(),
  jobTypeLinks: z.array(templateJobTypeLinkSchema).max(50).optional(),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).nullable().optional(),
  defaultSourceLanguage: supportedLocaleSchema.default('sv'),
  items: z.array(templateItemInputSchema).min(1).max(500),
});

export const updateTemplateRequestSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  defaultSourceLanguage: supportedLocaleSchema.optional(),
  isActive: z.boolean().optional(),
  jobTypeLinks: z.array(templateJobTypeLinkSchema).max(50).optional(),
  items: z.array(templateItemInputSchema).min(1).max(500).optional(),
});

export const setTemplateJobTypesRequestSchema = z.object({
  jobTypeLinks: z.array(templateJobTypeLinkSchema).max(50),
});

const cadenceFields = {
  cadenceInterval: z.number().int().min(1).max(365).nullable().optional(),
  cadenceOffset: z.number().int().min(0).max(364).nullable().optional(),
};

const addOverrideSchema = z.object({
  siteId: z.string().uuid(),
  templateId: z.string().uuid(),
  overrideType: z.literal('add'),
  targetTemplateItemId: z.null().optional(),
  sectionName: sectionNameSchema,
  sourceLanguage: supportedLocaleSchema,
  sourceText: z.string().trim().min(1).max(500),
  sortOrder: z.number().int().min(0).max(100_000).default(1000),
  ...cadenceFields,
});

const subtractOverrideSchema = z.object({
  siteId: z.string().uuid(),
  templateId: z.string().uuid(),
  overrideType: z.literal('subtract'),
  targetTemplateItemId: z.string().uuid(),
  sectionName: z.null().optional(),
  sourceLanguage: z.null().optional(),
  sourceText: z.null().optional(),
  sortOrder: z.null().optional(),
  ...cadenceFields,
});

export const createSiteOverrideRequestSchema = z
  .discriminatedUnion('overrideType', [addOverrideSchema, subtractOverrideSchema])
  .superRefine((data, ctx) => {
    if (
      data.cadenceInterval !== undefined &&
      data.cadenceInterval !== null &&
      data.cadenceOffset !== undefined &&
      data.cadenceOffset !== null &&
      data.cadenceOffset >= data.cadenceInterval
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['cadenceOffset'],
        message: 'cadenceOffset must be strictly less than cadenceInterval',
      });
    }
  });

export const updateSiteOverrideRequestSchema = z.object({
  sectionName: sectionNameSchema,
  sourceLanguage: supportedLocaleSchema.optional(),
  sourceText: z.string().trim().min(1).max(500).optional(),
  sortOrder: z.number().int().min(0).max(100_000).optional(),
  cadenceInterval: z.number().int().min(1).max(365).nullable().optional(),
  cadenceOffset: z.number().int().min(0).max(364).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const templateImportItemSchema = z.object({
  itemKey: itemKeySchema,
  sectionName: sectionNameSchema,
  sourceLanguage: supportedLocaleSchema,
  sourceText: z.string().trim().min(1).max(500),
  sortOrder: z.number().int().min(0).max(100_000),
});

const jobTypeCodeSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9._-]+$/);

export const templateImportPayloadSchema = z.object({
  version: z.literal(1),
  templateId: z.string().uuid().optional(),
  jobTypeCode: jobTypeCodeSchema.optional(),
  jobTypeId: z.string().uuid().optional(),
  jobTypeCodes: z.array(jobTypeCodeSchema).max(50).optional(),
  jobTypeIds: z.array(z.string().uuid()).max(50).optional(),
  jobTypeLinks: z.array(templateJobTypeLinkSchema).max(50).optional(),
  templateName: z.string().trim().min(1).max(200),
  defaultSourceLanguage: supportedLocaleSchema,
  items: z.array(templateImportItemSchema).min(1).max(500),
});

export const templateImportRequestSchema = z.object({
  payload: templateImportPayloadSchema,
  dryRun: z.boolean().default(false),
  mode: z.enum(['create', 'upsert_default']).optional(),
});

export type TemplateJobTypeLinkInput = z.infer<typeof templateJobTypeLinkSchema>;
export type TemplateItemInput = z.infer<typeof templateItemInputSchema>;
export type CreateTemplateRequest = z.infer<typeof createTemplateRequestSchema>;
export type UpdateTemplateRequest = z.infer<typeof updateTemplateRequestSchema>;
export type SetTemplateJobTypesRequest = z.infer<typeof setTemplateJobTypesRequestSchema>;
export type CreateSiteOverrideRequest = z.infer<typeof createSiteOverrideRequestSchema>;
export type UpdateSiteOverrideRequest = z.infer<typeof updateSiteOverrideRequestSchema>;
export type TemplateImportItem = z.infer<typeof templateImportItemSchema>;
export type TemplateImportPayload = z.infer<typeof templateImportPayloadSchema>;
export type TemplateImportRequest = z.infer<typeof templateImportRequestSchema>;
