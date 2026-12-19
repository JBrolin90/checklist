-- Migration 0014: Per-room checklist item overrides on a premise (add / exclude / modify).
-- Allows customizing which catalog items belong to a specific site room instance without
-- mutating the shared room block library definition.
-- Strictly additive, idempotent, and backwards compatible.

CREATE TABLE IF NOT EXISTS site_room_item_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  site_room_id UUID NOT NULL REFERENCES site_rooms(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('exclude', 'add', 'modify')),
  override_estimated_minutes INTEGER CHECK (
    override_estimated_minutes IS NULL OR
    (override_estimated_minutes >= 0 AND override_estimated_minutes <= 1440)
  ),
  override_frequency_type TEXT,
  override_cadence_interval INTEGER CHECK (
    override_cadence_interval IS NULL OR
    (override_cadence_interval >= 1 AND override_cadence_interval <= 365)
  ),
  override_instructions TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_site_room_item_overrides_pair UNIQUE (tenant_id, site_room_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_site_room_item_overrides_room
  ON site_room_item_overrides(tenant_id, site_room_id);
