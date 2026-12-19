import { useCallback, useEffect, useState } from 'react';
import {
  ROOM_CATEGORIES,
  type CatalogItemDto,
  type InheritedRoomBlockItemLinkDto,
  type RoomBlockDto,
  type RoomBlockItemLinkDto,
} from '@checklist/shared';
import { libraryApi } from '../../../api/library-endpoints.js';
import { useLocale } from '../../../context/LocaleContext.js';
import { RoomTypeEditorModal } from './RoomTypeEditorModal.js';
import { RoomTypeItemList } from './RoomTypeItemList.js';
import { LibraryEntitySanitizeModal } from './LibraryEntitySanitizeModal.js';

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
  const { t } = useLocale();
  const activeBlocks = roomBlocks.filter((b) => b.isActive);
  const [selectedId, setSelectedId] = useState(activeBlocks[0]?.id ?? '');
  const [links, setLinks] = useState<RoomBlockItemLinkDto[]>([]);
  const [inheritedLinks, setInheritedLinks] = useState<InheritedRoomBlockItemLinkDto[]>([]);
  const [pickItemId, setPickItemId] = useState('');
  const [addSearch, setAddSearch] = useState('');
  const [editorTarget, setEditorTarget] = useState<'new' | RoomBlockDto | null>(null);
  const [showSanitize, setShowSanitize] = useState(false);

  const activeBlock = activeBlocks.find((b) => b.id === selectedId) ?? activeBlocks[0] ?? null;
  const itemById = new Map(catalogItems.map((i) => [i.id, i]));
  const blockNameById = new Map(activeBlocks.map((b) => [b.id, b.translatedName ?? b.name]));

  const loadLinks = useCallback(async () => {
    if (!activeBlock) {
      setLinks([]);
      setInheritedLinks([]);
      return;
    }
    try {
      const res = await libraryApi.listRoomBlockItemLinks(activeBlock.id);
      setLinks(res.links);
      setInheritedLinks(res.inheritedLinks ?? []);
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
      await Promise.all([loadLinks(), onChanged()]);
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
    setAddSearch('');
    await persistLinks(next);
  };

  const linkedIds = new Set(links.map((l) => l.itemId));
  const searchTerm = addSearch.trim().toLowerCase();
  const availableToAdd = catalogItems
    .filter((i) => i.isActive && !linkedIds.has(i.id))
    .filter((i) => {
      if (!searchTerm) return true;
      return (
        (i.translatedText ?? i.sourceText).toLowerCase().includes(searchTerm) ||
        i.sourceText.toLowerCase().includes(searchTerm) ||
        i.code.toLowerCase().includes(searchTerm)
      );
    })
    .sort((a, b) =>
      (a.translatedText ?? a.sourceText).localeCompare(b.translatedText ?? b.sourceText),
    );

  const visibleLinks = links.filter((l) => l.isActive && itemById.get(l.itemId)?.isActive);
  const visibleInherited = inheritedLinks.filter((l) => itemById.get(l.itemId)?.isActive);
  const itemsTotalMin = [...visibleLinks, ...visibleInherited].reduce((sum, l) => {
    const item = itemById.get(l.itemId);
    if (!item) return sum;
    return sum + (l.overrideEstimatedMinutes ?? item.estimatedMinutes);
  }, 0);

  return (
    <div className="cl-master-detail">
      <div className="cl-card cl-tree-sidebar">
        <div className="cl-row-between">
          <strong>{t('library.roomTypes')}</strong>
          <div className="cl-row" style={{ gap: 4 }}>
            <button
              type="button"
              className="cl-btn cl-btn-sm"
              onClick={() => setShowSanitize(true)}
            >
              {t('library.sanitizeShort')}
            </button>
            <button
              type="button"
              className="cl-btn cl-btn-sm cl-btn-primary"
              onClick={() => setEditorTarget('new')}
            >
              +
            </button>
          </div>
        </div>
        {ROOM_CATEGORIES.map((cat) => {
          const group = activeBlocks.filter((b) => b.category === cat);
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
                  <span className="cl-badge">{b.linkedItemCount ?? 0}</span>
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
              <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0 }}>{activeBlock.translatedName ?? activeBlock.name}</h3>
                <span className="cl-mono cl-muted">{activeBlock.code}</span>
                {activeBlock.parentRoomBlockId && (
                  <span className="cl-badge">
                    {t('library.inheritsFrom')}:{' '}
                    {blockNameById.get(activeBlock.parentRoomBlockId) ?? activeBlock.parentRoomBlockId.slice(0, 6)}
                  </span>
                )}
              </div>
              <span className="cl-muted">
                {t(`roomCategory.${activeBlock.category}`)} · {activeBlock.baseMinutes} min base +{' '}
                {itemsTotalMin} min items = {activeBlock.baseMinutes + itemsTotalMin} min{' '}
                {t('library.roomTotalMin')}
              </span>
            </div>
            <button
              type="button"
              className="cl-btn cl-btn-sm"
              onClick={() => setEditorTarget(activeBlock)}
            >
              {t('common.edit')}
            </button>
          </div>

          <div className="cl-row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <input
              className="cl-input"
              style={{ width: 200 }}
              placeholder={t('library.searchItemsToAdd')}
              value={addSearch}
              onChange={(e) => setAddSearch(e.target.value)}
            />
            <select
              className="cl-select"
              value={pickItemId}
              onChange={(e) => setPickItemId(e.target.value)}
              style={{ flex: 1, minWidth: 220 }}
            >
              <option value="">
                {t('library.addFromLibrary')} ({availableToAdd.length})...
              </option>
              {availableToAdd.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.translatedText ?? i.sourceText} [{i.code}] ({i.estimatedMinutes} min)
                </option>
              ))}
            </select>
            <button
              type="button"
              className="cl-btn cl-btn-primary"
              disabled={!pickItemId}
              onClick={() => void handleAddLinkedItem()}
            >
              + {t('common.save')}
            </button>
          </div>

          <RoomTypeItemList
            links={visibleLinks}
            inheritedLinks={visibleInherited}
            allLinks={links}
            itemById={itemById}
            blockNameById={blockNameById}
            onChangeLinks={setLinks}
            onPersistLinks={persistLinks}
          />
        </div>
      )}

      {editorTarget !== null && (
        <RoomTypeEditorModal
          block={editorTarget === 'new' ? null : editorTarget}
          allBlocks={activeBlocks}
          onClose={() => setEditorTarget(null)}
          onSaved={async (nextId) => {
            await onChanged();
            if (nextId !== undefined) setSelectedId(nextId);
          }}
          onError={onError}
        />
      )}

      {showSanitize && (
        <LibraryEntitySanitizeModal
          scope="room_types"
          onClose={() => setShowSanitize(false)}
          onApplied={async () => {
            await onChanged();
          }}
          onError={onError}
        />
      )}
    </div>
  );
}
