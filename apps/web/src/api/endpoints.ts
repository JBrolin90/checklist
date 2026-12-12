import type {
  ActivateAccountRequest,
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
  SupportedLocale,
  TemplateItemInput,
  UpdateCustomerRequest,
  UpdateUserRolesRequest,
} from '@checklist/shared';
import { apiClient } from './client.js';
import type {
  AdminOverviewResponse,
  AuthUserSummary,
  ChecklistTemplateDto,
  CustomerDto,
  HealthResponse,
  JobDetailResponse,
  JobDto,
  JobListResponse,
  JobNoteDto,
  JobPhotoDto,
  JobTypeDto,
  MyJobsTodayResponse,
  NotificationDto,
  RetentionRunSummary,
  SiteDto,
  SiteItemOverrideDto,
  SyncRunDto,
  TemplateDetailResponse,
  TemplateItemDto,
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
  me: () => apiClient.request<{ user: AuthUserSummary }>('/api/v1/auth/me'),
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
  listJobTypes: () => apiClient.request<{ jobTypes: JobTypeDto[] }>('/api/v1/job-types'),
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

  listTemplates: () => apiClient.request<{ templates: ChecklistTemplateDto[] }>('/api/v1/templates'),
  getTemplate: (templateId: string) =>
    apiClient.request<TemplateDetailResponse>(`/api/v1/templates/${templateId}`),
  createTemplate: (body: CreateTemplateRequest) =>
    apiClient.request<TemplateDetailResponse>('/api/v1/templates', { method: 'POST', body }),
  addTemplateItem: (templateId: string, body: TemplateItemInput) =>
    apiClient.request<{ item: TemplateItemDto }>(`/api/v1/templates/${templateId}/items`, {
      method: 'POST',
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
  deleteSiteOverride: (overrideId: string) =>
    apiClient.request<{ override: SiteItemOverrideDto }>(`/api/v1/site-overrides/${overrideId}`, {
      method: 'DELETE',
    }),

  myJobsToday: (date?: string) =>
    apiClient.request<MyJobsTodayResponse>('/api/v1/my-jobs/today', {
      query: { date },
      includeLangQuery: true,
    }),
  listJobs: (date?: string) =>
    apiClient.request<JobListResponse>('/api/v1/jobs', { query: { date } }),
  getJob: (jobId: string) =>
    apiClient.request<JobDetailResponse>(`/api/v1/jobs/${jobId}`, { includeLangQuery: true }),
  createJob: (body: CreateJobRequest) =>
    apiClient.request<{ job: JobDto }>('/api/v1/jobs', { method: 'POST', body }),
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
