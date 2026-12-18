-- Migration 0006: Floors, occupancy/pet duration defaults, customer classification, and room-scoped add-ons.
-- Strictly additive and idempotent.

ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS baseline_occupants INTEGER NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS extra_minutes_per_occupant INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS extra_minutes_per_pet INTEGER NOT NULL DEFAULT 10;

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS customer_type TEXT;

ALTER TABLE customers
  DROP CONSTRAINT IF EXISTS customers_customer_type_check;

ALTER TABLE customers
  ADD CONSTRAINT customers_customer_type_check
  CHECK (customer_type IS NULL OR customer_type IN ('private', 'company'));

ALTER TABLE sites
  ADD COLUMN IF NOT EXISTS occupant_count INTEGER,
  ADD COLUMN IF NOT EXISTS pet_count INTEGER NOT NULL DEFAULT 0;

ALTER TABLE site_rooms
  ADD COLUMN IF NOT EXISTS floor INTEGER NOT NULL DEFAULT 0;

ALTER TABLE job_checklist_items
  ADD COLUMN IF NOT EXISTS floor INTEGER;

CREATE TABLE IF NOT EXISTS addon_room_blocks (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  addon_id UUID NOT NULL REFERENCES checklist_addons(id) ON DELETE CASCADE,
  room_block_id UUID NOT NULL REFERENCES room_blocks(id) ON DELETE CASCADE,
  PRIMARY KEY (addon_id, room_block_id)
);

CREATE INDEX IF NOT EXISTS idx_addon_room_blocks_tenant_addon
  ON addon_room_blocks (tenant_id, addon_id);
