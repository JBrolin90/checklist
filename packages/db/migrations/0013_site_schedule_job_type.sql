-- Migration 0013: Link each site schedule rule to an optional Job Type
-- Allows Premises -> Schedule to pair Job Type + Schedule Pattern (two listboxes).
-- Strictly additive, idempotent, and backwards compatible.

ALTER TABLE site_schedules
  ADD COLUMN IF NOT EXISTS job_type_id UUID REFERENCES job_types(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_site_schedules_job_type
  ON site_schedules(tenant_id, job_type_id)
  WHERE job_type_id IS NOT NULL;
