import type { UpdateHemsConnectionSettings } from '@checklist/shared';
import { apiClient } from './client.js';
import type { HemsConnectionSettingsDto } from './types.js';

export const adminApi = {
  getHemsSettings: () =>
    apiClient.request<{ settings: HemsConnectionSettingsDto }>('/api/v1/admin/settings/hems'),
  updateHemsSettings: (body: UpdateHemsConnectionSettings) =>
    apiClient.request<{ settings: HemsConnectionSettingsDto }>('/api/v1/admin/settings/hems', {
      method: 'PUT',
      body,
    }),
  testHemsConnection: (body?: Partial<UpdateHemsConnectionSettings>) =>
    apiClient.request<{ ok: boolean; database?: string; error?: string }>(
      '/api/v1/admin/settings/hems/test',
      { method: 'POST', body: body ?? {} },
    ),
};
