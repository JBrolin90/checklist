-- Checklist Management System V2 - Additive Schema Migration 0002
-- Executed inside the active search_path schema (no hardcoded public. prefix)

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS given_name TEXT,
  ADD COLUMN IF NOT EXISTS family_name TEXT;

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS given_name TEXT,
  ADD COLUMN IF NOT EXISTS family_name TEXT,
  ADD COLUMN IF NOT EXISTS default_job_type_id UUID REFERENCES job_types(id) ON DELETE SET NULL;

ALTER TABLE sites
  ADD COLUMN IF NOT EXISTS default_job_type_id UUID REFERENCES job_types(id) ON DELETE SET NULL;

ALTER TABLE job_types
  ADD COLUMN IF NOT EXISTS source_language TEXT NOT NULL DEFAULT 'sv';

CREATE INDEX IF NOT EXISTS idx_customers_default_job_type
  ON customers (tenant_id, default_job_type_id);

ALTER TABLE translation_cache
  DROP CONSTRAINT IF EXISTS translation_cache_context_type_check;

ALTER TABLE translation_cache
  ADD CONSTRAINT translation_cache_context_type_check
  CHECK (context_type IN ('checklist_item', 'employee_note', 'ui_string', 'job_type'));
