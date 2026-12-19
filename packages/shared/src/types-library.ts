import type { SupportedLocale } from './types.js';
import type {
  AddonPricingMode,
  CalendarUnit,
  FrequencyType,
  RoomCategory,
} from './types-structured.js';

export interface EmployeeCustomerSummaryDto {
  customerId: string;
  customerName: string;
  customerStatus: string;
  lastJobDate: string | null;
  visitCount: number;
  hoursLast30d: number;
}

export interface EmployeeRecordDto {
  id: string;
  tenantId: string;
  displayName: string;
  givenName: string | null;
  familyName: string | null;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  lastJobDate?: string | null;
  hoursPerMonth?: number;
  customerCount?: number;
  externalSource: string | null;
  externalId: string | null;
  linkedUserIds?: string[];
  createdAt: string;
}

export interface CatalogItemDto {
  id: string;
  tenantId: string;
  code: string;
  sourceLanguage: SupportedLocale;
  sourceText: string;
  translatedText?: string;
  instructions: string | null;
  translatedInstructions?: string | null;
  prerequisites: string | null;
  translatedPrerequisites?: string | null;
  frequencyType: FrequencyType;
  cadenceInterval: number | null;
  cadenceOffset: number | null;
  calendarUnit: CalendarUnit | null;
  estimatedMinutes: number;
  pricingMode: AddonPricingMode;
  defaultPriceOre: number;
  unitLabel: string | null;
  translatedUnitLabel?: string | null;
  isRutEligible: boolean;
  customerBookable: boolean;
  applicableRoomBlockIds: string[];
  linkedRoomBlockIds: string[];
  isActive: boolean;
  translated?: boolean;
}

export interface RoomBlockItemLinkDto {
  id: string;
  roomBlockId: string;
  itemId: string;
  sortOrder: number;
  overrideEstimatedMinutes: number | null;
  overrideFrequencyType: FrequencyType | null;
  overrideCadenceInterval: number | null;
  overrideCadenceOffset: number | null;
  overrideCalendarUnit: CalendarUnit | null;
  overrideInstructions: string | null;
  isActive: boolean;
  item?: CatalogItemDto;
}

export interface InheritedRoomBlockItemLinkDto extends RoomBlockItemLinkDto {
  sourceRoomBlockId: string;
  sourceRoomBlockName: string;
}

export interface LibraryPremiseCategoryMeta {
  category: RoomCategory | null;
}

export type SanitizeActionType = 'keep' | 'rename' | 'split' | 'merge';

export interface SanitizeSourceRefDto {
  id: string;
  code: string;
  sourceText: string;
}

export interface SanitizeCandidateItemDto {
  code: string;
  sourceText: string;
  instructions: string | null;
  prerequisites: string | null;
  frequencyType?: FrequencyType;
  cadenceInterval?: number | null;
  cadenceOffset?: number | null;
  calendarUnit?: CalendarUnit | null;
  estimatedMinutes?: number;
  pricingMode?: AddonPricingMode;
  defaultPriceOre?: number;
  unitLabel?: string | null;
  isRutEligible?: boolean;
  customerBookable?: boolean;
}

export interface SanitizeProposalActionDto {
  id: string;
  action: SanitizeActionType;
  sourceItemIds: string[];
  sourceItems: SanitizeSourceRefDto[];
  resultItems: SanitizeCandidateItemDto[];
  reason?: string;
}

export interface SanitizeCatalogPreviewResponse {
  modelName: string;
  usedFallback: boolean;
  totalBefore: number;
  totalAfter: number;
  actions: SanitizeProposalActionDto[];
}

export interface ApplySanitizeCatalogResponse {
  createdCount: number;
  updatedCount: number;
  deactivatedCount: number;
  remappedLinksCount: number;
}

export interface SanitizeSingleItemResponse {
  status: 'ok' | 'duplicate' | 'suggestion';
  modelName: string;
  usedFallback: boolean;
  reason?: string;
  existingDuplicates: SanitizeSourceRefDto[];
  suggestedItems: SanitizeCandidateItemDto[];
}

export interface TranslatePendingItemsResponse {
  viewerLanguage: SupportedLocale;
  translatedItems: Array<{
    id: string;
    translatedText: string;
    translatedInstructions: string | null;
    translatedPrerequisites: string | null;
    translatedUnitLabel: string | null;
    translated: boolean;
  }>;
}

export type SanitizeLibraryScope = 'room_types' | 'premise_types' | 'job_types';

export type SanitizeEntityActionType =
  | 'keep'
  | 'rename'
  | 'recategorize'
  | 'deactivate'
  | 'split'
  | 'inherit'
  | 'split_note'
  | 'inherit_note';

export interface SanitizeSplitTargetDto {
  code: string;
  name: string;
  category?: RoomCategory | null;
  itemIds?: string[];
}

export interface SanitizeEntitySuggestionDto {
  id: string;
  action: SanitizeEntityActionType;
  targetId: string;
  currentCode: string | null;
  currentName: string;
  currentCategory: string | null;
  suggestedCode?: string | null;
  suggestedName?: string | null;
  suggestedCategory?: RoomCategory | null;
  suggestedIsRutEligible?: boolean | null;
  suggestedParentId?: string | null;
  suggestedParentName?: string | null;
  suggestedSplits?: SanitizeSplitTargetDto[];
  reason: string;
}

export interface SanitizeEntitiesPreviewResponse {
  scope: SanitizeLibraryScope;
  modelName: string;
  usedFallback: boolean;
  suggestions: SanitizeEntitySuggestionDto[];
}

export interface ApplySanitizeEntitiesResponse {
  updatedCount: number;
  deactivatedCount: number;
}

export type SiteRoomItemOrigin = 'default' | 'inherited' | 'added';
export type SiteRoomItemOverrideAction = 'exclude' | 'add' | 'modify';

export interface SiteRoomItemDto {
  itemId: string;
  code: string;
  sourceLanguage: SupportedLocale;
  sourceText: string;
  translatedText: string;
  origin: SiteRoomItemOrigin;
  sourceRoomBlockId: string | null;
  sourceRoomBlockName: string | null;
  overrideAction: SiteRoomItemOverrideAction | null;
  excluded: boolean;
  estimatedMinutes: number;
  frequencyType: FrequencyType;
  cadenceInterval: number | null;
  instructions: string | null;
  sortOrder: number;
}
