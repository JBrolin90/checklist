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
  baseTemplateId?: string | null;
  rooms: SiteRoomDto[];
  roomBlocks: RoomBlockDto[];
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function SiteRoomsEditor({
  siteId,
  baseTemplateId,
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
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editExtraMin, setEditExtraMin] = useState(0);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const flashSaved = () => {
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const activeBlocks = roomBlocks.filter((b) => b.isActive);
  const blockById = new Map(activeBlocks.map((b) => [b.id, b]));
  const selectedBlockId = blockId || activeBlocks[0]?.id || '';

  const formatRoomDisplay = (room: SiteRoomDto): { primary: string; typeName: string } => {
    const blk = blockById.get(room.roomBlockId);
    const rawType = blk?.name ?? room.roomBlockName ?? '';
    const typeName = blk?.translatedName ?? room.translatedRoomBlockName ?? rawType;
    if (!rawType || !typeName || typeName === rawType) {
      return { primary: room.label, typeName };
    }
    const trimmed = room.label.trim();
    if (trimmed === rawType) return { primary: typeName, typeName };
    const numbered = trimmed.match(/^(.*?)\s+(\d+)$/);
    if (numbered && numbered[1]?.trim() === rawType) {
      return { primary: `${typeName} ${numbered[2]}`, typeName };
    }
    return { primary: room.label, typeName };
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedBlockId) return;
    const block = activeBlocks.find((b) => b.id === selectedBlockId);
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
      flashSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleLoadDefaultLayout = async (replace: boolean) => {
    if (!baseTemplateId) return;
    try {
      await catalogApi.populateSiteRoomsFromTemplate(siteId, {
        templateId: baseTemplateId,
        replace,
      });
      setConfirmReplace(false);
      await onChanged();
      flashSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const startEditRoom = (room: SiteRoomDto) => {
    setEditingRoomId(room.id);
    setEditLabel(room.label);
    setEditExtraMin(room.extraMinutes ?? 0);
  };

  const saveEditRoom = async (roomId: string) => {
    try {
      await catalogApi.updateSiteRoom(siteId, roomId, {
        label: editLabel.trim(),
        extraMinutes: Math.max(0, editExtraMin),
      });
      setEditingRoomId(null);
      await onChanged();
      flashSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleUpdateFloor = async (roomId: string, nextFloor: number) => {
    try {
      await catalogApi.updateSiteRoom(siteId, roomId, { floor: nextFloor });
      await onChanged();
      flashSaved();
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
      flashSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleDelete = async (roomId: string) => {
    try {
      await catalogApi.deleteSiteRoom(siteId, roomId);
      await onChanged();
      flashSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <div className="cl-stack" style={{ gap: 'var(--cl-space-2)' }}>
      <div className="cl-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="cl-row" style={{ gap: 8 }}>
          <strong>{t('opsLead.siteRooms')} ({rooms.length})</strong>
          {savedNotice && <span className="cl-badge cl-badge-accent">{t('site.savedBadge')}</span>}
        </div>
        {baseTemplateId && !confirmReplace && (
          <button
            type="button"
            className="cl-btn cl-btn-sm"
            onClick={() => {
              if (rooms.length > 0) setConfirmReplace(true);
              else void handleLoadDefaultLayout(false);
            }}
          >
            {t('site.loadDefaultLayout')}
          </button>
        )}
        {confirmReplace && (
          <div className="cl-row" style={{ gap: 6 }}>
            <span className="cl-muted">{t('site.replaceLayoutConfirm')}</span>
            <button type="button" className="cl-btn cl-btn-sm cl-btn-danger" onClick={() => void handleLoadDefaultLayout(true)}>
              {t('common.confirm')}
            </button>
            <button type="button" className="cl-btn cl-btn-sm" onClick={() => setConfirmReplace(false)}>
              {t('common.cancel')}
            </button>
          </div>
        )}
      </div>

      {rooms.length > 0 && (
        <ul className="cl-list">
          {rooms.map((room) => (
            <li key={room.id} className="cl-list-item cl-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
              {editingRoomId === room.id ? (
                <div className="cl-row" style={{ flex: 1, gap: 6, flexWrap: 'wrap' }}>
                  <input
                    className="cl-input"
                    style={{ flex: 1, minWidth: 160 }}
                    value={editLabel}
                    onChange={(e) => setEditLabel(e.target.value)}
                  />
                  <input
                    type="number"
                    className="cl-input"
                    min={0}
                    max={240}
                    style={{ width: 80 }}
                    title={t('site.extraMinutes')}
                    value={editExtraMin}
                    onChange={(e) => setEditExtraMin(Number(e.target.value))}
                  />
                  <button type="button" className="cl-btn cl-btn-sm cl-btn-primary" onClick={() => void saveEditRoom(room.id)}>
                    {t('common.save')}
                  </button>
                  <button type="button" className="cl-btn cl-btn-sm" onClick={() => setEditingRoomId(null)}>
                    {t('common.cancel')}
                  </button>
                </div>
              ) : (
                (() => {
                  const display = formatRoomDisplay(room);
                  return (
                    <span>
                      <strong>{display.primary}</strong>{' '}
                      <span className="cl-muted">
                        ({display.typeName || room.roomBlockId.slice(0, 6)})
                      </span>
                      <span className="cl-badge" style={{ marginLeft: 8 }}>
                        {formatFloorLabel(room.floor ?? 0, locale)}
                      </span>
                      {room.extraMinutes > 0 && (
                        <span className="cl-badge" style={{ marginLeft: 6 }}>+{room.extraMinutes} min</span>
                      )}
                    </span>
                  );
                })()
              )}
              {editingRoomId !== room.id && (
                <div className="cl-row" style={{ gap: 6 }}>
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
                  <button type="button" className="cl-btn cl-btn-sm" onClick={() => startEditRoom(room)}>
                    {t('common.edit')}
                  </button>
                  <button type="button" className="cl-btn cl-btn-sm" onClick={() => void handleDuplicate(room)}>
                    {t('opsLead.duplicateRoom')}
                  </button>
                  <button type="button" className="cl-btn cl-btn-sm cl-btn-danger" onClick={() => void handleDelete(room.id)}>
                    {t('common.delete')}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {activeBlocks.length > 0 && (
        <form className="cl-row" style={{ flexWrap: 'wrap', gap: 6 }} onSubmit={(e) => void handleAdd(e)}>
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
