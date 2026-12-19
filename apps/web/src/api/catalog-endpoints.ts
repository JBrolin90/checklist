import type {
  ChecklistAddonDto,
  CreateAddonRequest,
  CreateRoomBlockRequest,
  CreateSiteRoomRequest,
  RoomBlockDto,
  RoomBlockItemDto,
  RoomBlockItemInput,
  SetTemplateBlocksRequest,
  SiteAddonConfigDto,
  SiteRoomDto,
  SiteRoomItemDto,
  SupportedLocale,
  TemplateBlockDto,
  TenantDurationSettingsDto,
  UpdateAddonRequest,
  UpdateRoomBlockRequest,
  UpdateSiteRoomRequest,
  UpsertSiteAddonConfigRequest,
  UpsertSiteRoomItemOverrideRequest,
} from '@checklist/shared';
import { apiClient } from './client.js';

export const catalogApi = {
  listRoomBlocks: (lang?: SupportedLocale) =>
    apiClient.request<{ roomBlocks: RoomBlockDto[] }>('/api/v1/room-blocks', {
      query: lang ? { lang } : undefined,
    }),
  createRoomBlock: (body: CreateRoomBlockRequest) =>
    apiClient.request<{ roomBlock: RoomBlockDto }>('/api/v1/room-blocks', {
      method: 'POST',
      body,
    }),
  updateRoomBlock: (blockId: string, body: UpdateRoomBlockRequest) =>
    apiClient.request<{ roomBlock: RoomBlockDto }>(`/api/v1/room-blocks/${blockId}`, {
      method: 'PATCH',
      body,
    }),
  deleteRoomBlock: (blockId: string) =>
    apiClient.request<{ deleted: boolean; blockId: string; unlinkedItemsCount: number }>(
      `/api/v1/room-blocks/${blockId}`,
      { method: 'DELETE' },
    ),
  addRoomBlockItem: (blockId: string, body: RoomBlockItemInput) =>
    apiClient.request<{ item: RoomBlockItemDto }>(`/api/v1/room-blocks/${blockId}/items`, {
      method: 'POST',
      body,
    }),
  updateRoomBlockItem: (blockId: string, itemId: string, body: Partial<RoomBlockItemInput>) =>
    apiClient.request<{ item: RoomBlockItemDto }>(
      `/api/v1/room-blocks/${blockId}/items/${itemId}`,
      { method: 'PATCH', body },
    ),

  listAddons: (lang?: SupportedLocale) =>
    apiClient.request<{ addons: ChecklistAddonDto[] }>('/api/v1/addons', {
      query: lang ? { lang } : undefined,
    }),
  createAddon: (body: CreateAddonRequest) =>
    apiClient.request<{ addon: ChecklistAddonDto }>('/api/v1/addons', {
      method: 'POST',
      body,
    }),
  updateAddon: (addonId: string, body: UpdateAddonRequest) =>
    apiClient.request<{ addon: ChecklistAddonDto }>(`/api/v1/addons/${addonId}`, {
      method: 'PATCH',
      body,
    }),

  setTemplateBlocks: (templateId: string, body: SetTemplateBlocksRequest) =>
    apiClient.request<{ blocks: TemplateBlockDto[] }>(`/api/v1/templates/${templateId}/blocks`, {
      method: 'PUT',
      body,
    }),

  listSiteRooms: (siteId: string, lang?: SupportedLocale) =>
    apiClient.request<{ rooms: SiteRoomDto[] }>(`/api/v1/sites/${siteId}/rooms`, {
      query: lang ? { lang } : undefined,
    }),
  createSiteRoom: (siteId: string, body: CreateSiteRoomRequest) =>
    apiClient.request<{ room: SiteRoomDto }>(`/api/v1/sites/${siteId}/rooms`, {
      method: 'POST',
      body,
    }),
  updateSiteRoom: (siteId: string, roomId: string, body: UpdateSiteRoomRequest) =>
    apiClient.request<{ room: SiteRoomDto }>(`/api/v1/sites/${siteId}/rooms/${roomId}`, {
      method: 'PATCH',
      body,
    }),
  deleteSiteRoom: (siteId: string, roomId: string) =>
    apiClient.request<{ room: SiteRoomDto }>(`/api/v1/sites/${siteId}/rooms/${roomId}`, {
      method: 'DELETE',
    }),
  listSiteRoomItems: (siteId: string, roomId: string, lang?: SupportedLocale) =>
    apiClient.request<{ items: SiteRoomItemDto[] }>(
      `/api/v1/sites/${siteId}/rooms/${roomId}/items`,
      { query: lang ? { lang } : undefined },
    ),
  upsertSiteRoomItemOverride: (
    siteId: string,
    roomId: string,
    itemId: string,
    body: UpsertSiteRoomItemOverrideRequest,
  ) =>
    apiClient.request<{ override: Record<string, unknown> }>(
      `/api/v1/sites/${siteId}/rooms/${roomId}/items/${itemId}`,
      { method: 'PUT', body },
    ),
  deleteSiteRoomItemOverride: (siteId: string, roomId: string, itemId: string) =>
    apiClient.request<{ override: Record<string, unknown> }>(
      `/api/v1/sites/${siteId}/rooms/${roomId}/items/${itemId}`,
      { method: 'DELETE' },
    ),
  populateSiteRoomsFromTemplate: (
    siteId: string,
    body: { templateId: string; replace?: boolean },
  ) =>
    apiClient.request<{ skipped: boolean; createdCount: number; rooms: SiteRoomDto[] }>(
      `/api/v1/sites/${siteId}/rooms/populate-from-template`,
      { method: 'POST', body },
    ),

  listSiteAddonConfigs: (siteId: string) =>
    apiClient.request<{ configs: SiteAddonConfigDto[] }>(`/api/v1/sites/${siteId}/addons`),
  upsertSiteAddonConfig: (siteId: string, addonId: string, body: UpsertSiteAddonConfigRequest) =>
    apiClient.request<{ config: SiteAddonConfigDto }>(`/api/v1/sites/${siteId}/addons/${addonId}`, {
      method: 'PUT',
      body,
    }),
  deleteSiteAddonConfig: (siteId: string, addonId: string) =>
    apiClient.request<{ config: SiteAddonConfigDto }>(`/api/v1/sites/${siteId}/addons/${addonId}`, {
      method: 'DELETE',
    }),

  seedCatalog: (dryRun = false) =>
    apiClient.request<{ summary: Record<string, unknown> }>('/api/v1/admin/seed-catalog', {
      method: 'POST',
      body: { dryRun },
    }),

  getDurationSettings: () =>
    apiClient.request<{ settings: TenantDurationSettingsDto }>('/api/v1/admin/settings/duration'),
  updateDurationSettings: (body: TenantDurationSettingsDto) =>
    apiClient.request<{ settings: TenantDurationSettingsDto }>('/api/v1/admin/settings/duration', {
      method: 'PUT',
      body,
    }),
};
