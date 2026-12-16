-- Checklist Management System V2 - Additive Schema Migration 0004
-- Multi-job-type templates, section headings, customer/site base checklists, and job template snapshot link
-- Executed inside the active search_path schema (no hardcoded public. prefix)

DROP INDEX IF EXISTS uq_templates_tenant_job_type;

ALTER TABLE checklist_templates
  ALTER COLUMN job_type_id DROP NOT NULL;

ALTER TABLE checklist_templates
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS default_source_language TEXT NOT NULL DEFAULT 'sv';

CREATE TABLE IF NOT EXISTS template_job_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  template_id UUID NOT NULL REFERENCES checklist_templates(id) ON DELETE CASCADE,
  job_type_id UUID NOT NULL REFERENCES job_types(id) ON DELETE CASCADE,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_template_job_types_tpl_jt
  ON template_job_types (tenant_id, template_id, job_type_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_template_job_types_default_per_jt
  ON template_job_types (tenant_id, job_type_id)
  WHERE is_default = TRUE;

CREATE INDEX IF NOT EXISTS idx_template_job_types_tenant_jt
  ON template_job_types (tenant_id, job_type_id);

CREATE INDEX IF NOT EXISTS idx_template_job_types_tenant_tpl
  ON template_job_types (tenant_id, template_id);

INSERT INTO template_job_types (tenant_id, template_id, job_type_id, is_default)
SELECT tenant_id, id, job_type_id, TRUE
FROM checklist_templates
WHERE job_type_id IS NOT NULL
ON CONFLICT (tenant_id, template_id, job_type_id) DO NOTHING;

ALTER TABLE template_items
  ADD COLUMN IF NOT EXISTS section_name TEXT;

ALTER TABLE site_item_overrides
  ADD COLUMN IF NOT EXISTS section_name TEXT;

ALTER TABLE job_checklist_items
  ADD COLUMN IF NOT EXISTS section_name TEXT;

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS base_template_id UUID REFERENCES checklist_templates(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_customers_base_template
  ON customers (tenant_id, base_template_id);

ALTER TABLE sites
  ADD COLUMN IF NOT EXISTS base_template_id UUID REFERENCES checklist_templates(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_sites_base_template
  ON sites (tenant_id, base_template_id);

ALTER TABLE jobs
  ADD COLUMN IF NOT EXISTS template_id UUID REFERENCES checklist_templates(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_jobs_tenant_template
  ON jobs (tenant_id, template_id);

ALTER TABLE translation_cache
  DROP CONSTRAINT IF EXISTS translation_cache_context_type_check;

ALTER TABLE translation_cache
  ADD CONSTRAINT translation_cache_context_type_check
  CHECK (context_type IN ('checklist_item', 'checklist_section', 'employee_note', 'ui_string', 'job_type'));
