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

export const templateItemInputSchema = z.object({
  itemKey: itemKeySchema,
  sourceLanguage: supportedLocaleSchema,
  sourceText: z.string().trim().min(1).max(500),
  sortOrder: z.number().int().min(0).max(100_000),
  isActive: z.boolean().default(true),
});

export const createTemplateRequestSchema = z.object({
  jobTypeId: z.string().uuid(),
  name: z.string().trim().min(1).max(200),
  items: z.array(templateItemInputSchema).min(1).max(200),
});

export const updateTemplateRequestSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  isActive: z.boolean().optional(),
  items: z.array(templateItemInputSchema).min(1).max(200).optional(),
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
  sourceLanguage: supportedLocaleSchema.optional(),
  sourceText: z.string().trim().min(1).max(500).optional(),
  sortOrder: z.number().int().min(0).max(100_000).optional(),
  cadenceInterval: z.number().int().min(1).max(365).nullable().optional(),
  cadenceOffset: z.number().int().min(0).max(364).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const templateImportItemSchema = z.object({
  itemKey: itemKeySchema,
  sourceLanguage: supportedLocaleSchema,
  sourceText: z.string().trim().min(1).max(500),
  sortOrder: z.number().int().min(0).max(100_000),
});

export const templateImportPayloadSchema = z
  .object({
    version: z.literal(1),
    jobTypeCode: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .regex(/^[a-zA-Z0-9._-]+$/)
      .optional(),
    jobTypeId: z.string().uuid().optional(),
    templateName: z.string().trim().min(1).max(200),
    defaultSourceLanguage: supportedLocaleSchema,
    items: z.array(templateImportItemSchema).min(1).max(200),
  })
  .superRefine((data, ctx) => {
    if (!data.jobTypeCode && !data.jobTypeId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['jobTypeCode'],
        message: 'Either jobTypeCode or jobTypeId is required',
      });
    }
  });

export const templateImportRequestSchema = z.object({
  payload: templateImportPayloadSchema,
  dryRun: z.boolean().default(false),
});

export type TemplateItemInput = z.infer<typeof templateItemInputSchema>;
export type CreateTemplateRequest = z.infer<typeof createTemplateRequestSchema>;
export type UpdateTemplateRequest = z.infer<typeof updateTemplateRequestSchema>;
export type CreateSiteOverrideRequest = z.infer<typeof createSiteOverrideRequestSchema>;
export type UpdateSiteOverrideRequest = z.infer<typeof updateSiteOverrideRequestSchema>;
export type TemplateImportItem = z.infer<typeof templateImportItemSchema>;
export type TemplateImportPayload = z.infer<typeof templateImportPayloadSchema>;
export type TemplateImportRequest = z.infer<typeof templateImportRequestSchema>;
