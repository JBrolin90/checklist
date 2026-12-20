ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS hems_sql_host TEXT,
  ADD COLUMN IF NOT EXISTS hems_sql_port INTEGER,
  ADD COLUMN IF NOT EXISTS hems_sql_database TEXT,
  ADD COLUMN IF NOT EXISTS hems_sql_user TEXT,
  ADD COLUMN IF NOT EXISTS hems_sql_password_enc TEXT,
  ADD COLUMN IF NOT EXISTS hems_sql_trust_cert BOOLEAN;
