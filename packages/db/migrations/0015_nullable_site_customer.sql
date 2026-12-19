-- Migration 0015: Allow premises (sites) to exist unconnected to a customer
-- so Ops Leads can create unassigned premises, detach premises, or connect
-- any unconnected premise from the Customer Editor.
ALTER TABLE sites ALTER COLUMN customer_id DROP NOT NULL;
