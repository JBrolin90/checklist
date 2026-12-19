-- Migration 0008: Room Type (room_blocks) inheritance so specialized rooms
-- (e.g., Gästrum, Hobbyrum, Hemmakontor) can inherit tasks from a base room
-- (e.g., Sovrum) with zero duplication.
-- Strictly additive, idempotent, and backwards compatible.

ALTER TABLE room_blocks
  ADD COLUMN IF NOT EXISTS parent_room_block_id UUID REFERENCES room_blocks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_room_blocks_parent
  ON room_blocks (tenant_id, parent_room_block_id);
