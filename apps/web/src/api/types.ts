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

export interface SyncRunDto {
  id: string;
  tenantId: string;
  source: string;
  dryRun: boolean;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  customersSynced?: number;
  sitesSynced?: number;
  employeesSynced?: number;
  jobTypesSynced?: number;
  errorMessage?: string | null;
}

export interface AdminOverviewResponse {
  tenantId: string;
  serverTimestamp: string;
  counts: {
    users: number;
    activeUsers: number;
    customers: number;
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
