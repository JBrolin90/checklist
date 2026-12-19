-- Migration 0011: Employee workload metrics and employee-to-customer history links
-- Stores last_job_date and rolling hours_per_month on employees plus aggregated
-- employee_customer_links (read-only history synced from HEMS_Econ dbo.Schedules)
-- so Operations Lead can filter/sort employees and inspect customers per employee.
-- Strictly additive, idempotent, and backwards compatible.

ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS last_job_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS hours_per_month NUMERIC(7,2) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS employee_customer_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  last_job_date TIMESTAMPTZ,
  visit_count INTEGER NOT NULL DEFAULT 0,
  hours_last_30d NUMERIC(7,2) NOT NULL DEFAULT 0,
  external_source TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, employee_id, customer_id)
);

CREATE INDEX IF NOT EXISTS idx_emp_cust_links_employee
  ON employee_customer_links(tenant_id, employee_id);

CREATE INDEX IF NOT EXISTS idx_emp_cust_links_customer
  ON employee_customer_links(tenant_id, customer_id);
