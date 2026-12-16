-- Checklist Management System V2 - Additive Schema Migration 0005
-- 3-tier composable structured checklists: Room/Zone Blocks, Add-On Packages, Layered Templates,
-- Site Room Layout, Hybrid Frequencies, Estimated Minutes, and Swedish RUT/B2B Pricing
-- Executed inside the active search_path schema (no hardcoded public. prefix)

CREATE TABLE IF NOT EXISTS room_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  source_language TEXT NOT NULL DEFAULT 'sv',
  category TEXT NOT NULL DEFAULT 'residential' CHECK (category IN ('residential', 'commercial', 'property')),
  description TEXT,
  instructions TEXT,
  prerequisites TEXT,
  base_minutes INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_room_blocks_tenant_code
  ON room_blocks (tenant_id, code);
CREATE INDEX IF NOT EXISTS idx_room_blocks_tenant
  ON room_blocks (tenant_id);

CREATE TABLE IF NOT EXISTS room_block_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  room_block_id UUID NOT NULL REFERENCES room_blocks(id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  source_language TEXT NOT NULL DEFAULT 'sv',
  source_text TEXT NOT NULL,
  instructions TEXT,
  prerequisites TEXT,
  frequency_type TEXT NOT NULL DEFAULT 'every_visit'
    CHECK (frequency_type IN ('every_visit', 'every_n_visits', 'calendar', 'as_needed', 'addon')),
  cadence_interval INTEGER,
  cadence_offset INTEGER,
  calendar_unit TEXT CHECK (calendar_unit IN ('monthly', 'quarterly', 'biannual', 'annual')),
  estimated_minutes INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_room_block_items_block_key
  ON room_block_items (room_block_id, item_key);
CREATE INDEX IF NOT EXISTS idx_room_block_items_tenant_block
  ON room_block_items (tenant_id, room_block_id);

CREATE TABLE IF NOT EXISTS checklist_addons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  source_language TEXT NOT NULL DEFAULT 'sv',
  description TEXT,
  instructions TEXT,
  prerequisites TEXT,
  estimated_minutes INTEGER NOT NULL DEFAULT 30,
  pricing_mode TEXT NOT NULL DEFAULT 'fixed' CHECK (pricing_mode IN ('fixed', 'per_unit', 'hourly')),
  default_price_ore INTEGER NOT NULL DEFAULT 0,
  unit_label TEXT,
  is_rut_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  customer_bookable BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_addons_tenant_code
  ON checklist_addons (tenant_id, code);
CREATE INDEX IF NOT EXISTS idx_addons_tenant
  ON checklist_addons (tenant_id);

CREATE TABLE IF NOT EXISTS addon_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  addon_id UUID NOT NULL REFERENCES checklist_addons(id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  source_language TEXT NOT NULL DEFAULT 'sv',
  source_text TEXT NOT NULL,
  instructions TEXT,
  estimated_minutes INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_addon_items_addon_key
  ON addon_items (addon_id, item_key);

ALTER TABLE checklist_templates
  ADD COLUMN IF NOT EXISTS parent_template_id UUID REFERENCES checklist_templates(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS template_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  template_id UUID NOT NULL REFERENCES checklist_templates(id) ON DELETE CASCADE,
  room_block_id UUID NOT NULL REFERENCES room_blocks(id) ON DELETE CASCADE,
  default_quantity INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_template_blocks_tpl_block
  ON template_blocks (template_id, room_block_id);
CREATE INDEX IF NOT EXISTS idx_template_blocks_tenant_tpl
  ON template_blocks (tenant_id, template_id);

ALTER TABLE template_items
  ADD COLUMN IF NOT EXISTS instructions TEXT,
  ADD COLUMN IF NOT EXISTS prerequisites TEXT,
  ADD COLUMN IF NOT EXISTS frequency_type TEXT NOT NULL DEFAULT 'every_visit',
  ADD COLUMN IF NOT EXISTS cadence_interval INTEGER,
  ADD COLUMN IF NOT EXISTS cadence_offset INTEGER,
  ADD COLUMN IF NOT EXISTS calendar_unit TEXT,
  ADD COLUMN IF NOT EXISTS estimated_minutes INTEGER NOT NULL DEFAULT 0;

ALTER TABLE job_types
  ADD COLUMN IF NOT EXISTS pricing_mode TEXT NOT NULL DEFAULT 'hourly',
  ADD COLUMN IF NOT EXISTS default_hourly_rate_ore INTEGER,
  ADD COLUMN IF NOT EXISTS default_per_sqm_rate_ore INTEGER,
  ADD COLUMN IF NOT EXISTS default_is_rut_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS vat_rate_bps INTEGER NOT NULL DEFAULT 2500;

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS is_rut_eligible BOOLEAN,
  ADD COLUMN IF NOT EXISTS hourly_rate_override_ore INTEGER,
  ADD COLUMN IF NOT EXISTS per_sqm_rate_override_ore INTEGER;

ALTER TABLE sites
  ADD COLUMN IF NOT EXISTS area_sqm INTEGER,
  ADD COLUMN IF NOT EXISTS default_visit_frequency TEXT,
  ADD COLUMN IF NOT EXISTS is_rut_eligible BOOLEAN,
  ADD COLUMN IF NOT EXISTS hourly_rate_override_ore INTEGER,
  ADD COLUMN IF NOT EXISTS per_sqm_rate_override_ore INTEGER,
  ADD COLUMN IF NOT EXISTS travel_fee_ore INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS material_fee_ore INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS first_visit_extra_minutes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS completed_visit_count INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS site_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  room_block_id UUID NOT NULL REFERENCES room_blocks(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  source_language TEXT NOT NULL DEFAULT 'sv',
  quantity_index INTEGER NOT NULL DEFAULT 1,
  area_sqm INTEGER,
  extra_minutes INTEGER NOT NULL DEFAULT 0,
  instructions TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_site_rooms_tenant_site
  ON site_rooms (tenant_id, site_id);

ALTER TABLE site_item_overrides
  DROP CONSTRAINT IF EXISTS site_item_overrides_override_type_check;

ALTER TABLE site_item_overrides
  ADD CONSTRAINT site_item_overrides_override_type_check
  CHECK (override_type IN ('add', 'subtract', 'modify'));

ALTER TABLE site_item_overrides
  ADD COLUMN IF NOT EXISTS target_room_block_item_id UUID REFERENCES room_block_items(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS site_room_id UUID REFERENCES site_rooms(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS instructions TEXT,
  ADD COLUMN IF NOT EXISTS prerequisites TEXT,
  ADD COLUMN IF NOT EXISTS frequency_type TEXT,
  ADD COLUMN IF NOT EXISTS calendar_unit TEXT,
  ADD COLUMN IF NOT EXISTS estimated_minutes INTEGER;

CREATE TABLE IF NOT EXISTS site_addon_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  addon_id UUID NOT NULL REFERENCES checklist_addons(id) ON DELETE CASCADE,
  is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
  cadence_interval INTEGER,
  cadence_offset INTEGER,
  quantity INTEGER NOT NULL DEFAULT 1,
  custom_price_ore INTEGER,
  custom_minutes INTEGER,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_site_addon_configs_site_addon
  ON site_addon_configs (site_id, addon_id);

ALTER TABLE jobs
  ADD COLUMN IF NOT EXISTS visit_number INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS estimated_minutes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS price_snapshot JSONB;

CREATE TABLE IF NOT EXISTS job_addons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  job_id UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  addon_id UUID NOT NULL REFERENCES checklist_addons(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'included' CHECK (status IN ('requested', 'approved', 'included', 'declined')),
  applied_price_ore INTEGER,
  applied_minutes INTEGER,
  requested_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_job_addons_tenant_job
  ON job_addons (tenant_id, job_id);

ALTER TABLE job_checklist_items
  ADD COLUMN IF NOT EXISTS site_room_id UUID,
  ADD COLUMN IF NOT EXISTS room_label TEXT,
  ADD COLUMN IF NOT EXISTS instructions TEXT,
  ADD COLUMN IF NOT EXISTS prerequisites TEXT,
  ADD COLUMN IF NOT EXISTS frequency_type TEXT NOT NULL DEFAULT 'every_visit',
  ADD COLUMN IF NOT EXISTS estimated_minutes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS origin TEXT NOT NULL DEFAULT 'base',
  ADD COLUMN IF NOT EXISTS addon_id UUID;

CREATE TABLE IF NOT EXISTS site_item_completions (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  last_completed_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (tenant_id, site_id, item_key)
);

ALTER TABLE translation_cache
  DROP CONSTRAINT IF EXISTS translation_cache_context_type_check;

ALTER TABLE translation_cache
  ADD CONSTRAINT translation_cache_context_type_check
  CHECK (context_type IN (
    'checklist_item',
    'checklist_section',
    'checklist_instruction',
    'checklist_prerequisite',
    'addon_name',
    'employee_note',
    'ui_string',
    'job_type'
  ));
