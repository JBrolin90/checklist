import type {
  ChecklistTemplateDto,
  CreateSiteOverrideRequest,
  CustomerDto,
  EmployeeRecordDto,
  JobTypeDto,
  SiteDispatchHintDto,
  SiteDto,
  SiteItemOverrideDto,
  SiteResolvedChecklistResponseDto,
  SiteRoomDto,
  SiteScheduleDto,
  UpdateCustomerRequest,
  UpdateSiteOverrideRequest,
  UpdateSiteRequest,
} from '@checklist/shared';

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
    listSites(): Promise<{ sites: SiteDto[] }> {
      return request('/api/v1/sites');
    },
    listEmployeeRecords(): Promise<{ employees: EmployeeRecordDto[] }> {
      return request('/api/v1/employee-records');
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
