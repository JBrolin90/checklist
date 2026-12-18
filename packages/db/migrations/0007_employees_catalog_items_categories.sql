-- Migration 0007: Decoupled employees table, dual user linking (customer + employee),
-- unified catalog_items library, room_block_item_links (reference + sparse overrides),
-- and category tags on job_types & checklist_templates.
-- Strictly additive, idempotent, and backwards compatible.

CREATE TABLE IF NOT EXISTS employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  given_name TEXT,
  family_name TEXT,
  email TEXT,
  phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_session_at TIMESTAMPTZ,
  external_source TEXT,
  external_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_employees_tenant_external
  ON employees (tenant_id, external_source, external_id);
CREATE INDEX IF NOT EXISTS idx_employees_tenant_active
  ON employees (tenant_id, is_active);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS employee_id UUID REFERENCES employees(id) ON DELETE SET NULL;

ALTER TABLE job_types
  ADD COLUMN IF NOT EXISTS category TEXT;
ALTER TABLE job_types DROP CONSTRAINT IF EXISTS job_types_category_check;
ALTER TABLE job_types
  ADD CONSTRAINT job_types_category_check
  CHECK (category IS NULL OR category IN ('residential', 'commercial', 'property'));

ALTER TABLE checklist_templates
  ADD COLUMN IF NOT EXISTS category TEXT;
ALTER TABLE checklist_templates DROP CONSTRAINT IF EXISTS checklist_templates_category_check;
ALTER TABLE checklist_templates
  ADD CONSTRAINT checklist_templates_category_check
  CHECK (category IS NULL OR category IN ('residential', 'commercial', 'property'));

CREATE TABLE IF NOT EXISTS catalog_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  source_language TEXT NOT NULL DEFAULT 'sv',
  source_text TEXT NOT NULL,
  instructions TEXT,
  prerequisites TEXT,
  frequency_type TEXT NOT NULL DEFAULT 'every_visit',
  cadence_interval INTEGER,
  cadence_offset INTEGER,
  calendar_unit TEXT,
  estimated_minutes INTEGER NOT NULL DEFAULT 10,
  pricing_mode TEXT NOT NULL DEFAULT 'hourly',
  default_price_ore INTEGER NOT NULL DEFAULT 0,
  unit_label TEXT,
  is_rut_eligible BOOLEAN NOT NULL DEFAULT true,
  customer_bookable BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_catalog_items_tenant_code
  ON catalog_items (tenant_id, code);
CREATE INDEX IF NOT EXISTS idx_catalog_items_tenant_active
  ON catalog_items (tenant_id, is_active);

CREATE TABLE IF NOT EXISTS catalog_item_room_blocks (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
  room_block_id UUID NOT NULL REFERENCES room_blocks(id) ON DELETE CASCADE,
  PRIMARY KEY (item_id, room_block_id)
);

CREATE TABLE IF NOT EXISTS room_block_item_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  room_block_id UUID NOT NULL REFERENCES room_blocks(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  override_estimated_minutes INTEGER,
  override_frequency_type TEXT,
  override_cadence_interval INTEGER,
  override_cadence_offset INTEGER,
  override_calendar_unit TEXT,
  override_instructions TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_room_block_item_links_pair
  ON room_block_item_links (room_block_id, item_id);
CREATE INDEX IF NOT EXISTS idx_room_block_item_links_tenant_block
  ON room_block_item_links (tenant_id, room_block_id);

-- Backfill existing employee user accounts into employees table and link users.employee_id
INSERT INTO employees (tenant_id, display_name, given_name, family_name, email, phone, is_active, external_source, external_id)
SELECT u.tenant_id, u.display_name, u.given_name, u.family_name, u.email, u.phone, u.is_active, u.external_source, u.external_id
FROM users u
WHERE (u.role = 'employee' OR 'employee' = ANY(u.roles))
  AND u.external_source IS NOT NULL
  AND u.external_id IS NOT NULL
ON CONFLICT (tenant_id, external_source, external_id) DO NOTHING;

UPDATE users u
SET employee_id = e.id
FROM employees e
WHERE u.employee_id IS NULL
  AND u.tenant_id = e.tenant_id
  AND u.external_source = e.external_source
  AND u.external_id = e.external_id
  AND u.external_source IS NOT NULL
  AND u.external_id IS NOT NULL;

-- Backfill existing room_block_items into unified catalog_items & room_block_item_links
INSERT INTO catalog_items (
  tenant_id, code, source_language, source_text, instructions, prerequisites,
  frequency_type, cadence_interval, cadence_offset, calendar_unit,
  estimated_minutes, pricing_mode, default_price_ore, is_rut_eligible,
  customer_bookable, is_active
)
SELECT
  rbi.tenant_id, rbi.item_key, rbi.source_language, rbi.source_text, rbi.instructions, rbi.prerequisites,
  rbi.frequency_type, rbi.cadence_interval, rbi.cadence_offset, rbi.calendar_unit,
  rbi.estimated_minutes, 'hourly', 0, true, false, rbi.is_active
FROM room_block_items rbi
ON CONFLICT (tenant_id, code) DO NOTHING;

INSERT INTO room_block_item_links (
  tenant_id, room_block_id, item_id, sort_order, is_active
)
SELECT
  rbi.tenant_id, rbi.room_block_id, ci.id, rbi.sort_order, rbi.is_active
FROM room_block_items rbi
JOIN catalog_items ci ON ci.tenant_id = rbi.tenant_id AND ci.code = rbi.item_key
ON CONFLICT (room_block_id, item_id) DO NOTHING;

-- Backfill existing checklist_addons into unified catalog_items (bookable!)
INSERT INTO catalog_items (
  tenant_id, code, source_language, source_text, instructions, prerequisites,
  frequency_type, estimated_minutes, pricing_mode, default_price_ore,
  unit_label, is_rut_eligible, customer_bookable, is_active
)
SELECT
  a.tenant_id, a.code, a.source_language, a.name, COALESCE(a.instructions, a.description), a.prerequisites,
  'addon', a.estimated_minutes, a.pricing_mode, a.default_price_ore,
  a.unit_label, a.is_rut_eligible, a.customer_bookable, a.is_active
FROM checklist_addons a
ON CONFLICT (tenant_id, code) DO NOTHING;

INSERT INTO catalog_item_room_blocks (tenant_id, item_id, room_block_id)
SELECT arb.tenant_id, ci.id, arb.room_block_id
FROM addon_room_blocks arb
JOIN checklist_addons a ON a.id = arb.addon_id
JOIN catalog_items ci ON ci.tenant_id = a.tenant_id AND ci.code = a.code
ON CONFLICT (item_id, room_block_id) DO NOTHING;

-- Seed sensible category tags on known Swedish standard job types & templates
UPDATE job_types SET category = 'residential'
WHERE category IS NULL AND code IN ('hemstadning', 'storstadning', 'flyttstadning', 'visningsstadning');
UPDATE job_types SET category = 'commercial'
WHERE category IS NULL AND code IN ('kontorsstadning');
UPDATE job_types SET category = 'property'
WHERE category IS NULL AND code IN ('trappstadning');

UPDATE checklist_templates SET category = 'residential'
WHERE category IS NULL AND (name ILIKE '%hemstäd%' OR name ILIKE '%storstäd%' OR name ILIKE '%flyttstäd%' OR name ILIKE '%visningsstäd%');
UPDATE checklist_templates SET category = 'commercial'
WHERE category IS NULL AND name ILIKE '%kontorsstäd%';
UPDATE checklist_templates SET category = 'property'
WHERE category IS NULL AND name ILIKE '%trappstäd%';
