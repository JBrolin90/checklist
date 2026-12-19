import { useState, type FormEvent } from 'react';
import {
  formatFloorLabel,
  type RoomBlockDto,
  type SiteRoomDto,
} from '@checklist/shared';
import { catalogApi } from '../../api/catalog-endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';

const FLOOR_CHOICES = [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export interface SiteRoomsEditorProps {
  siteId: string;
  rooms: SiteRoomDto[];
  roomBlocks: RoomBlockDto[];
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function SiteRoomsEditor({
  siteId,
  rooms,
  roomBlocks,
  onChanged,
  onError,
}: SiteRoomsEditorProps) {
  const { locale, t } = useLocale();
  const [blockId, setBlockId] = useState(roomBlocks[0]?.id ?? '');
  const [label, setLabel] = useState('');
  const [floor, setFloor] = useState(0);
  const [extraMin, setExtraMin] = useState(0);

  const activeBlocks = roomBlocks.filter((b) => b.isActive);
  const selectedBlockId = blockId || activeBlocks[0]?.id || '';

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedBlockId) return;
    const block = roomBlocks.find((b) => b.id === selectedBlockId);
    const sameBlockCount = rooms.filter((r) => r.roomBlockId === selectedBlockId).length;
    try {
      await catalogApi.createSiteRoom(siteId, {
        roomBlockId: selectedBlockId,
        label: label.trim() || `${block?.translatedName ?? block?.name ?? 'Rum'} ${sameBlockCount + 1}`,
        sourceLanguage: locale,
        quantityIndex: sameBlockCount + 1,
        floor,
        extraMinutes: extraMin,
        sortOrder: (rooms.length + 1) * 10,
      });
      setLabel('');
      setExtraMin(0);
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleUpdateFloor = async (roomId: string, nextFloor: number) => {
    try {
      await catalogApi.updateSiteRoom(siteId, roomId, { floor: nextFloor });
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleDuplicate = async (room: SiteRoomDto) => {
    const sameCount = rooms.filter((r) => r.roomBlockId === room.roomBlockId).length;
    try {
      await catalogApi.createSiteRoom(siteId, {
        roomBlockId: room.roomBlockId,
        label: `${room.label} (${sameCount + 1})`,
        sourceLanguage: room.sourceLanguage,
        quantityIndex: sameCount + 1,
        floor: room.floor ?? 0,
        extraMinutes: room.extraMinutes,
        sortOrder: (rooms.length + 1) * 10,
      });
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleDelete = async (roomId: string) => {
    try {
      await catalogApi.deleteSiteRoom(siteId, roomId);
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <div className="cl-stack" style={{ gap: 'var(--cl-space-2)' }}>
      <strong>{t('opsLead.siteRooms')}</strong>
      {rooms.length > 0 && (
        <ul className="cl-list">
          {rooms.map((room) => (
            <li key={room.id} className="cl-list-item cl-row-between">
              <span>
                <strong>{room.label}</strong>{' '}
                <span className="cl-muted">
                  ({room.translatedRoomBlockName ?? room.roomBlockName ?? room.roomBlockId.slice(0, 6)})
                </span>
                <span className="cl-badge" style={{ marginLeft: 8 }}>
                  {formatFloorLabel(room.floor ?? 0, locale)}
                </span>
                {room.extraMinutes > 0 && (
                  <span className="cl-badge" style={{ marginLeft: 6 }}>+{room.extraMinutes} min</span>
                )}
              </span>
              <div className="cl-row">
                <select
                  className="cl-select"
                  style={{ width: 'auto' }}
                  aria-label={t('opsLead.floor')}
                  value={room.floor ?? 0}
                  onChange={(e) => void handleUpdateFloor(room.id, Number(e.target.value))}
                >
                  {FLOOR_CHOICES.map((f) => (
                    <option key={f} value={f}>{formatFloorLabel(f, locale)}</option>
                  ))}
                </select>
                <button type="button" className="cl-btn cl-btn-sm" onClick={() => void handleDuplicate(room)}>
                  {t('opsLead.duplicateRoom')}
                </button>
                <button type="button" className="cl-btn cl-btn-sm cl-btn-danger" onClick={() => void handleDelete(room.id)}>
                  {t('common.delete')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {activeBlocks.length > 0 && (
        <form className="cl-row" onSubmit={(e) => void handleAdd(e)}>
          <select className="cl-select" value={selectedBlockId} onChange={(e) => setBlockId(e.target.value)} style={{ flex: 1 }}>
            {activeBlocks.map((b) => (
              <option key={b.id} value={b.id}>{b.translatedName ?? b.name}</option>
            ))}
          </select>
          <select className="cl-select" value={floor} onChange={(e) => setFloor(Number(e.target.value))} style={{ width: 'auto' }} aria-label={t('opsLead.floor')}>
            {FLOOR_CHOICES.map((f) => (
              <option key={f} value={f}>{formatFloorLabel(f, locale)}</option>
            ))}
          </select>
          <input className="cl-input" placeholder={t('site.roomLabelPlaceholder')} value={label} onChange={(e) => setLabel(e.target.value)} style={{ flex: 1 }} />
          <input type="number" className="cl-input" min={0} max={240} value={extraMin} onChange={(e) => setExtraMin(Number(e.target.value))} style={{ width: 80 }} title="+ min" />
          <button type="submit" className="cl-btn cl-btn-primary">{t('opsLead.addRoom')}</button>
        </form>
      )}
    </div>
  );
}
