import { useState } from 'react';
import type { RoomBlockDto, RoomCategory, TemplateBlockDto } from '@checklist/shared';
import { useLocale } from '../../../context/LocaleContext.js';

const GRID_COLS = 'minmax(140px, 200px) 1fr 110px auto';

export interface PremiseTypeBlocksTableProps {
  blocks: TemplateBlockDto[];
  roomBlocks: RoomBlockDto[];
  category: RoomCategory | null | undefined;
  onSaveBlocks: (next: TemplateBlockDto[]) => Promise<void>;
}

export function PremiseTypeBlocksTable({
  blocks,
  roomBlocks,
  category,
  onSaveBlocks,
}: PremiseTypeBlocksTableProps) {
  const { t } = useLocale();
  const [search, setSearch] = useState('');
  const [pickBlockId, setPickBlockId] = useState('');
  const [showAllCats, setShowAllCats] = useState(false);

  const activeRooms = roomBlocks.filter((rb) => rb.isActive);
  const roomById = new Map(activeRooms.map((rb) => [rb.id, rb]));
  const attachedIds = new Set(blocks.map((b) => b.roomBlockId));

  const term = search.trim().toLowerCase();
  const availableRooms = activeRooms
    .filter((rb) => !attachedIds.has(rb.id))
    .filter((rb) => showAllCats || !category || rb.category === category)
    .filter((rb) => {
      if (!term) return true;
      return (
        (rb.translatedName ?? rb.name).toLowerCase().includes(term) ||
        rb.name.toLowerCase().includes(term) ||
        rb.code.toLowerCase().includes(term)
      );
    })
    .sort((a, b) => (a.translatedName ?? a.name).localeCompare(b.translatedName ?? b.name));

  const handleAdd = async () => {
    if (!pickBlockId || attachedIds.has(pickBlockId)) return;
    const next: TemplateBlockDto[] = [
      ...blocks,
      {
        id: `tmp-${Date.now()}`,
        templateId: blocks[0]?.templateId ?? '',
        roomBlockId: pickBlockId,
        defaultQuantity: 1,
        sortOrder: (blocks.length + 1) * 10,
        isActive: true,
      },
    ];
    setPickBlockId('');
    setSearch('');
    await onSaveBlocks(next);
  };

  return (
    <div className="cl-stack" style={{ gap: 'var(--cl-space-2)' }}>
      <div className="cl-row-between">
        <div className="cl-section-header" style={{ flex: 1 }}>
          {t('library.includedRooms')} ({blocks.length})
        </div>
        {category && (
          <label className="cl-row cl-muted" style={{ gap: 4 }}>
            <input
              type="checkbox"
              checked={showAllCats}
              onChange={(e) => setShowAllCats(e.target.checked)}
            />
            <span>{t('library.showAllCategories')}</span>
          </label>
        )}
      </div>

      <div className="cl-row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <input
          className="cl-input"
          style={{ width: 200 }}
          placeholder={t('library.searchRoomsToAdd')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="cl-select"
          value={pickBlockId}
          onChange={(e) => setPickBlockId(e.target.value)}
          style={{ flex: 1, minWidth: 200 }}
        >
          <option value="">
            + {t('library.addRoomType')} ({availableRooms.length})...
          </option>
          {availableRooms.map((rb) => (
            <option key={rb.id} value={rb.id}>
              {rb.translatedName ?? rb.name} [{rb.code}] ({rb.linkedItemCount ?? 0})
            </option>
          ))}
        </select>
        <button
          type="button"
          className="cl-btn cl-btn-primary"
          disabled={!pickBlockId}
          onClick={() => void handleAdd()}
        >
          + {t('common.save')}
        </button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: GRID_COLS,
          gap: 'var(--cl-space-2)',
          padding: '0 var(--cl-space-3)',
          alignItems: 'center',
        }}
      >
        <span className="cl-label">{t('library.colId')}</span>
        <span className="cl-label">{t('library.colRoomType')}</span>
        <span className="cl-label">{t('library.colDefaultQty')}</span>
        <span className="cl-label">{t('library.colActions')}</span>
      </div>

      {blocks.length === 0 ? (
        <div className="cl-muted">{t('library.noRoomsInPremise')}</div>
      ) : (
        <ul className="cl-list">
          {blocks.map((blk) => {
            const room = roomById.get(blk.roomBlockId);
            if (!room) return null;
            return (
              <li
                key={blk.roomBlockId}
                className="cl-list-item"
                style={{
                  display: 'grid',
                  gridTemplateColumns: GRID_COLS,
                  gap: 'var(--cl-space-2)',
                  alignItems: 'center',
                }}
              >
                <span className="cl-mono cl-muted">{room.code}</span>
                <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <strong>{room.translatedName ?? room.name}</strong>
                  <span className="cl-badge">{room.linkedItemCount ?? 0}</span>
                </div>
                <input
                  type="number"
                  className="cl-input"
                  style={{ width: 80 }}
                  min={1}
                  max={50}
                  value={blk.defaultQuantity}
                  onChange={(e) => {
                    const qty = Math.max(1, Number(e.target.value) || 1);
                    void onSaveBlocks(
                      blocks.map((b) =>
                        b.roomBlockId === blk.roomBlockId ? { ...b, defaultQuantity: qty } : b,
                      ),
                    );
                  }}
                />
                <button
                  type="button"
                  className="cl-btn cl-btn-sm cl-btn-danger"
                  onClick={() =>
                    void onSaveBlocks(blocks.filter((b) => b.roomBlockId !== blk.roomBlockId))
                  }
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
