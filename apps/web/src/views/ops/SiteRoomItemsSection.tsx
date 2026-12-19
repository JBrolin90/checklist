import { useMemo, useState } from 'react';
import type { CatalogItemDto, SiteRoomItemDto } from '@checklist/shared';
import { useLocale } from '../../context/LocaleContext.js';

export interface SiteRoomItemsSectionProps {
  items: SiteRoomItemDto[];
  libraryItems: CatalogItemDto[];
  loading: boolean;
  onRemove: (item: SiteRoomItemDto) => Promise<void>;
  onRestore: (itemId: string) => Promise<void>;
  onAdd: (itemId: string) => Promise<void>;
}

export function SiteRoomItemsSection({
  items,
  libraryItems,
  loading,
  onRemove,
  onRestore,
  onAdd,
}: SiteRoomItemsSectionProps) {
  const { t } = useLocale();
  const [search, setSearch] = useState('');

  const presentItemIds = useMemo(
    () => new Set(items.filter((i) => !i.excluded).map((i) => i.itemId)),
    [items],
  );
  const excludedIds = useMemo(
    () => new Set(items.filter((i) => i.excluded).map((i) => i.itemId)),
    [items],
  );

  const matchingLibraryItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return libraryItems
      .filter((i) => !presentItemIds.has(i.id))
      .filter((i) => `${i.translatedText ?? ''} ${i.sourceText} ${i.code}`.toLowerCase().includes(q))
      .slice(0, 12);
  }, [libraryItems, presentItemIds, search]);

  const originBadge = (item: SiteRoomItemDto) => {
    if (item.origin === 'added') {
      return <span className="cl-badge cl-badge-accent">{t('roomEditor.originAdded')}</span>;
    }
    if (item.origin === 'inherited') {
      return (
        <span className="cl-badge">
          {t('roomEditor.originInherited')}
          {item.sourceRoomBlockName ? `: ${item.sourceRoomBlockName}` : ''}
        </span>
      );
    }
    return <span className="cl-badge">{t('roomEditor.originDefault')}</span>;
  };

  return (
    <div className="cl-list-item cl-stack" style={{ gap: 10 }}>
      <div className="cl-row-between">
        <strong>{t('roomEditor.itemsHeading')} ({presentItemIds.size})</strong>
        {loading && <span className="cl-muted">{t('common.loading')}</span>}
      </div>

      {items.length === 0 && !loading ? (
        <div className="cl-muted">{t('roomEditor.noItems')}</div>
      ) : (
        <ul className="cl-list">
          {items.map((item) => (
            <li
              key={item.itemId}
              className="cl-list-item cl-row-between"
              style={{ gap: 8, flexWrap: 'wrap', opacity: item.excluded ? 0.65 : 1 }}
            >
              <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap', flex: 1, minWidth: 180 }}>
                <span style={{ textDecoration: item.excluded ? 'line-through' : 'none' }}>
                  {item.translatedText}
                </span>
                {originBadge(item)}
                {item.excluded && <span className="cl-badge">{t('roomEditor.excluded')}</span>}
              </div>
              {item.excluded ? (
                <button type="button" className="cl-btn cl-btn-sm" onClick={() => void onRestore(item.itemId)}>
                  {t('roomEditor.restore')}
                </button>
              ) : (
                <button type="button" className="cl-btn cl-btn-sm cl-btn-danger" onClick={() => void onRemove(item)}>
                  {t('roomEditor.remove')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="cl-stack" style={{ gap: 6 }}>
        <input
          className="cl-input"
          placeholder={t('roomEditor.addItemPlaceholder')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {matchingLibraryItems.length > 0 && (
          <ul className="cl-list">
            {matchingLibraryItems.map((libItem) => (
              <li key={libItem.id} className="cl-list-item cl-row-between" style={{ gap: 8 }}>
                <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <span>{libItem.translatedText ?? libItem.sourceText}</span>
                  <span className="cl-mono cl-muted">{libItem.code}</span>
                </div>
                <button
                  type="button"
                  className="cl-btn cl-btn-sm cl-btn-primary"
                  onClick={() =>
                    excludedIds.has(libItem.id) ? void onRestore(libItem.id) : void onAdd(libItem.id)
                  }
                >
                  {t('roomEditor.addItemBtn')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
