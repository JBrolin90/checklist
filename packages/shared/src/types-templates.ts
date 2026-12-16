import type { OverrideType, SupportedLocale } from './types.js';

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
  sortOrder: number;
  isActive: boolean;
}

export interface ChecklistTemplateDto {
  id: string;
  tenantId: string;
  jobTypeId: string | null;
  name: string;
  description?: string | null;
  defaultSourceLanguage?: SupportedLocale;
  version: number;
  isActive: boolean;
  jobTypes?: TemplateJobTypeLinkDto[];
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
  sectionName: string | null;
  sourceLanguage: SupportedLocale | null;
  sourceText: string | null;
  sortOrder: number | null;
  cadenceInterval: number | null;
  cadenceOffset: number | null;
  isActive: boolean;
}

export interface ResolvedChecklistItemDto {
  itemKey: string;
  sectionName: string | null;
  sourceLanguage: SupportedLocale;
  sourceText: string;
  sortOrder: number;
  origin: 'base' | 'site_add';
  sourceTemplateItemId: string | null;
  sourceOverrideId: string | null;
}

export interface SiteResolvedChecklistResponseDto {
  site: {
    id: string;
    customerId: string;
    name: string;
    defaultJobTypeId: string | null;
    baseTemplateId: string | null;
  };
  customer: {
    id: string;
    name: string;
    defaultJobTypeId: string | null;
    baseTemplateId: string | null;
  };
  effectiveTemplate: ChecklistTemplateDto | null;
  templateSource: 'explicit' | 'site_base' | 'customer_base' | 'job_type_default' | 'none';
  baseItems: TemplateItemDto[];
  overrides: SiteItemOverrideDto[];
  resolvedItems: ResolvedChecklistItemDto[];
}
