import type {
  AuthTokensResponse,
  ChecklistAddonDto,
  ChecklistTemplateDto,
  CustomerDto,
  JobAddonDto,
  JobChecklistItemDto,
  JobDto,
  JobNoteDto,
  JobPhotoDto,
  JobPriceSnapshotDto,
  JobTypeDto,
  ResolvedChecklistItemDto,
  RoomBlockDto,
  RoomBlockItemDto,
  SiteAddonConfigDto,
  SiteDto,
  SiteItemOverrideDto,
  SiteResolvedChecklistResponseDto,
  SiteRoomDto,
  SupportedLocale,
  TemplateBlockDto,
  TemplateImportItemDto,
  TemplateImportPayloadDto,
  TemplateItemDto,
  TemplateJobTypeLinkDto,
  TimeEntryDto,
  UserDto,
} from '@checklist/shared';

export type AuthUserSummary = AuthTokensResponse['user'];

export interface HealthResponse {
  status: 'ok' | 'ready' | 'not_ready';
  timestamp?: string;
  error?: string;
}

export interface NotificationDto {
  id: string;
  tenantId: string;
  recipientRole: string;
  kind: string;
  title: string;
  body: string;
  entityType: string | null;
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface SyncFieldDiffDto {
  field: string;
  from: string | null;
  to: string | null;
}

export interface SyncChangeItemDto {
  externalId: string;
  name: string;
  action: 'create' | 'update';
  fields?: SyncFieldDiffDto[];
}

export interface SyncGroupChangesDto {
  created: SyncChangeItemDto[];
  updated: SyncChangeItemDto[];
  unchangedCount: number;
}

export interface SyncChangesReportDto {
  jobTypes: SyncGroupChangesDto;
  customers: SyncGroupChangesDto;
  sites: SyncGroupChangesDto;
  employees: SyncGroupChangesDto;
}

export interface SyncSummaryDto {
  source?: string;
  dryRun?: boolean;
  activeWindowDays?: number;
  latestScheduleDate?: string | null;
  jobTypes?: { total: number; upserted: number };
  customers?: {
    total: number;
    active: number;
    inactive: number;
    upserted: number;
    classifiedPrivate?: number;
    classifiedCompany?: number;
    unclassified?: number;
  };
  sites?: { total: number; upserted: number };
  employees?: {
    total: number;
    active: number;
    inactive: number;
    upserted: number;
    customerLinksUpserted?: number;
  };
  changes?: SyncChangesReportDto;
}

export interface SyncRunDto {
  id: string;
  tenantId: string;
  source: string;
  externalSource?: string;
  dryRun: boolean;
  status: string;
  summary?: SyncSummaryDto | null;
  startedAt: string;
  finishedAt: string | null;
  errorMessage?: string | null;
}

export interface HemsConnectionSettingsDto {
  host: string;
  port: number;
  database: string;
  user: string;
  hasPassword: boolean;
  trustServerCertificate: boolean;
  source: 'db' | 'env' | 'none';
}

export interface AdminOverviewResponse {
  tenantId: string;
  serverTimestamp: string;
  counts: {
    users: number;
    activeUsers: number;
    customers: number;
    connectedCustomers: number;
    employees: number;
    connectedEmployees: number;
    sites: number;
    jobTypes: number;
    templates: number;
  };
  hemsSyncConfigured: boolean;
  recentSyncRuns: SyncRunDto[];
}

export interface RetentionRunSummary {
  dryRun: boolean;
  evaluatedAt: string;
  warnedCustomerIds: string[];
  inactivatedCustomerIds: string[];
  purgedCustomerIds: string[];
  deletedPhotoCount: number;
}

export interface MyJobsTodayResponse {
  viewerLanguage: SupportedLocale;
  serverTimestamp: string;
  jobs: JobDto[];
}

export interface JobListResponse {
  serverTimestamp: string;
  jobs: JobDto[];
}

export interface JobDetailResponse {
  viewerLanguage: SupportedLocale;
  job: JobDto;
}

export interface ToggleItemResponse {
  item: JobChecklistItemDto;
}

export interface TemplateDetailResponse {
  template: ChecklistTemplateDto;
  jobTypes?: TemplateJobTypeLinkDto[];
  blocks?: TemplateBlockDto[];
  items: TemplateItemDto[];
}

export interface ParseTemplateDocumentResponse {
  extractedFormat: string;
  draft: TemplateImportPayloadDto & { jobTypeCodes?: string[] };
  suggestedJobTypeIds: string[];
}

export interface ImportTemplateResponse {
  dryRun: boolean;
  action: 'create' | 'update';
  template?: ChecklistTemplateDto;
  jobTypes?: TemplateJobTypeLinkDto[];
  items: TemplateItemDto[] | TemplateImportItemDto[];
}

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
}

export type {
  AuthTokensResponse,
  ChecklistAddonDto,
  ChecklistTemplateDto,
  CustomerDto,
  JobAddonDto,
  JobChecklistItemDto,
  JobDto,
  JobNoteDto,
  JobPhotoDto,
  JobPriceSnapshotDto,
  JobTypeDto,
  ResolvedChecklistItemDto,
  RoomBlockDto,
  RoomBlockItemDto,
  SiteAddonConfigDto,
  SiteDto,
  SiteItemOverrideDto,
  SiteResolvedChecklistResponseDto,
  SiteRoomDto,
  SupportedLocale,
  TemplateBlockDto,
  TemplateImportItemDto,
  TemplateImportPayloadDto,
  TemplateItemDto,
  TemplateJobTypeLinkDto,
  TimeEntryDto,
  UserDto,
};
