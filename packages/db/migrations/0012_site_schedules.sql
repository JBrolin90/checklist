-- Migration 0012: Recurring site/premise schedules supporting multiple rules per premise
-- (e.g. every X weeks on weekday(s), nth weekday of month, X of Y weeks, day of month, on demand).
-- Supports read-only HEMS_Econ inference (`source = 'hems_inferred'`) without overwriting manual edits.
-- Strictly additive, idempotent, and backwards compatible.

CREATE TABLE IF NOT EXISTS site_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  schedule_kind TEXT NOT NULL CHECK (schedule_kind IN (
    'every_n_weeks',
    'nth_weekday_of_month',
    'x_of_y_weeks',
    'day_of_month',
    'on_demand'
  )),
  interval_value INTEGER NOT NULL DEFAULT 1 CHECK (interval_value >= 1 AND interval_value <= 52),
  visits_per_cycle INTEGER CHECK (visits_per_cycle IS NULL OR (visits_per_cycle >= 1 AND visits_per_cycle <= 7)),
  weekdays SMALLINT[] NOT NULL DEFAULT '{}',
  week_of_month SMALLINT CHECK (week_of_month IS NULL OR week_of_month IN (1, 2, 3, 4, -1)),
  day_of_month SMALLINT CHECK (day_of_month IS NULL OR (day_of_month >= 1 AND day_of_month <= 31)),
  anchor_date TEXT,
  default_start_time TEXT,
  default_duration_minutes INTEGER CHECK (default_duration_minutes IS NULL OR (default_duration_minutes >= 0 AND default_duration_minutes <= 1440)),
  default_employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
  label TEXT,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('hems_inferred', 'manual')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_site_schedules_tenant_site
  ON site_schedules(tenant_id, site_id);

CREATE INDEX IF NOT EXISTS idx_site_schedules_employee
  ON site_schedules(tenant_id, default_employee_id)
  WHERE default_employee_id IS NOT NULL;
