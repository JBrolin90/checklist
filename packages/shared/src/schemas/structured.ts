import { z } from 'zod';
import {
  ADDON_PRICING_MODES,
  CALENDAR_UNITS,
  FREQUENCY_TYPES,
  PRICING_MODES,
  ROOM_CATEGORIES,
} from '../types-structured.js';
import { supportedLocaleSchema } from './auth.js';
import { MAX_FLOOR_INDEX, MIN_FLOOR_INDEX } from '../floors.js';

export const frequencyTypeSchema = z.enum(FREQUENCY_TYPES);
export const calendarUnitSchema = z.enum(CALENDAR_UNITS);
export const pricingModeSchema = z.enum(PRICING_MODES);
export const addonPricingModeSchema = z.enum(ADDON_PRICING_MODES);
export const roomCategorySchema = z.enum(ROOM_CATEGORIES);

const codeRegex = /^[a-zA-Z0-9._-]+$/;

export const catalogCodeSchema = z.string().trim().min(1).max(80).regex(codeRegex);
export const optionalLongTextSchema = z.string().trim().max(1000).nullable().optional();

export const structuredItemMetadataFields = {
  instructions: optionalLongTextSchema,
  prerequisites: optionalLongTextSchema,
  frequencyType: frequencyTypeSchema.optional(),
  cadenceInterval: z.number().int().min(1).max(365).nullable().optional(),
  cadenceOffset: z.number().int().min(0).max(364).nullable().optional(),
  calendarUnit: calendarUnitSchema.nullable().optional(),
  estimatedMinutes: z.number().int().min(0).max(1440).optional(),
};

export const roomBlockItemInputSchema = z.object({
  itemKey: catalogCodeSchema,
  sourceLanguage: supportedLocaleSchema.default('sv'),
  sourceText: z.string().trim().min(1).max(500),
  ...structuredItemMetadataFields,
  sortOrder: z.number().int().min(0).max(100_000).default(0),
  isActive: z.boolean().default(true),
});

export const updateRoomBlockItemRequestSchema = z.object({
  sourceLanguage: supportedLocaleSchema.optional(),
  sourceText: z.string().trim().min(1).max(500).optional(),
  ...structuredItemMetadataFields,
  sortOrder: z.number().int().min(0).max(100_000).optional(),
  isActive: z.boolean().optional(),
});

export const createRoomBlockRequestSchema = z.object({
  code: catalogCodeSchema,
  name: z.string().trim().min(1).max(200),
  parentRoomBlockId: z.string().uuid().nullable().optional(),
  sourceLanguage: supportedLocaleSchema.default('sv'),
  category: roomCategorySchema.default('residential'),
  description: optionalLongTextSchema,
  instructions: optionalLongTextSchema,
  prerequisites: optionalLongTextSchema,
  baseMinutes: z.number().int().min(0).max(1440).default(0),
  sortOrder: z.number().int().min(0).max(100_000).default(0),
  items: z.array(roomBlockItemInputSchema).max(200).optional(),
});

export const updateRoomBlockRequestSchema = z.object({
  editingLanguage: supportedLocaleSchema.optional(),
  parentRoomBlockId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1).max(200).optional(),
  sourceLanguage: supportedLocaleSchema.optional(),
  category: roomCategorySchema.optional(),
  description: optionalLongTextSchema,
  instructions: optionalLongTextSchema,
  prerequisites: optionalLongTextSchema,
  baseMinutes: z.number().int().min(0).max(1440).optional(),
  sortOrder: z.number().int().min(0).max(100_000).optional(),
  isActive: z.boolean().optional(),
});

export const addonItemInputSchema = z.object({
  itemKey: catalogCodeSchema,
  sourceLanguage: supportedLocaleSchema.default('sv'),
  sourceText: z.string().trim().min(1).max(500),
  instructions: optionalLongTextSchema,
  estimatedMinutes: z.number().int().min(0).max(1440).default(0),
  sortOrder: z.number().int().min(0).max(100_000).default(0),
  isActive: z.boolean().default(true),
});

export const createAddonRequestSchema = z.object({
  code: catalogCodeSchema,
  name: z.string().trim().min(1).max(200),
  sourceLanguage: supportedLocaleSchema.default('sv'),
  description: optionalLongTextSchema,
  instructions: optionalLongTextSchema,
  prerequisites: optionalLongTextSchema,
  estimatedMinutes: z.number().int().min(0).max(1440).default(30),
  pricingMode: addonPricingModeSchema.default('fixed'),
  defaultPriceOre: z.number().int().min(0).max(10_000_000).default(0),
  unitLabel: z.string().trim().max(80).nullable().optional(),
  isRutEligible: z.boolean().default(true),
  customerBookable: z.boolean().default(true),
  applicableRoomBlockIds: z.array(z.string().uuid()).max(100).optional(),
  items: z.array(addonItemInputSchema).max(100).optional(),
});

