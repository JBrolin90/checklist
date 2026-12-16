import { useState } from 'react';
import {
  groupChecklistItemsBySection,
  type ResolvedChecklistItemDto,
  type SiteItemOverrideDto,
  type TemplateItemDto,
} from '@checklist/shared';
import { useLocale } from '../../context/LocaleContext.js';

export interface SiteChecklistItemsListProps {
  baseItems: TemplateItemDto[];
  overrides: SiteItemOverrideDto[];
  resolvedItems?: ResolvedChecklistItemDto[];
  onToggleBaseItem: (baseItemId: string, excludedOverrideId?: string) => void;
  onSaveEdit: (overrideId: string, nextText: string) => Promise<void>;
  onDeleteOverride: (overrideId: string) => void;
}

type CombinedRow =
  | {
      kind: 'base';
      id: string;
      sectionName: string | null;
      sourceLanguage: string;
      sourceText: string;
      excludedOverrideId?: string;
    }
  | {
      kind: 'add';
      id: string;
      sectionName: string | null;
      sourceLanguage: string;
      sourceText: string;
    };

export function SiteChecklistItemsList({
  baseItems,
  overrides,
  resolvedItems = [],
  onToggleBaseItem,
  onSaveEdit,
  onDeleteOverride,
}: SiteChecklistItemsListProps) {
  const { t } = useLocale();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  const subtractByTarget = new Map(
    overrides
      .filter((o) => o.overrideType === 'subtract' && o.targetTemplateItemId)
      .map((o) => [o.targetTemplateItemId!, o.id]),
  );
  const addOverrides = overrides.filter((o) => o.overrideType === 'add');

  const combinedRows: CombinedRow[] = [
    ...baseItems.map((b) => ({
      kind: 'base' as const,
      id: b.id,
      sectionName: b.sectionName,
      sourceLanguage: b.sourceLanguage,
      sourceText: b.sourceText,
      excludedOverrideId: subtractByTarget.get(b.id),
    })),
    ...addOverrides.map((a) => ({
      kind: 'add' as const,
      id: a.id,
      sectionName: a.sectionName,
      sourceLanguage: a.sourceLanguage ?? 'sv',
      sourceText: a.sourceText ?? '',
    })),
  ];

  const grouped = groupChecklistItemsBySection(combinedRows);

  return (
    <div className="cl-stack">
      {resolvedItems.length > 0 && (
        <div className="cl-stack">
          {groupChecklistItemsBySection(resolvedItems).map((grp) => (
            <div key={`res-${grp.key}`} className="cl-section-group">
              {grp.title && (
                <div className="cl-section-header">
                  {grp.title} ({grp.totalCount} · {grp.estimatedMinutes} min)
                </div>
              )}
              <ul className="cl-list">
                {grp.items.map((item) => (
                  <li key={item.itemKey} className="cl-list-item cl-row-between">
                    <div className="cl-stack" style={{ gap: 2 }}>
                      <span>
                        <strong>[{item.sourceLanguage.toUpperCase()}]</strong> {item.sourceText}
                      </span>
                      {item.instructions && <span className="cl-muted">{item.instructions}</span>}
                      {item.prerequisites && (
                        <span className="cl-muted">{t('opsLead.prerequisites')}: {item.prerequisites}</span>
                      )}
                    </div>
                    <span className="cl-row">
                      {item.frequencyType && (
                        <span className="cl-badge">{t(`frequency.${item.frequencyType}`)}</span>
                      )}
                      {(item.estimatedMinutes ?? 0) > 0 && (
                        <span className="cl-badge">{item.estimatedMinutes} min</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {grouped.map((grp) => (
        <div key={grp.key} className="cl-section-group">
          {grp.title && <div className="cl-section-header">{grp.title}</div>}
          <ul className="cl-list">
            {grp.items.map((row) =>
              row.kind === 'base' ? (
                <li
                  key={`b-${row.id}`}
                  className={`cl-list-item cl-row-between ${row.excludedOverrideId ? 'cl-list-item-excluded' : ''}`}
                >
                  <span>
                    <strong>[{row.sourceLanguage.toUpperCase()}]</strong> {row.sourceText}
                    {row.excludedOverrideId && (
                      <span className="cl-badge" style={{ marginLeft: 8 }}>
                        {t('opsLead.excludedItem')}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    className="cl-btn cl-btn-sm"
                    onClick={() => onToggleBaseItem(row.id, row.excludedOverrideId)}
                  >
                    {row.excludedOverrideId
                      ? t('opsLead.restoreItem')
                      : t('opsLead.subtractItem')}
                  </button>
                </li>
              ) : (
                <li key={`a-${row.id}`} className="cl-list-item cl-row-between">
                  {editingId === row.id ? (
                    <div className="cl-row" style={{ flex: 1 }}>
                      <input
                        className="cl-input"
                        style={{ flex: 1 }}
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                      />
                      <button
                        type="button"
                        className="cl-btn cl-btn-sm cl-btn-primary"
                        onClick={() => {
                          void onSaveEdit(row.id, editingText).then(() => setEditingId(null));
                        }}
                      >
                        {t('common.save')}
                      </button>
                      <button
                        type="button"
                        className="cl-btn cl-btn-sm"
                        onClick={() => setEditingId(null)}
                      >
                        {t('common.cancel')}
                      </button>
                    </div>
                  ) : (
                    <>
                      <span>
                        <span className="cl-badge cl-badge-accent" style={{ marginRight: 8 }}>
                          + Custom
                        </span>
                        <strong>[{row.sourceLanguage.toUpperCase()}]</strong> {row.sourceText}
                      </span>
                      <div className="cl-row">
                        <button
                          type="button"
                          className="cl-btn cl-btn-sm"
                          onClick={() => {
                            setEditingId(row.id);
                            setEditingText(row.sourceText);
                          }}
                        >
                          {t('common.edit')}
                        </button>
                        <button
                          type="button"
                          className="cl-btn cl-btn-sm cl-btn-danger"
                          onClick={() => onDeleteOverride(row.id)}
                        >
                          {t('common.delete')}
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ),
            )}
          </ul>
        </div>
      ))}
    </div>
  );
}
