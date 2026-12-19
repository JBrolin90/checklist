import { useState } from 'react';
import type { CatalogItemDto } from '@checklist/shared';
import { useLocale } from '../../../context/LocaleContext.js';
import { ItemEditorModal } from './ItemEditorModal.js';
import { ItemSanitizeModal } from './ItemSanitizeModal.js';

export interface ItemsLibraryTabProps {
  items: CatalogItemDto[];
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function ItemsLibraryTab({ items, onChanged, onError }: ItemsLibraryTabProps) {
  const { t } = useLocale();
  const [filter, setFilter] = useState<'all' | 'bookable' | 'standard'>('all');
  const [search, setSearch] = useState('');
  const [editorTarget, setEditorTarget] = useState<'new' | CatalogItemDto | null>(null);
  const [showSanitize, setShowSanitize] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const visible = items.filter((item) => {
    if (!item.isActive) return false;
    if (filter === 'bookable' && !item.customerBookable) return false;
    if (filter === 'standard' && item.customerBookable) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      (item.translatedText ?? item.sourceText).toLowerCase().includes(q) ||
      item.sourceText.toLowerCase().includes(q) ||
      item.code.toLowerCase().includes(q)
    );
  });

  const activeCount = items.filter((i) => i.isActive).length;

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
            onChange={(e) => setFilter(e.target.value as 'all' | 'bookable' | 'standard')}
          >
            <option value="all">All ({activeCount})</option>
            <option value="bookable">{t('library.customerBookable')}</option>
            <option value="standard">Standard Tasks</option>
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

      {statusMsg && <div className="cl-banner-info">{statusMsg}</div>}

      <ul className="cl-list">
        {visible.map((item) => (
          <li key={item.id} className="cl-list-item cl-row-between">
            <div className="cl-row" style={{ gap: 'var(--cl-space-3)', minWidth: 0 }}>
              <span className="cl-mono cl-muted">{item.code}</span>
              <strong>{item.translatedText ?? item.sourceText}</strong>
            </div>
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