export const updateAddonRequestSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  sourceLanguage: supportedLocaleSchema.optional(),
  description: optionalLongTextSchema,
  instructions: optionalLongTextSchema,
  prerequisites: optionalLongTextSchema,
  estimatedMinutes: z.number().int().min(0).max(1440).optional(),
  pricingMode: addonPricingModeSchema.optional(),
  defaultPriceOre: z.number().int().min(0).max(10_000_000).optional(),
  unitLabel: z.string().trim().max(80).nullable().optional(),
  isRutEligible: z.boolean().optional(),
  customerBookable: z.boolean().optional(),
  applicableRoomBlockIds: z.array(z.string().uuid()).max(100).optional(),
  isActive: z.boolean().optional(),
});

export const templateBlockInputSchema = z.object({
  roomBlockId: z.string().uuid(),
  defaultQuantity: z.number().int().min(1).max(50).default(1),
  sortOrder: z.number().int().min(0).max(100_000).default(0),
  isActive: z.boolean().default(true),
});

export const setTemplateBlocksRequestSchema = z.object({
  blocks: z.array(templateBlockInputSchema).max(100),
});

export const createSiteRoomRequestSchema = z.object({
  roomBlockId: z.string().uuid(),
  label: z.string().trim().min(1).max(200),
  sourceLanguage: supportedLocaleSchema.default('sv'),
  quantityIndex: z.number().int().min(1).max(100).default(1),
  floor: z.number().int().min(MIN_FLOOR_INDEX).max(MAX_FLOOR_INDEX).default(0),
  areaSqm: z.number().int().min(0).max(100_000).nullable().optional(),
  extraMinutes: z.number().int().min(0).max(1440).default(0),
  instructions: optionalLongTextSchema,
  sortOrder: z.number().int().min(0).max(100_000).default(0),
});

export const updateSiteRoomRequestSchema = z.object({
  label: z.string().trim().min(1).max(200).optional(),
  sourceLanguage: supportedLocaleSchema.optional(),
  quantityIndex: z.number().int().min(1).max(100).optional(),
  floor: z.number().int().min(MIN_FLOOR_INDEX).max(MAX_FLOOR_INDEX).optional(),
  areaSqm: z.number().int().min(0).max(100_000).nullable().optional(),
  extraMinutes: z.number().int().min(0).max(1440).optional(),
  instructions: optionalLongTextSchema,
  sortOrder: z.number().int().min(0).max(100_000).optional(),
  isActive: z.boolean().optional(),
});

export const upsertSiteAddonConfigRequestSchema = z.object({
  isRecurring: z.boolean().default(false),
  cadenceInterval: z.number().int().min(1).max(365).nullable().optional(),
  cadenceOffset: z.number().int().min(0).max(364).nullable().optional(),
  quantity: z.number().int().min(1).max(100).default(1),
  customPriceOre: z.number().int().min(0).max(10_000_000).nullable().optional(),
  customMinutes: z.number().int().min(0).max(1440).nullable().optional(),
  isActive: z.boolean().default(true),
});

export const attachJobAddonRequestSchema = z.object({
  addonId: z.string().uuid(),
  quantity: z.number().int().min(1).max(100).default(1),
});

export type RoomBlockItemInput = z.input<typeof roomBlockItemInputSchema>;
export type CreateRoomBlockRequest = z.input<typeof createRoomBlockRequestSchema>;
export type UpdateRoomBlockRequest = z.infer<typeof updateRoomBlockRequestSchema>;
export type CreateAddonRequest = z.input<typeof createAddonRequestSchema>;
export type UpdateAddonRequest = z.infer<typeof updateAddonRequestSchema>;
export type TemplateBlockInput = z.input<typeof templateBlockInputSchema>;
export type SetTemplateBlocksRequest = z.input<typeof setTemplateBlocksRequestSchema>;
export type CreateSiteRoomRequest = z.input<typeof createSiteRoomRequestSchema>;
export type UpdateSiteRoomRequest = z.infer<typeof updateSiteRoomRequestSchema>;
export type UpsertSiteAddonConfigRequest = z.input<typeof upsertSiteAddonConfigRequestSchema>;
export type AttachJobAddonRequest = z.input<typeof attachJobAddonRequestSchema>;
