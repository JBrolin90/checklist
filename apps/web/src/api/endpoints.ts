import type {
  ActivateAccountRequest,
  AdminSetPasswordRequest,
  AdminUpdateUserRequest,
  AuthTokensResponse,
  CreateCustomerRequest,
  CreateJobNoteRequest,
  CreateJobRequest,
  CreateJobTypeRequest,
  CreateSiteOverrideRequest,
  CreateSiteRequest,
  CreateTemplateRequest,
  InviteUserRequest,
  InviteUserResponse,
  LoginRequest,
  SetTemplateJobTypesRequest,
  SiteDispatchHintDto,
  SupportedLocale,
  TemplateImportRequest,
  TemplateItemInput,
  UpdateCustomerRequest,
  UpdateOwnProfileRequest,
  UpdateSiteOverrideRequest,
  UpdateSiteRequest,
  UpdateTemplateRequest,
  UpdateUserRolesRequest,
} from '@checklist/shared';
import { apiClient } from './client.js';
import type {
  AdminOverviewResponse,
  AuthUserSummary,
  ChecklistTemplateDto,
  CustomerDto,
  HealthResponse,
  ImportTemplateResponse,
  JobDetailResponse,
  JobDto,
  JobListResponse,
  JobNoteDto,
  JobPhotoDto,
  JobTypeDto,
  MyJobsTodayResponse,
  NotificationDto,
  ParseTemplateDocumentResponse,
  RetentionRunSummary,
  SiteDto,
  SiteItemOverrideDto,
  SiteResolvedChecklistResponseDto,
  SyncRunDto,
  TemplateDetailResponse,
  TemplateItemDto,
  TemplateJobTypeLinkDto,
  TimeEntryDto,
  ToggleItemResponse,
  UserDto,
} from './types.js';

