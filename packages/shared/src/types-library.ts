import type { SupportedLocale } from './types.js';
import type {
  AddonPricingMode,
  CalendarUnit,
  FrequencyType,
  RoomCategory,
} from './types-structured.js';

export interface EmployeeRecordDto {
  id: string;
  tenantId: string;
  displayName: string;
  givenName: string | null;
  familyName: string | null;
  email: string | null;
  phone: string | null;
  isActive: boolean;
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

export interface LibraryPremiseCategoryMeta {
  category: RoomCategory | null;
}
