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
  TemplateBlockDto,
  UpdateSiteRoomRequest,
  UpsertSiteAddonConfigRequest,
} from '@checklist/shared';
import { apiClient } from './client.js';

export const catalogApi = {
  listRoomBlocks: () =>
    apiClient.request<{ roomBlocks: RoomBlockDto[] }>('/api/v1/room-blocks'),
  createRoomBlock: (body: CreateRoomBlockRequest) =>
    apiClient.request<{ roomBlock: RoomBlockDto }>('/api/v1/room-blocks', {
      method: 'POST',
      body,
    }),
  addRoomBlockItem: (blockId: string, body: RoomBlockItemInput) =>
    apiClient.request<{ item: RoomBlockItemDto }>(`/api/v1/room-blocks/${blockId}/items`, {
      method: 'POST',
      body,
    }),

  listAddons: () => apiClient.request<{ addons: ChecklistAddonDto[] }>('/api/v1/addons'),
  createAddon: (body: CreateAddonRequest) =>
    apiClient.request<{ addon: ChecklistAddonDto }>('/api/v1/addons', {
      method: 'POST',
      body,
    }),

  setTemplateBlocks: (templateId: string, body: SetTemplateBlocksRequest) =>
    apiClient.request<{ blocks: TemplateBlockDto[] }>(`/api/v1/templates/${templateId}/blocks`, {
      method: 'PUT',
      body,
    }),

  listSiteRooms: (siteId: string) =>
    apiClient.request<{ rooms: SiteRoomDto[] }>(`/api/v1/sites/${siteId}/rooms`),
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
};
