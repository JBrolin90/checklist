-- Migration 0009: Optional residential dwelling form on customer sites
-- (separates room layout Premise Types like 1-5+ ROK from building form
-- like Lägenhet, Radhus, Villa, Fritidshus, Attefallshus).
-- Strictly additive, idempotent, and backwards compatible.

ALTER TABLE sites
  ADD COLUMN IF NOT EXISTS dwelling_type TEXT
  CHECK (dwelling_type IS NULL OR dwelling_type IN ('apartment', 'townhouse', 'villa', 'cabin', 'guest_house'));
