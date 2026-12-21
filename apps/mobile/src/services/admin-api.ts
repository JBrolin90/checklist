import type { TenantDurationSettingsDto, UpdateHemsConnectionSettings } from '@checklist/shared';
import type { MobileRequestFn } from './ops-api';
import type {
  AdminOverviewResponse,
  HealthResponse,
  HemsConnectionSettingsDto,
  RetentionRunSummary,
  SyncRunDto,
} from './types';

export function createAdminApi(request: MobileRequestFn) {
  return {
    health(): Promise<HealthResponse> {
      return request('/health', { auth: false });
    },
    ready(): Promise<HealthResponse> {
      return request('/ready', { auth: false });
    },
    overview(): Promise<AdminOverviewResponse> {
      return request('/api/v1/admin/overview');
    },
    listSyncRuns(): Promise<{ runs: SyncRunDto[] }> {
      return request('/api/v1/sync/runs');
    },
    triggerHemsSync(dryRun: boolean): Promise<{ result: unknown }> {
      return request('/api/v1/sync/hems', { method: 'POST', body: { dryRun } });
    },
    getHemsSettings(): Promise<{ settings: HemsConnectionSettingsDto }> {
      return request('/api/v1/admin/settings/hems');
    },
    updateHemsSettings(
      body: UpdateHemsConnectionSettings,
    ): Promise<{ settings: HemsConnectionSettingsDto }> {
      return request('/api/v1/admin/settings/hems', { method: 'PUT', body });
    },
    testHemsConnection(
      body?: Partial<UpdateHemsConnectionSettings>,
    ): Promise<{ ok: boolean; database?: string; error?: string }> {
      return request('/api/v1/admin/settings/hems/test', {
        method: 'POST',
        body: body ?? {},
      });
    },
    getDurationSettings(): Promise<{ settings: TenantDurationSettingsDto }> {
      return request('/api/v1/admin/settings/duration');
    },
    updateDurationSettings(
      body: TenantDurationSettingsDto,
    ): Promise<{ settings: TenantDurationSettingsDto }> {
      return request('/api/v1/admin/settings/duration', { method: 'PUT', body });
    },
    runRetention(dryRun: boolean): Promise<{ summary: RetentionRunSummary }> {
      return request('/api/v1/retention/run', { method: 'POST', body: { dryRun } });
    },
  };
}
