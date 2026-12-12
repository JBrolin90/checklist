-- Checklist Management System V2 - Additive Schema Migration 0003
-- Adds multi-role support (users.roles TEXT[]) inside active search_path schema

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS roles TEXT[] NOT NULL DEFAULT ARRAY['employee']::TEXT[];

UPDATE users
SET roles = ARRAY[role]::TEXT[]
WHERE NOT (role = ANY(roles)) OR cardinality(roles) = 0;

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_roles_check;

ALTER TABLE users
  ADD CONSTRAINT users_roles_check
  CHECK (
    cardinality(roles) >= 1
    AND roles <@ ARRAY['employee', 'customer', 'ops_lead', 'sys_admin']::TEXT[]
  );

CREATE INDEX IF NOT EXISTS idx_users_tenant_roles
  ON users USING GIN (roles);
