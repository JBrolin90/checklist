import { z } from 'zod';
import { supportedLocaleSchema } from './auth.js';
import {
  addonPricingModeSchema,
  calendarUnitSchema,
  catalogCodeSchema,
  frequencyTypeSchema,
  optionalLongTextSchema,
  roomCategorySchema,
} from './structured.js';

export const createEmployeeRecordSchema = z.object({
  displayName: z.string().trim().min(1).max(200),
  givenName: z.string().trim().min(1).max(100).nullable().optional(),
  familyName: z.string().trim().min(1).max(100).nullable().optional(),
  email: z.string().trim().email().max(200).nullable().optional(),
  phone: z.string().trim().max(64).nullable().optional(),
  isActive: z.boolean().default(true),
});

export const updateEmployeeRecordSchema = z.object({
  displayName: z.string().trim().min(1).max(200).optional(),
  givenName: z.string().trim().min(1).max(100).nullable().optional(),
  familyName: z.string().trim().min(1).max(100).nullable().optional(),
  email: z.string().trim().email().max(200).nullable().optional(),
  phone: z.string().trim().max(64).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const updateUserLinksSchema = z.object({
  customerId: z.string().uuid().nullable().optional(),
  employeeId: z.string().uuid().nullable().optional(),
});

export const createCatalogItemSchema = z.object({
  code: catalogCodeSchema,
  sourceLanguage: supportedLocaleSchema.default('sv'),
  sourceText: z.string().trim().min(1).max(500),
  instructions: optionalLongTextSchema,
  prerequisites: optionalLongTextSchema,
  frequencyType: frequencyTypeSchema.default('every_visit'),
  cadenceInterval: z.number().int().min(1).max(365).nullable().optional(),
  cadenceOffset: z.number().int().min(0).max(364).nullable().optional(),
  calendarUnit: calendarUnitSchema.nullable().optional(),
  estimatedMinutes: z.number().int().min(0).max(1440).default(10),
  pricingMode: addonPricingModeSchema.default('hourly'),
  defaultPriceOre: z.number().int().min(0).max(10_000_000).default(0),
  unitLabel: z.string().trim().max(80).nullable().optional(),
  isRutEligible: z.boolean().default(true),
  customerBookable: z.boolean().default(true),
  applicableRoomBlockIds: z.array(z.string().uuid()).max(100).optional(),
});

export const updateCatalogItemSchema = z.object({
  editingLanguage: supportedLocaleSchema.optional(),
  sourceLanguage: supportedLocaleSchema.optional(),
  sourceText: z.string().trim().min(1).max(500).optional(),
  instructions: optionalLongTextSchema,
  prerequisites: optionalLongTextSchema,
  frequencyType: frequencyTypeSchema.optional(),
  cadenceInterval: z.number().int().min(1).max(365).nullable().optional(),
  cadenceOffset: z.number().int().min(0).max(364).nullable().optional(),
  calendarUnit: calendarUnitSchema.nullable().optional(),
  estimatedMinutes: z.number().int().min(0).max(1440).optional(),
  pricingMode: addonPricingModeSchema.optional(),
  defaultPriceOre: z.number().int().min(0).max(10_000_000).optional(),
  unitLabel: z.string().trim().max(80).nullable().optional(),
  isRutEligible: z.boolean().optional(),
  customerBookable: z.boolean().optional(),
  applicableRoomBlockIds: z.array(z.string().uuid()).max(100).optional(),
  isActive: z.boolean().optional(),
});

export const roomBlockItemLinkInputSchema = z.object({
  itemId: z.string().uuid(),
  sortOrder: z.number().int().min(0).max(100_000).default(0),
  overrideEstimatedMinutes: z.number().int().min(0).max(1440).nullable().optional(),
  overrideFrequencyType: frequencyTypeSchema.nullable().optional(),
  overrideCadenceInterval: z.number().int().min(1).max(365).nullable().optional(),
  overrideCadenceOffset: z.number().int().min(0).max(364).nullable().optional(),
  overrideCalendarUnit: calendarUnitSchema.nullable().optional(),
  overrideInstructions: optionalLongTextSchema,
  isActive: z.boolean().default(true),
});

export const setRoomBlockItemLinksSchema = z.object({
  links: z.array(roomBlockItemLinkInputSchema).max(200),
});

export const optionalRoomCategorySchema = roomCategorySchema.nullable().optional();

export const sanitizeActionTypeSchema = z.enum(['keep', 'rename', 'split', 'merge']);

export const sanitizeCandidateItemSchema = z.object({
  code: catalogCodeSchema,
  sourceText: z.string().trim().min(1).max(500),
  instructions: optionalLongTextSchema,
  prerequisites: optionalLongTextSchema,
  frequencyType: frequencyTypeSchema.optional(),
  cadenceInterval: z.number().int().min(1).max(365).nullable().optional(),
  cadenceOffset: z.number().int().min(0).max(364).nullable().optional(),
  calendarUnit: calendarUnitSchema.nullable().optional(),
  estimatedMinutes: z.number().int().min(0).max(1440).optional(),
  pricingMode: addonPricingModeSchema.optional(),
  defaultPriceOre: z.number().int().min(0).max(10_000_000).optional(),
  unitLabel: z.string().trim().max(80).nullable().optional(),
  isRutEligible: z.boolean().optional(),
  customerBookable: z.boolean().optional(),
});

export const sanitizeProposalActionSchema = z.object({
  action: sanitizeActionTypeSchema,
  sourceItemIds: z.array(z.string().uuid()).min(1).max(50),
  resultItems: z.array(sanitizeCandidateItemSchema).min(1).max(20),
  reason: z.string().trim().max(500).optional(),
});

export const applySanitizeCatalogSchema = z.object({
  actions: z.array(sanitizeProposalActionSchema).min(1).max(200),
});

export const sanitizeSingleItemSchema = z.object({
  code: z.string().trim().max(64).optional(),
  sourceLanguage: supportedLocaleSchema.default('sv'),
  sourceText: z.string().trim().min(1).max(500),
  instructions: optionalLongTextSchema,
  prerequisites: optionalLongTextSchema,
  estimatedMinutes: z.number().int().min(0).max(1440).default(10),
});

export const translatePendingItemsSchema = z.object({
  lang: supportedLocaleSchema,
  itemIds: z.array(z.string().uuid()).min(1).max(50),
});

export const sanitizeLibraryScopeSchema = z.enum(['room_types', 'premise_types', 'job_types']);

export const sanitizeEntityActionTypeSchema = z.enum([
  'keep',
  'rename',
  'recategorize',
  'deactivate',
  'split',
  'inherit',
  'split_note',
  'inherit_note',
]);

export const sanitizeSplitTargetSchema = z.object({
  code: catalogCodeSchema,
  name: z.string().trim().min(1).max(200),
  category: roomCategorySchema.nullable().optional(),
  itemIds: z.array(z.string().uuid()).max(200).optional(),
});

export const applySanitizeEntityChangeSchema = z.object({
  action: sanitizeEntityActionTypeSchema,
  targetId: z.string().uuid(),
  suggestedCode: catalogCodeSchema.nullable().optional(),
  suggestedName: z.string().trim().min(1).max(200).nullable().optional(),
  suggestedCategory: roomCategorySchema.nullable().optional(),
  suggestedIsRutEligible: z.boolean().nullable().optional(),
  suggestedParentId: z.string().uuid().nullable().optional(),
  suggestedSplits: z.array(sanitizeSplitTargetSchema).min(2).max(10).optional(),
});

export const applySanitizeEntitiesSchema = z.object({
  changes: z.array(applySanitizeEntityChangeSchema).min(1).max(200),
});

export const siteRoomItemOverrideActionSchema = z.enum(['exclude', 'add', 'modify']);

export const upsertSiteRoomItemOverrideSchema = z.object({
  action: siteRoomItemOverrideActionSchema,
  overrideEstimatedMinutes: z.number().int().min(0).max(1440).nullable().optional(),
  overrideFrequencyType: frequencyTypeSchema.nullable().optional(),
  overrideCadenceInterval: z.number().int().min(1).max(365).nullable().optional(),
  overrideInstructions: optionalLongTextSchema,
  sortOrder: z.number().int().min(0).max(100_000).optional(),
});

export type CreateEmployeeRecordRequest = z.input<typeof createEmployeeRecordSchema>;
export type UpdateEmployeeRecordRequest = z.infer<typeof updateEmployeeRecordSchema>;
export type UpdateUserLinksRequest = z.infer<typeof updateUserLinksSchema>;
export type CreateCatalogItemRequest = z.input<typeof createCatalogItemSchema>;
export type UpdateCatalogItemRequest = z.infer<typeof updateCatalogItemSchema>;
export type RoomBlockItemLinkInput = z.input<typeof roomBlockItemLinkInputSchema>;
export type SetRoomBlockItemLinksRequest = z.input<typeof setRoomBlockItemLinksSchema>;
export type SanitizeCandidateItemInput = z.input<typeof sanitizeCandidateItemSchema>;
export type SanitizeProposalActionInput = z.input<typeof sanitizeProposalActionSchema>;
export type ApplySanitizeCatalogRequest = z.input<typeof applySanitizeCatalogSchema>;
export type SanitizeSingleItemRequest = z.input<typeof sanitizeSingleItemSchema>;
export type TranslatePendingItemsRequest = z.input<typeof translatePendingItemsSchema>;
export type ApplySanitizeEntitiesRequest = z.input<typeof applySanitizeEntitiesSchema>;
export type UpsertSiteRoomItemOverrideRequest = z.input<typeof upsertSiteRoomItemOverrideSchema>;
