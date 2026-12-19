import type {
  ApplySanitizeCatalogRequest,
  ApplySanitizeCatalogResponse,
  ApplySanitizeEntitiesRequest,
  ApplySanitizeEntitiesResponse,
  CatalogItemDto,
  CreateCatalogItemRequest,
  CreateEmployeeRecordRequest,
  CreateSiteScheduleRequest,
  EmployeeCustomerSummaryDto,
  EmployeeRecordDto,
  InheritedRoomBlockItemLinkDto,
  JobTypeDto,
  RoomBlockItemLinkDto,
  SanitizeCatalogPreviewResponse,
  SanitizeEntitiesPreviewResponse,
  SanitizeLibraryScope,
  SanitizeSingleItemRequest,
  SanitizeSingleItemResponse,
  SetRoomBlockItemLinksRequest,
  SiteScheduleDto,
  SupportedLocale,
  TranslatePendingItemsRequest,
  TranslatePendingItemsResponse,
  UpdateCatalogItemRequest,
  UpdateEmployeeRecordRequest,
  UpdateJobTypeRequest,
  UpdateSiteScheduleRequest,
  UpdateUserLinksRequest,
  UserDto,
} from '@checklist/shared';
import { apiClient } from './client.js';

export const libraryApi = {
  listEmployeeRecords: () =>
    apiClient.request<{ employees: EmployeeRecordDto[] }>('/api/v1/employee-records'),
  listEmployeeCustomers: (employeeId: string) =>
    apiClient.request<{ customers: EmployeeCustomerSummaryDto[] }>(
      `/api/v1/employee-records/${employeeId}/customers`,
    ),
  createEmployeeRecord: (body: CreateEmployeeRecordRequest) =>
    apiClient.request<{ employee: EmployeeRecordDto }>('/api/v1/employee-records', {
      method: 'POST',
      body,
    }),
  updateEmployeeRecord: (employeeId: string, body: UpdateEmployeeRecordRequest) =>
    apiClient.request<{ employee: EmployeeRecordDto }>(`/api/v1/employee-records/${employeeId}`, {
      method: 'PATCH',
      body,
    }),

  updateUserLinks: (userId: string, body: UpdateUserLinksRequest) =>
    apiClient.request<{ user: UserDto }>(`/api/v1/users/${userId}/links`, {
      method: 'PATCH',
      body,
    }),

  listCatalogItems: (lang?: SupportedLocale, hydrate?: 'cache' | 'full') =>
    apiClient.request<{
      items: CatalogItemDto[];
      missingTranslationItemIds?: string[];
    }>('/api/v1/catalog-items', {
      query: {
        ...(lang ? { lang } : {}),
        ...(hydrate ? { hydrate } : {}),
      },
    }),
  translatePendingItems: (body: TranslatePendingItemsRequest) =>
    apiClient.request<TranslatePendingItemsResponse>('/api/v1/catalog-items/translate-pending', {
      method: 'POST',
      body,
    }),
  createCatalogItem: (body: CreateCatalogItemRequest) =>
    apiClient.request<{ item: CatalogItemDto }>('/api/v1/catalog-items', {
      method: 'POST',
      body,
    }),
  updateCatalogItem: (itemId: string, body: UpdateCatalogItemRequest) =>
    apiClient.request<{ item: CatalogItemDto }>(`/api/v1/catalog-items/${itemId}`, {
      method: 'PATCH',
      body,
    }),
  deleteCatalogItem: (itemId: string) =>
    apiClient.request<{ deleted: boolean; itemId: string; unlinkedRoomBlocksCount: number }>(
      `/api/v1/catalog-items/${itemId}`,
      { method: 'DELETE' },
    ),
  previewSanitizeItems: () =>
    apiClient.request<SanitizeCatalogPreviewResponse>('/api/v1/catalog-items/sanitize/preview', {
      method: 'POST',
    }),
  applySanitizeItems: (body: ApplySanitizeCatalogRequest) =>
    apiClient.request<ApplySanitizeCatalogResponse>('/api/v1/catalog-items/sanitize/apply', {
      method: 'POST',
      body,
    }),
  checkSingleSanitizeItem: (body: SanitizeSingleItemRequest) =>
    apiClient.request<SanitizeSingleItemResponse>('/api/v1/catalog-items/sanitize/check-single', {
      method: 'POST',
      body,
    }),
  previewSanitizeEntities: (scope: SanitizeLibraryScope) =>
    apiClient.request<SanitizeEntitiesPreviewResponse>(
      `/api/v1/library/sanitize/${scope}/preview`,
      { method: 'POST' },
    ),
  applySanitizeEntities: (scope: SanitizeLibraryScope, body: ApplySanitizeEntitiesRequest) =>
    apiClient.request<ApplySanitizeEntitiesResponse>(
      `/api/v1/library/sanitize/${scope}/apply`,
      { method: 'POST', body },
    ),

  listRoomBlockItemLinks: (blockId: string) =>
    apiClient.request<{
      links: RoomBlockItemLinkDto[];
      inheritedLinks?: InheritedRoomBlockItemLinkDto[];
    }>(`/api/v1/room-blocks/${blockId}/item-links`),
  setRoomBlockItemLinks: (blockId: string, body: SetRoomBlockItemLinksRequest) =>
    apiClient.request<{ links: RoomBlockItemLinkDto[] }>(
      `/api/v1/room-blocks/${blockId}/item-links`,
      { method: 'PUT', body },
    ),

  updateJobType: (jobTypeId: string, body: UpdateJobTypeRequest) =>
    apiClient.request<{ jobType: JobTypeDto }>(`/api/v1/job-types/${jobTypeId}`, {
      method: 'PATCH',
      body,
    }),
  deleteJobType: (jobTypeId: string) =>
    apiClient.request<{ deleted: boolean; jobTypeId: string }>(`/api/v1/job-types/${jobTypeId}`, {
      method: 'DELETE',
    }),

  listSiteSchedules: () =>
    apiClient.request<{ schedules: SiteScheduleDto[] }>('/api/v1/site-schedules'),
  listSiteSchedulesForSite: (siteId: string) =>
    apiClient.request<{ schedules: SiteScheduleDto[] }>(`/api/v1/sites/${siteId}/schedules`),
  createSiteSchedule: (siteId: string, body: CreateSiteScheduleRequest) =>
    apiClient.request<{ schedule: SiteScheduleDto }>(`/api/v1/sites/${siteId}/schedules`, {
      method: 'POST',
      body,
    }),
  updateSiteSchedule: (scheduleId: string, body: UpdateSiteScheduleRequest) =>
    apiClient.request<{ schedule: SiteScheduleDto }>(`/api/v1/site-schedules/${scheduleId}`, {
      method: 'PATCH',
      body,
    }),
  deleteSiteSchedule: (scheduleId: string) =>
    apiClient.request<{ deleted: boolean; scheduleId: string }>(
      `/api/v1/site-schedules/${scheduleId}`,
      { method: 'DELETE' },
    ),
};
