-- Migration 0016: Add customer contact fields (email/phone synced from HEMS_Econ)
-- and wall-clock scheduled start time (HH:MM) on jobs.
ALTER TABLE customers ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS scheduled_start_time TEXT;
