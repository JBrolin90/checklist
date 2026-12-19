import type {
  ApplySanitizeCatalogRequest,
  ApplySanitizeCatalogResponse,
  CatalogItemDto,
  CreateCatalogItemRequest,
  CreateEmployeeRecordRequest,
  EmployeeRecordDto,
  JobTypeDto,
  RoomBlockItemLinkDto,
  SanitizeCatalogPreviewResponse,
  SetRoomBlockItemLinksRequest,
  SupportedLocale,
  UpdateCatalogItemRequest,
  UpdateEmployeeRecordRequest,
  UpdateJobTypeRequest,
  UpdateUserLinksRequest,
  UserDto,
} from '@checklist/shared';
import { apiClient } from './client.js';

export const libraryApi = {
  listEmployeeRecords: () =>
    apiClient.request<{ employees: EmployeeRecordDto[] }>('/api/v1/employee-records'),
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

  listCatalogItems: (lang?: SupportedLocale) =>
    apiClient.request<{ items: CatalogItemDto[] }>('/api/v1/catalog-items', {
      query: lang ? { lang } : undefined,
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
  previewSanitizeItems: () =>
    apiClient.request<SanitizeCatalogPreviewResponse>('/api/v1/catalog-items/sanitize/preview', {
      method: 'POST',
    }),
  applySanitizeItems: (body: ApplySanitizeCatalogRequest) =>
    apiClient.request<ApplySanitizeCatalogResponse>('/api/v1/catalog-items/sanitize/apply', {
      method: 'POST',
      body,
    }),

  listRoomBlockItemLinks: (blockId: string) =>
    apiClient.request<{ links: RoomBlockItemLinkDto[] }>(
      `/api/v1/room-blocks/${blockId}/item-links`,
    ),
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
};
