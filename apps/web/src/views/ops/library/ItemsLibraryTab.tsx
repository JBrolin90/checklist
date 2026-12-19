import { useState } from 'react';
import type { CatalogItemDto, RoomBlockDto } from '@checklist/shared';
import { useLocale } from '../../../context/LocaleContext.js';
import { ItemEditorModal } from './ItemEditorModal.js';
import { ItemSanitizeModal } from './ItemSanitizeModal.js';

export interface ItemsLibraryTabProps {
  items: CatalogItemDto[];
  roomBlocks: RoomBlockDto[];
  translateProgress: { done: number; total: number } | null;
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function ItemsLibraryTab({
  items,
  roomBlocks,
  translateProgress,
  onChanged,
  onError,
}: ItemsLibraryTabProps) {
  const { t } = useLocale();
  const [filter, setFilter] = useState<'all' | 'linked' | 'unlinked'>('all');
  const [search, setSearch] = useState('');
  const [editorTarget, setEditorTarget] = useState<'new' | CatalogItemDto | null>(null);
  const [showSanitize, setShowSanitize] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const activeItems = items.filter((i) => i.isActive);
  const linkedCount = activeItems.filter((i) => (i.linkedRoomBlockIds ?? []).length > 0).length;
  const unlinkedCount = activeItems.length - linkedCount;

  const visible = activeItems.filter((item) => {
    const isLinked = (item.linkedRoomBlockIds ?? []).length > 0;
    if (filter === 'linked' && !isLinked) return false;
    if (filter === 'unlinked' && isLinked) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      (item.translatedText ?? item.sourceText).toLowerCase().includes(q) ||
      item.sourceText.toLowerCase().includes(q) ||
      item.code.toLowerCase().includes(q)
    );
  });

  return (
    <div className="cl-card cl-stack">
      <div className="cl-row-between">
        <div className="cl-row">
          <input
            className="cl-input"
            placeholder={t('common.search')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 220 }}
          />
          <select
            className="cl-select"
            style={{ width: 'auto' }}
            value={filter}
            onChange={(e) => setFilter(e.target.value as 'all' | 'linked' | 'unlinked')}
          >
            <option value="all">All ({activeItems.length})</option>
            <option value="linked">
              {t('library.inBuildingBlocks')} ({linkedCount})
            </option>
            <option value="unlinked">
              {t('library.notInBuildingBlock')} ({unlinkedCount})
            </option>
          </select>
        </div>
        <div className="cl-row">
          <button type="button" className="cl-btn" onClick={() => setShowSanitize(true)}>
            {t('library.sanitizeItems')}
          </button>
          <button type="button" className="cl-btn cl-btn-primary" onClick={() => setEditorTarget('new')}>
            + {t('library.newItem')}
          </button>
        </div>
      </div>

      {translateProgress && (
        <div className="cl-banner-info cl-stack" style={{ gap: 6 }} role="status" aria-live="polite">
          <span>
            {t('library.translatingProgress')}: {translateProgress.done} / {translateProgress.total}
          </span>
          <progress
            value={translateProgress.done}
            max={translateProgress.total}
            style={{ width: '100%', accentColor: 'var(--cl-color-accent-primary)' }}
          />
        </div>
      )}

      {statusMsg && <div className="cl-banner-info">{statusMsg}</div>}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(180px, 280px) 1fr auto',
          gap: 'var(--cl-space-3)',
          padding: '0 var(--cl-space-3)',
          alignItems: 'center',
        }}
      >
        <span className="cl-label">{t('library.colId')}</span>
        <span className="cl-label">{t('library.colItem')}</span>
        <span className="cl-label">{t('library.colActions')}</span>
      </div>

      <ul className="cl-list">
        {visible.map((item) => (
          <li
            key={item.id}
            className="cl-list-item"
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(180px, 280px) 1fr auto',
              gap: 'var(--cl-space-3)',
              alignItems: 'center',
            }}
          >
            <span className="cl-mono cl-muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {item.code}
            </span>
            <strong>{item.translatedText ?? item.sourceText}</strong>
            <button
              type="button"
              className="cl-btn cl-btn-sm"
              onClick={() => setEditorTarget(item)}
            >
              {t('common.edit')}
            </button>
          </li>
        ))}
      </ul>

      {editorTarget !== null && (
        <ItemEditorModal
          item={editorTarget === 'new' ? null : editorTarget}
          roomBlocks={roomBlocks}
          onClose={() => setEditorTarget(null)}
          onSaved={onChanged}
          onError={onError}
        />
      )}

      {showSanitize && (
        <ItemSanitizeModal
          onClose={() => setShowSanitize(false)}
          onApplied={async (summary) => {
            setStatusMsg(summary);
            await onChanged();
          }}
          onError={onError}
        />
      )}
    </div>
  );
}
