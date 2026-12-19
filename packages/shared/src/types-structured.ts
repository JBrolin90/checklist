import type { SupportedLocale } from './types.js';

export const FREQUENCY_TYPES = [
  'every_visit',
  'every_n_visits',
  'calendar',
  'as_needed',
  'addon',
] as const;
export type FrequencyType = (typeof FREQUENCY_TYPES)[number];

export const CALENDAR_UNITS = ['monthly', 'quarterly', 'biannual', 'annual'] as const;
export type CalendarUnit = (typeof CALENDAR_UNITS)[number];

export const PRICING_MODES = ['hourly', 'per_sqm', 'fixed'] as const;
export type PricingMode = (typeof PRICING_MODES)[number];

export const ADDON_PRICING_MODES = ['fixed', 'per_unit', 'hourly'] as const;
export type AddonPricingMode = (typeof ADDON_PRICING_MODES)[number];

export const ROOM_CATEGORIES = ['residential', 'commercial', 'property'] as const;
export type RoomCategory = (typeof ROOM_CATEGORIES)[number];

export const JOB_ADDON_STATUSES = ['requested', 'approved', 'included', 'declined'] as const;
export type JobAddonStatus = (typeof JOB_ADDON_STATUSES)[number];

export type ChecklistItemOrigin = 'base' | 'block' | 'site_add' | 'addon';

export interface RoomBlockItemDto {
  id: string;
  roomBlockId: string;
  itemKey: string;
  sourceLanguage: SupportedLocale;
  sourceText: string;
  translatedText?: string;
  instructions: string | null;
  translatedInstructions?: string | null;
  prerequisites: string | null;
  translatedPrerequisites?: string | null;
  translated?: boolean;
  frequencyType: FrequencyType;
  cadenceInterval: number | null;
  cadenceOffset: number | null;
  calendarUnit: CalendarUnit | null;
  estimatedMinutes: number;
  sortOrder: number;
  isActive: boolean;
}

export interface RoomBlockDto {
  id: string;
  tenantId: string;
  parentRoomBlockId?: string | null;
  code: string;
  name: string;
  translatedName?: string;
  sourceLanguage: SupportedLocale;
  category: RoomCategory;
  description: string | null;
  translatedDescription?: string | null;
  instructions: string | null;
  translatedInstructions?: string | null;
  prerequisites: string | null;
  translatedPrerequisites?: string | null;
  translated?: boolean;
  baseMinutes: number;
  sortOrder: number;
  isActive: boolean;
  linkedItemCount?: number;
  inheritedItemCount?: number;
  items?: RoomBlockItemDto[];
}

export interface AddonItemDto {
  id: string;
  addonId: string;
  itemKey: string;
  sourceLanguage: SupportedLocale;
  sourceText: string;
  instructions: string | null;
  estimatedMinutes: number;
  sortOrder: number;
  isActive: boolean;
}

export interface ChecklistAddonDto {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  translatedName?: string;
  sourceLanguage: SupportedLocale;
  description: string | null;
  translatedDescription?: string | null;
  instructions: string | null;
  translatedInstructions?: string | null;
  prerequisites: string | null;
  translatedPrerequisites?: string | null;
  translated?: boolean;
  estimatedMinutes: number;
  pricingMode: AddonPricingMode;
  defaultPriceOre: number;
  unitLabel: string | null;
  translatedUnitLabel?: string | null;
  isRutEligible: boolean;
  customerBookable: boolean;
  isActive: boolean;
  applicableRoomBlockIds?: string[];
  items?: AddonItemDto[];
}

export interface TemplateBlockDto {
  id: string;
  templateId: string;
  roomBlockId: string;
  defaultQuantity: number;
  sortOrder: number;
  isActive: boolean;
  roomBlock?: RoomBlockDto;
}

export interface SiteRoomDto {
  id: string;
  tenantId: string;
  siteId: string;
  roomBlockId: string;
  label: string;
  sourceLanguage: SupportedLocale;
  quantityIndex: number;
  floor?: number;
  areaSqm: number | null;
  extraMinutes: number;
  instructions: string | null;
  sortOrder: number;
  isActive: boolean;
  roomBlockName?: string;
  translatedRoomBlockName?: string;
}

export interface SiteAddonConfigDto {
  id: string;
  tenantId: string;
  siteId: string;
  addonId: string;
  isRecurring: boolean;
  cadenceInterval: number | null;
  cadenceOffset: number | null;
  quantity: number;
  customPriceOre: number | null;
  customMinutes: number | null;
  isActive: boolean;
}

export interface JobAddonDto {
  id: string;
  jobId: string;
  addonId: string;
  addonCode?: string;
  addonName?: string;
  translatedAddonName?: string;
  prerequisites?: string | null;
  translatedPrerequisites?: string | null;
  quantity: number;
  status: JobAddonStatus;
  appliedPriceOre: number | null;
  appliedMinutes: number | null;
}

export interface PriceLineItemDto {
  kind: 'base_labor' | 'addon' | 'travel_fee' | 'material_fee';
  code: string;
  label: string;
  quantity: number;
  unitPriceOre: number;
  grossTotalOre: number;
  rutEligible: boolean;
  rutDiscountOre: number;
}

export interface JobPriceSnapshotDto {
  currency: 'SEK';
  pricingMode: PricingMode;
  isRutEligible: boolean;
  customerRutEligible?: boolean;
  vatRateBps: number;
  estimatedMinutes: number;
  occupancyExtraMinutes?: number;
  subtotalExclVatOre: number;
  vatOre: number;
  grossTotalOre: number;
  rutDiscountOre: number;
  customerPayableOre: number;
  lineItems: PriceLineItemDto[];
}

export interface CustomerAddonCatalogItemDto {
  id: string;
  code: string;
  name: string;
  translatedName: string;
  sourceLanguage: SupportedLocale;
  description: string | null;
  instructions: string | null;
  translatedInstructions: string | null;
  prerequisites: string | null;
  translatedPrerequisites: string | null;
  estimatedMinutes: number;
  pricingMode: AddonPricingMode;
  unitLabel: string | null;
  translatedUnitLabel?: string | null;
  effectiveGrossPriceOre: number;
  effectivePayableOre: number;
  isRutEligible: boolean;
  applicableRoomBlockIds?: string[];
}
