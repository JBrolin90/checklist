import type { CustomerType, OverrideType, SupportedLocale } from './types.js';
import type {
  CalendarUnit,
  ChecklistItemOrigin,
  FrequencyType,
  JobPriceSnapshotDto,
  RoomCategory,
  SiteRoomDto,
  TemplateBlockDto,
} from './types-structured.js';

export interface TemplateJobTypeLinkDto {
  jobTypeId: string;
  isDefault: boolean;
}

export interface TemplateImportItemDto {
  itemKey: string;
  sectionName?: string | null;
  sourceLanguage: SupportedLocale;
  sourceText: string;
  sortOrder: number;
  instructions?: string | null;
  prerequisites?: string | null;
  frequencyType?: FrequencyType;
  cadenceInterval?: number | null;
  cadenceOffset?: number | null;
  calendarUnit?: CalendarUnit | null;
  estimatedMinutes?: number;
}

export interface TemplateImportPayloadDto {
  version: 1;
  templateId?: string;
  jobTypeCode?: string;
  jobTypeId?: string;
  jobTypeCodes?: string[];
  jobTypeIds?: string[];
  jobTypeLinks?: TemplateJobTypeLinkDto[];
  templateName: string;
  defaultSourceLanguage: SupportedLocale;
  items: TemplateImportItemDto[];
}

export interface TemplateItemDto {
  id: string;
  templateId: string;
  itemKey: string;
  sectionName: string | null;
  sourceLanguage: SupportedLocale;
  sourceText: string;
  instructions?: string | null;
  prerequisites?: string | null;
  frequencyType?: FrequencyType;
  cadenceInterval?: number | null;
  cadenceOffset?: number | null;
  calendarUnit?: CalendarUnit | null;
  estimatedMinutes?: number;
  sortOrder: number;
  isActive: boolean;
}

export interface ChecklistTemplateDto {
  id: string;
  tenantId: string;
  jobTypeId: string | null;
  parentTemplateId?: string | null;
  name: string;
  translatedName?: string;
  description?: string | null;
  translatedDescription?: string | null;
  category?: RoomCategory | null;
  defaultSourceLanguage?: SupportedLocale;
  version: number;
  isActive: boolean;
  jobTypes?: TemplateJobTypeLinkDto[];
  blocks?: TemplateBlockDto[];
  blockCount?: number;
  itemCount?: number;
  items?: TemplateItemDto[];
}

export interface SiteItemOverrideDto {
  id: string;
  tenantId: string;
  siteId: string;
  templateId: string;
  overrideType: OverrideType;
  targetTemplateItemId: string | null;
  targetRoomBlockItemId?: string | null;
  siteRoomId?: string | null;
  sectionName: string | null;
  sourceLanguage: SupportedLocale | null;
  sourceText: string | null;
  instructions?: string | null;
  prerequisites?: string | null;
  frequencyType?: FrequencyType | null;
  calendarUnit?: CalendarUnit | null;
  estimatedMinutes?: number | null;
  sortOrder: number | null;
  cadenceInterval: number | null;
  cadenceOffset: number | null;
  isActive: boolean;
}

export interface ResolvedChecklistItemDto {
  itemKey: string;
  sectionName: string | null;
  siteRoomId?: string | null;
  roomLabel?: string | null;
  floor?: number | null;
  sourceLanguage: SupportedLocale;
  sourceText: string;
  instructions?: string | null;
  prerequisites?: string | null;
  frequencyType?: FrequencyType;
  estimatedMinutes?: number;
  sortOrder: number;
  origin: ChecklistItemOrigin;
  sourceTemplateItemId: string | null;
  sourceRoomBlockItemId?: string | null;
  sourceOverrideId: string | null;
  addonId?: string | null;
}

export interface SiteResolvedChecklistResponseDto {
  site: {
    id: string;
    customerId: string;
    name: string;
    defaultJobTypeId: string | null;
    baseTemplateId: string | null;
    areaSqm?: number | null;
    isRutEligible?: boolean | null;
    occupantCount?: number | null;
    petCount?: number;
  };
  customer: {
    id: string;
    name: string;
    defaultJobTypeId: string | null;
    baseTemplateId: string | null;
    customerType?: CustomerType | null;
    isRutEligible?: boolean | null;
  };
  effectiveTemplate: ChecklistTemplateDto | null;
  templateSource: 'explicit' | 'site_base' | 'customer_base' | 'job_type_default' | 'none';
  baseItems: TemplateItemDto[];
  overrides: SiteItemOverrideDto[];
  siteRooms?: SiteRoomDto[];
  resolvedItems: ResolvedChecklistItemDto[];
  estimatedMinutes?: number;
  occupancyExtraMinutes?: number;
  priceEstimate?: JobPriceSnapshotDto | null;
}