export const api = {
  health: () => apiClient.request<HealthResponse>('/health', { skipAuth: true }),
  ready: () => apiClient.request<HealthResponse>('/ready', { skipAuth: true }),

  login: (body: LoginRequest) =>
    apiClient.request<AuthTokensResponse>('/api/v1/auth/login', {
      method: 'POST',
      body,
      skipAuth: true,
    }),
  activate: (body: ActivateAccountRequest) =>
    apiClient.request<AuthTokensResponse>('/api/v1/auth/activate', {
      method: 'POST',
      body,
      skipAuth: true,
    }),
  logout: (refreshToken?: string) =>
    apiClient.request<void>('/api/v1/auth/logout', {
      method: 'POST',
      body: refreshToken ? { refreshToken } : {},
    }),
  me: () =>
    apiClient.request<{
      user: AuthUserSummary;
      employeeRecord?: {
        id: string;
        displayName: string;
        givenName: string | null;
        familyName: string | null;
        email: string | null;
        phone: string | null;
        isActive: boolean;
        lastJobDate: string | null;
        hoursPerMonth: number;
      } | null;
    }>('/api/v1/auth/me'),
  updateMyProfile: (body: UpdateOwnProfileRequest) =>
    apiClient.request<{ user: UserDto }>('/api/v1/users/me/profile', { method: 'PATCH', body }),
  updateUser: (userId: string, body: AdminUpdateUserRequest) =>
    apiClient.request<{ user: UserDto }>(`/api/v1/users/${userId}`, { method: 'PATCH', body }),
  setUserPassword: (userId: string, body: AdminSetPasswordRequest) =>
    apiClient.request<{ updated: boolean; userId: string }>(`/api/v1/users/${userId}/password`, { method: 'PATCH', body }),
  deleteUser: (userId: string) =>
    apiClient.request<{ deleted: boolean; userId: string }>(`/api/v1/users/${userId}`, { method: 'DELETE' }),
  inviteUser: (body: InviteUserRequest) =>
    apiClient.request<InviteUserResponse>('/api/v1/auth/invite', { method: 'POST', body }),
  updateMyLanguage: (preferredLanguage: SupportedLocale) =>
    apiClient.request<{ preferredLanguage: SupportedLocale | null }>(
      '/api/v1/users/me/preferences',
      { method: 'PATCH', body: { preferredLanguage } },
    ),

  listCustomers: () => apiClient.request<{ customers: CustomerDto[] }>('/api/v1/customers'),
  createCustomer: (body: CreateCustomerRequest) =>
    apiClient.request<{ customer: CustomerDto; site?: SiteDto }>('/api/v1/customers', {
      method: 'POST',
      body,
    }),
  updateCustomer: (customerId: string, body: UpdateCustomerRequest) =>
    apiClient.request<{ customer: CustomerDto }>(`/api/v1/customers/${customerId}`, {
      method: 'PATCH',
      body,
    }),
  listSites: () => apiClient.request<{ sites: SiteDto[] }>('/api/v1/sites'),
  createSite: (body: CreateSiteRequest) =>
    apiClient.request<{ site: SiteDto }>('/api/v1/sites', { method: 'POST', body }),
  updateSite: (siteId: string, body: UpdateSiteRequest) =>
    apiClient.request<{ site: SiteDto }>(`/api/v1/sites/${siteId}`, { method: 'PATCH', body }),
  getSiteResolvedChecklist: (
    siteId: string,
    opts?: string | { templateId?: string; visitNumber?: number; scheduledDate?: string; addonIds?: string },
  ) => {
    const query =
      typeof opts === 'string'
        ? { templateId: opts }
        : opts
          ? {
              templateId: opts.templateId,
              visitNumber: opts.visitNumber !== undefined ? String(opts.visitNumber) : undefined,
              scheduledDate: opts.scheduledDate,
              addonIds: opts.addonIds,
            }
          : undefined;
    return apiClient.request<SiteResolvedChecklistResponseDto>(
      `/api/v1/sites/${siteId}/resolved-checklist`,
      { query },
    );
  },
  listJobTypes: (lang?: SupportedLocale) =>
    apiClient.request<{ jobTypes: JobTypeDto[] }>('/api/v1/job-types', {
      query: lang ? { lang } : undefined,
    }),
  createJobType: (body: CreateJobTypeRequest) =>
    apiClient.request<{ jobType: JobTypeDto }>('/api/v1/job-types', { method: 'POST', body }),
  listUsers: (role?: string) =>
    apiClient.request<{ users: UserDto[] }>('/api/v1/users', { query: { role } }),
  updateUserRoles: (userId: string, body: UpdateUserRolesRequest) =>
    apiClient.request<{ user: UserDto }>(`/api/v1/users/${userId}/roles`, {
      method: 'PATCH',
      body,
    }),
  deactivateUser: (userId: string) =>
    apiClient.request<{ user: { id: string; username: string; isActive: boolean } }>(
      `/api/v1/users/${userId}/deactivate`,
      { method: 'POST' },
    ),

  listTemplates: (lang?: SupportedLocale) =>
    apiClient.request<{ templates: ChecklistTemplateDto[] }>('/api/v1/templates', {
      query: lang ? { lang } : undefined,
    }),
  getTemplate: (templateId: string) =>
    apiClient.request<TemplateDetailResponse>(`/api/v1/templates/${templateId}`),
  createTemplate: (body: CreateTemplateRequest) =>
    apiClient.request<TemplateDetailResponse>('/api/v1/templates', { method: 'POST', body }),
  updateTemplate: (templateId: string, body: UpdateTemplateRequest) =>
    apiClient.request<TemplateDetailResponse>(`/api/v1/templates/${templateId}`, {
      method: 'PATCH',
      body,
    }),
  deleteTemplate: (templateId: string) =>
    apiClient.request<{ deleted: boolean; templateId: string }>(
      `/api/v1/templates/${templateId}`,
      { method: 'DELETE' },
    ),
  setTemplateJobTypes: (templateId: string, body: SetTemplateJobTypesRequest) =>
    apiClient.request<{ template: ChecklistTemplateDto; jobTypes: TemplateJobTypeLinkDto[] }>(
      `/api/v1/templates/${templateId}/job-types`,
      { method: 'PUT', body },
    ),
  parseTemplateDocument: (
    file: File,
    opts?: { templateName?: string; defaultSourceLanguage?: SupportedLocale },
  ) =>
    apiClient.uploadDocument<ParseTemplateDocumentResponse>('/api/v1/templates/parse-document', file, {
      templateName: opts?.templateName,
      defaultSourceLanguage: opts?.defaultSourceLanguage,
    }),
  importTemplate: (body: TemplateImportRequest) =>
    apiClient.request<ImportTemplateResponse>('/api/v1/templates/import', { method: 'POST', body }),
  addTemplateItem: (templateId: string, body: TemplateItemInput) =>
    apiClient.request<{ item: TemplateItemDto }>(`/api/v1/templates/${templateId}/items`, {
      method: 'POST',
      body,
    }),
  updateTemplateItem: (templateId: string, itemId: string, body: Partial<TemplateItemInput>) =>
    apiClient.request<{ item: TemplateItemDto }>(`/api/v1/templates/${templateId}/items/${itemId}`, {
      method: 'PATCH',
      body,
    }),
  listSiteOverrides: (siteId: string, templateId: string) =>
    apiClient.request<{ overrides: SiteItemOverrideDto[] }>('/api/v1/site-overrides', {
      query: { siteId, templateId },
    }),
  createSiteOverride: (body: CreateSiteOverrideRequest) =>
    apiClient.request<{ override: SiteItemOverrideDto }>('/api/v1/site-overrides', {
      method: 'POST',
      body,
    }),
  updateSiteOverride: (overrideId: string, body: UpdateSiteOverrideRequest) =>
    apiClient.request<{ override: SiteItemOverrideDto }>(`/api/v1/site-overrides/${overrideId}`, {
      method: 'PATCH',
      body,
    }),
  deleteSiteOverride: (overrideId: string) =>
    apiClient.request<{ override: SiteItemOverrideDto }>(`/api/v1/site-overrides/${overrideId}`, {
      method: 'DELETE',
    }),

  myJobsToday: (date?: string) =>
    apiClient.request<MyJobsTodayResponse>('/api/v1/my-jobs/today', {
      query: { date },
      includeLangQuery: true,
    }),
  listJobs: (arg?: string | { date?: string; scope?: 'date' | 'active' }) =>
    apiClient.request<JobListResponse>('/api/v1/jobs', {
      query: typeof arg === 'string' ? { date: arg } : arg,
    }),
  listSiteDispatchHints: () =>
    apiClient.request<{ hints: SiteDispatchHintDto[] }>('/api/v1/sites/dispatch-hints'),
  getJob: (jobId: string) =>
    apiClient.request<JobDetailResponse>(`/api/v1/jobs/${jobId}`, { includeLangQuery: true }),
  createJob: (body: CreateJobRequest) =>
    apiClient.request<{ job: JobDto }>('/api/v1/jobs', { method: 'POST', body }),
  deleteJob: (jobId: string) =>
    apiClient.request<{ deleted: boolean; jobId: string }>(`/api/v1/jobs/${jobId}`, {
      method: 'DELETE',
    }),
  toggleItem: (jobId: string, itemId: string, isCompleted: boolean) =>
    apiClient.request<ToggleItemResponse>(`/api/v1/jobs/${jobId}/items/${itemId}`, {
      method: 'PATCH',
      body: { isCompleted },
    }),
  addNote: (jobId: string, body: CreateJobNoteRequest) =>
    apiClient.request<{ note: JobNoteDto }>(`/api/v1/jobs/${jobId}/notes`, {
      method: 'POST',
      body,
      includeLangQuery: true,
    }),
  recordTime: (jobId: string, action: 'start' | 'stop') =>
    apiClient.request<{ timeEntry: TimeEntryDto }>(`/api/v1/jobs/${jobId}/time`, {
      method: 'POST',
      body: { action, metadata: { source: 'manual_web' } },
    }),
  signOffJob: (jobId: string, comment?: string) =>
    apiClient.request<{ job: JobDto }>(`/api/v1/jobs/${jobId}/signoff`, {
      method: 'POST',
      body: comment ? { comment } : {},
    }),
  uploadPhoto: (jobId: string, file: Blob, jobChecklistItemId?: string) =>
    apiClient.uploadPhoto<{ photo: JobPhotoDto }>(jobId, file, jobChecklistItemId),

  adminOverview: () => apiClient.request<AdminOverviewResponse>('/api/v1/admin/overview'),
  runRetention: (dryRun: boolean) =>
    apiClient.request<{ summary: RetentionRunSummary }>('/api/v1/retention/run', {
      method: 'POST',
      body: { dryRun },
    }),
  listNotifications: () =>
    apiClient.request<{ notifications: NotificationDto[] }>('/api/v1/notifications'),
  markNotificationRead: (notificationId: string) =>
    apiClient.request<{ notification: NotificationDto }>(
      `/api/v1/notifications/${notificationId}/read`,
      { method: 'POST' },
    ),
  triggerHemsSync: (dryRun: boolean) =>
    apiClient.request<{ result: unknown }>('/api/v1/sync/hems', {
      method: 'POST',
      body: { dryRun },
    }),
  listSyncRuns: () => apiClient.request<{ runs: SyncRunDto[] }>('/api/v1/sync/runs'),
};
