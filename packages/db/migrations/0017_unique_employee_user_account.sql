-- Migration 0017: Enforce at most one user account per employee record within a tenant.
-- Safely unlinks any pre-existing duplicate employee_id references (keeping the activated / active / oldest account)
-- before creating the partial unique index.
WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY tenant_id, employee_id
      ORDER BY (activated_at IS NOT NULL) DESC, is_active DESC, created_at ASC, id ASC
    ) AS rn
  FROM users
  WHERE employee_id IS NOT NULL
)
UPDATE users u
SET employee_id = NULL, updated_at = now()
FROM ranked r
WHERE u.id = r.id AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_tenant_employee_id
  ON users(tenant_id, employee_id)
  WHERE employee_id IS NOT NULL;
