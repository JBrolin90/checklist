-- Migration 0010: Job type single-parent inheritance and modifiable marketing aliases
-- Allows e.g. "Vårstädning" to inherit defaults from "Storstädning" and stores
-- multiple modifiable aliases (e.g. ['Vårstädning', 'Julstädning']) per job type.
-- Strictly additive, idempotent, and backwards compatible.

ALTER TABLE job_types
  ADD COLUMN IF NOT EXISTS parent_job_type_id UUID REFERENCES job_types(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS aliases TEXT[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_job_types_parent
  ON job_types(tenant_id, parent_job_type_id)
  WHERE parent_job_type_id IS NOT NULL;
