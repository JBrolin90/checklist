import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  formatFloorLabel,
  type CatalogItemDto,
  type SiteRoomDto,
  type SiteRoomItemDto,
} from '@checklist/shared';
import { catalogApi } from '../../api/catalog-endpoints.js';
import { libraryApi } from '../../api/library-endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';
import { SiteRoomItemsSection } from './SiteRoomItemsSection.js';

const FLOOR_CHOICES = [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export interface SiteRoomEditorModalProps {
  siteId: string;
  room: SiteRoomDto;
  roomTypeName: string;
  onClose: () => void;
  onChanged: () => Promise<void>;
}

export function SiteRoomEditorModal({
  siteId,
  room,
  roomTypeName,
  onClose,
  onChanged,
}: SiteRoomEditorModalProps) {
  const { locale, t } = useLocale();
  const [label, setLabel] = useState(room.label);
  const [floor, setFloor] = useState(room.floor ?? 0);
  const [extraMin, setExtraMin] = useState(room.extraMinutes ?? 0);
  const [instructions, setInstructions] = useState(room.instructions ?? '');
  const [items, setItems] = useState<SiteRoomItemDto[]>([]);
  const [libraryItems, setLibraryItems] = useState<CatalogItemDto[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLabel(room.label);
    setFloor(room.floor ?? 0);
    setExtraMin(room.extraMinutes ?? 0);
    setInstructions(room.instructions ?? '');
  }, [room.id]);

  const flashSaved = () => {
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const loadData = useCallback(async () => {
    setLoadingItems(true);
    setError(null);
    try {
      const [roomRes, libRes] = await Promise.all([
        catalogApi.listSiteRoomItems(siteId, room.id, locale),
        libraryApi.listCatalogItems(locale, 'cache'),
      ]);
      setItems(roomRes.items);
      setLibraryItems(libRes.items.filter((i) => i.isActive));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setLoadingItems(false);
    }
  }, [locale, room.id, siteId, t]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveRoom = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = label.trim();
    if (!trimmed) return;
    setSaving(true);
    setError(null);
    try {
      await catalogApi.updateSiteRoom(siteId, room.id, {
        label: trimmed,
        floor,
        extraMinutes: Math.max(0, extraMin),
        instructions: instructions.trim() || null,
      });
      await onChanged();
      flashSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveItem = async (item: SiteRoomItemDto) => {
    setError(null);
    try {
      if (item.origin === 'added') {
        await catalogApi.deleteSiteRoomItemOverride(siteId, room.id, item.itemId);
      } else {
        await catalogApi.upsertSiteRoomItemOverride(siteId, room.id, item.itemId, {
          action: 'exclude',
        });
      }
      await loadData();
      flashSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleRestoreItem = async (itemId: string) => {
    setError(null);
    try {
      await catalogApi.deleteSiteRoomItemOverride(siteId, room.id, itemId);
      await loadData();
      flashSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleAddLibraryItem = async (itemId: string) => {
    setError(null);
    try {
      await catalogApi.upsertSiteRoomItemOverride(siteId, room.id, itemId, {
        action: 'add',
      });
      await loadData();
      flashSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <div className="cl-modal-backdrop" onClick={onClose}>
      <div
        className="cl-card cl-modal-card cl-stack"
        style={{ maxWidth: 740, width: '100%', maxHeight: '90vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cl-row-between">
          <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0 }}>{t('roomEditor.title')}</h3>
            {roomTypeName && <span className="cl-muted">({roomTypeName})</span>}
            {savedNotice && <span className="cl-badge cl-badge-accent">{t('site.savedBadge')}</span>}
          </div>
          <button type="button" className="cl-btn cl-btn-sm" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>

        {error && <div className="cl-error">{error}</div>}

        <form className="cl-list-item cl-stack" style={{ gap: 8 }} onSubmit={(e) => void handleSaveRoom(e)}>
          <div className="cl-grid-2">
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('premise.name')}</span>
              <input className="cl-input" required value={label} onChange={(e) => setLabel(e.target.value)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('opsLead.floor')}</span>
              <select className="cl-select" value={floor} onChange={(e) => setFloor(Number(e.target.value))}>
                {FLOOR_CHOICES.map((f) => (
                  <option key={f} value={f}>{formatFloorLabel(f, locale)}</option>
                ))}
              </select>
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('site.extraMinutes')}</span>
              <input
                type="number"
                min={0}
                max={240}
                className="cl-input"
                value={extraMin}
                onChange={(e) => setExtraMin(Number(e.target.value) || 0)}
              />
            </label>
          </div>
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('roomEditor.instructions')}</span>
            <textarea
              className="cl-input"
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </label>
          <div className="cl-row" style={{ justifyContent: 'flex-end' }}>
            <button type="submit" className="cl-btn cl-btn-primary cl-btn-sm" disabled={saving}>
              {t('common.save')}
            </button>
          </div>
        </form>

        <SiteRoomItemsSection
          items={items}
          libraryItems={libraryItems}
          loading={loadingItems}
          onRemove={handleRemoveItem}
          onRestore={handleRestoreItem}
          onAdd={handleAddLibraryItem}
        />
      </div>
    </div>
  );
}
