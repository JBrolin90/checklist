import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ROOM_CATEGORIES,
  type CatalogItemDto,
  type RoomBlockDto,
  type RoomBlockItemLinkDto,
  type RoomCategory,
} from '@checklist/shared';
import { catalogApi } from '../../../api/catalog-endpoints.js';
import { libraryApi } from '../../../api/library-endpoints.js';
import { useLocale } from '../../../context/LocaleContext.js';

export interface RoomTypesLibraryTabProps {
  roomBlocks: RoomBlockDto[];
  catalogItems: CatalogItemDto[];
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function RoomTypesLibraryTab({
  roomBlocks,
  catalogItems,
  onChanged,
  onError,
}: RoomTypesLibraryTabProps) {
  const { locale, t } = useLocale();
  const [selectedId, setSelectedId] = useState(roomBlocks[0]?.id ?? '');
  const [links, setLinks] = useState<RoomBlockItemLinkDto[]>([]);
  const [pickItemId, setPickItemId] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState<RoomCategory>('residential');
  const [newBaseMin, setNewBaseMin] = useState(5);

  const activeBlock = roomBlocks.find((b) => b.id === selectedId) ?? roomBlocks[0] ?? null;
  const itemById = new Map(catalogItems.map((i) => [i.id, i]));

  const loadLinks = useCallback(async () => {
    if (!activeBlock) {
      setLinks([]);
      return;
    }
    try {
      const res = await libraryApi.listRoomBlockItemLinks(activeBlock.id);
      setLinks(res.links);
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [activeBlock, onError, t]);

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  const persistLinks = async (next: RoomBlockItemLinkDto[]) => {
    if (!activeBlock) return;
    try {
      await libraryApi.setRoomBlockItemLinks(activeBlock.id, {
        links: next.map((l, idx) => ({
          itemId: l.itemId,
          sortOrder: (idx + 1) * 10,
          overrideEstimatedMinutes: l.overrideEstimatedMinutes,
          overrideFrequencyType: l.overrideFrequencyType,
          overrideInstructions: l.overrideInstructions,
          isActive: l.isActive,
        })),
      });
      await loadLinks();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleAddLinkedItem = async () => {
    if (!activeBlock || !pickItemId) return;
    if (links.some((l) => l.itemId === pickItemId)) return;
    const next: RoomBlockItemLinkDto[] = [
      ...links,
      {
        id: `tmp-${Date.now()}`,
        roomBlockId: activeBlock.id,
        itemId: pickItemId,
        sortOrder: (links.length + 1) * 10,
        overrideEstimatedMinutes: null,
        overrideFrequencyType: null,
        overrideCadenceInterval: null,
        overrideCadenceOffset: null,
        overrideCalendarUnit: null,
        overrideInstructions: null,
        isActive: true,
      },
    ];
    setPickItemId('');
    await persistLinks(next);
  };

  const handleCreateRoom = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await catalogApi.createRoomBlock({
        code: newCode.trim(),
        name: newName.trim(),
        category: newCat,
        baseMinutes: newBaseMin,
        sourceLanguage: locale,
      });
      setNewCode('');
      setNewName('');
      setShowCreate(false);
      await onChanged();
      setSelectedId(res.roomBlock.id);
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const linkedIds = new Set(links.map((l) => l.itemId));
  const availableToAdd = catalogItems.filter((i) => !linkedIds.has(i.id) && i.isActive);

  return (
    <div className="cl-master-detail">
      <div className="cl-card cl-tree-sidebar">
        <div className="cl-row-between">
          <strong>{t('library.roomTypes')}</strong>
          <button type="button" className="cl-btn cl-btn-sm cl-btn-primary" onClick={() => setShowCreate(true)}>
            + {t('library.newRoomType')}
          </button>
        </div>
        {ROOM_CATEGORIES.map((cat) => {
          const group = roomBlocks.filter((b) => b.category === cat);
          if (group.length === 0) return null;
          return (
            <div key={cat}>
              <div className="cl-tree-group-title">{t(`roomCategory.${cat}`)}</div>
              {group.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`cl-tree-item ${activeBlock?.id === b.id ? 'cl-tree-item-active' : ''}`}
                  onClick={() => setSelectedId(b.id)}
                >
                  <span>{b.translatedName ?? b.name}</span>
                  <span className="cl-badge">{b.items?.length ?? 0}</span>
                </button>
              ))}
            </div>
          );
        })}
      </div>

      {activeBlock && (
        <div className="cl-card cl-stack">
          <div className="cl-row-between">
            <div>
              <h3 style={{ margin: 0 }}>{activeBlock.translatedName ?? activeBlock.name}</h3>
              <span className="cl-muted">
                {t(`roomCategory.${activeBlock.category}`)} · +{activeBlock.baseMinutes} min base
              </span>
            </div>
          </div>

          <div className="cl-row">
            <select className="cl-select" value={pickItemId} onChange={(e) => setPickItemId(e.target.value)} style={{ flex: 1 }}>
              <option value="">{t('library.addFromLibrary')}...</option>
              {availableToAdd.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.translatedText ?? i.sourceText} ({i.estimatedMinutes} min)
                </option>
              ))}
            </select>
            <button type="button" className="cl-btn cl-btn-primary" disabled={!pickItemId} onClick={() => void handleAddLinkedItem()}>
              + {t('common.save')}
            </button>
          </div>

          <ul className="cl-list">
            {links.map((link) => {
              const item = itemById.get(link.itemId);
              if (!item) return null;
              const effMin = link.overrideEstimatedMinutes ?? item.estimatedMinutes;
              return (
                <li key={link.itemId} className="cl-list-item cl-row-between">
                  <div className="cl-stack" style={{ gap: 2 }}>
                    <strong>{item.translatedText ?? item.sourceText}</strong>
                    <span className="cl-muted">
                      {t(`frequency.${link.overrideFrequencyType ?? item.frequencyType}`)} · {effMin} min
                      {link.overrideEstimatedMinutes !== null ? ' (room override)' : ''}
                    </span>
                  </div>
                  <div className="cl-row">
                    <input
                      type="number"
                      className="cl-input"
                      style={{ width: 72 }}
                      min={0}
                      max={480}
                      value={link.overrideEstimatedMinutes ?? ''}
                      placeholder={`${item.estimatedMinutes}m`}
                      onChange={(e) => {
                        const val = e.target.value === '' ? null : Number(e.target.value);
                        setLinks((prev) =>
                          prev.map((p) => (p.itemId === link.itemId ? { ...p, overrideEstimatedMinutes: val } : p)),
                        );
                      }}
                      onBlur={() => void persistLinks(links)}
                      title="Override min for this room"
                    />
                    <button
                      type="button"
                      className="cl-btn cl-btn-sm cl-btn-danger"
                      onClick={() => void persistLinks(links.filter((l) => l.itemId !== link.itemId))}
                    >
                      ×
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {showCreate && (
        <div className="cl-modal-backdrop" onClick={() => setShowCreate(false)}>
          <form className="cl-card cl-modal-card cl-stack" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void handleCreateRoom(e)}>
            <h3 style={{ margin: 0 }}>{t('library.newRoomType')}</h3>
            <input className="cl-input cl-mono" placeholder="code (e.g. balkong)" required value={newCode} onChange={(e) => setNewCode(e.target.value)} />
            <input className="cl-input" placeholder={t('opsLead.roomName')} required value={newName} onChange={(e) => setNewName(e.target.value)} />
            <select className="cl-select" value={newCat} onChange={(e) => setNewCat(e.target.value as RoomCategory)}>
              {ROOM_CATEGORIES.map((c) => <option key={c} value={c}>{t(`roomCategory.${c}`)}</option>)}
            </select>
            <input type="number" className="cl-input" min={0} max={240} value={newBaseMin} onChange={(e) => setNewBaseMin(Number(e.target.value))} />
            <div className="cl-row">
              <button type="submit" className="cl-btn cl-btn-primary">{t('common.save')}</button>
              <button type="button" className="cl-btn" onClick={() => setShowCreate(false)}>{t('common.cancel')}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
