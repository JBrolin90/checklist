import type {
  CatalogItemDto,
  ChecklistTemplateDto,
  CreateSiteOverrideRequest,
  CustomerDto,
  EmployeeCustomerSummaryDto,
  EmployeeRecordDto,
  JobTypeDto,
  RoomBlockDto,
  SiteDispatchHintDto,
  SiteDto,
  SiteItemOverrideDto,
  SiteResolvedChecklistResponseDto,
  SiteRoomDto,
  SiteScheduleDto,
  UpdateCustomerRequest,
  UpdateEmployeeRecordRequest,
  UpdateSiteOverrideRequest,
  UpdateSiteRequest,
} from '@checklist/shared';
import type { ApiNotification } from './types';

export type MobileRequestFn = <T>(
  path: string,
  init?: { method?: string; body?: unknown; auth?: boolean; includeLang?: boolean },
) => Promise<T>;

export function createOpsApi(request: MobileRequestFn) {
  return {
    listJobTypes(): Promise<{ jobTypes: JobTypeDto[] }> {
      return request('/api/v1/job-types', { includeLang: true });
    },
    listTemplates(): Promise<{ templates: ChecklistTemplateDto[] }> {
      return request('/api/v1/templates', { includeLang: true });
    },
    listRoomBlocks(): Promise<{ roomBlocks: RoomBlockDto[] }> {
      return request('/api/v1/room-blocks', { includeLang: true });
    },
    listCatalogItems(
      hydrate: 'cache' | 'full' = 'cache',
    ): Promise<{ items: CatalogItemDto[]; missingTranslationItemIds?: string[] }> {
      return request(`/api/v1/catalog-items?hydrate=${hydrate}`, { includeLang: true });
    },
    listSites(): Promise<{ sites: SiteDto[] }> {
      return request('/api/v1/sites');
    },
    listEmployeeRecords(): Promise<{ employees: EmployeeRecordDto[] }> {
      return request('/api/v1/employee-records');
    },
    listEmployeeCustomers(
      employeeId: string,
    ): Promise<{ customers: EmployeeCustomerSummaryDto[] }> {
      return request(`/api/v1/employee-records/${encodeURIComponent(employeeId)}/customers`);
    },
    updateEmployeeRecord(
      employeeId: string,
      body: UpdateEmployeeRecordRequest,
    ): Promise<{ employee: EmployeeRecordDto }> {
      return request(`/api/v1/employee-records/${encodeURIComponent(employeeId)}`, {
        method: 'PATCH',
        body,
      });
    },
    listSiteSchedules(): Promise<{ schedules: SiteScheduleDto[] }> {
      return request('/api/v1/site-schedules');
    },
    listSiteDispatchHints(): Promise<{ hints: SiteDispatchHintDto[] }> {
      return request('/api/v1/sites/dispatch-hints');
    },
    getSiteRooms(siteId: string): Promise<{ rooms: SiteRoomDto[] }> {
      return request(`/api/v1/sites/${encodeURIComponent(siteId)}/rooms`);
    },
    markNotificationRead(notificationId: string): Promise<{ notification: ApiNotification }> {
      return request(`/api/v1/notifications/${encodeURIComponent(notificationId)}/read`, {
        method: 'POST',
      });
    },
    updateCustomer(
      customerId: string,
      payload: UpdateCustomerRequest,
    ): Promise<{ customer: CustomerDto }> {
      return request(`/api/v1/customers/${encodeURIComponent(customerId)}`, {
        method: 'PATCH',
        body: payload,
      });
    },
    updateSite(siteId: string, payload: UpdateSiteRequest): Promise<{ site: SiteDto }> {
      return request(`/api/v1/sites/${encodeURIComponent(siteId)}`, {
        method: 'PATCH',
        body: payload,
      });
    },
    getSiteResolvedChecklist(
      siteId: string,
      templateId?: string,
    ): Promise<SiteResolvedChecklistResponseDto> {
      const q = templateId ? `?templateId=${encodeURIComponent(templateId)}` : '';
      return request(`/api/v1/sites/${encodeURIComponent(siteId)}/resolved-checklist${q}`);
    },
    createSiteOverride(
      payload: CreateSiteOverrideRequest,
    ): Promise<{ override: SiteItemOverrideDto }> {
      return request('/api/v1/site-overrides', { method: 'POST', body: payload });
    },
    updateSiteOverride(
      overrideId: string,
      payload: UpdateSiteOverrideRequest,
    ): Promise<{ override: SiteItemOverrideDto }> {
      return request(`/api/v1/site-overrides/${encodeURIComponent(overrideId)}`, {
        method: 'PATCH',
        body: payload,
      });
    },
    deleteSiteOverride(overrideId: string): Promise<{ override: SiteItemOverrideDto }> {
      return request(`/api/v1/site-overrides/${encodeURIComponent(overrideId)}`, {
        method: 'DELETE',
      });
    },
  };
}
