import { groupChecklistItemsBySection, type JobChecklistItemDto, type SupportedLocale } from '@checklist/shared';
import { useLocale } from '../context/LocaleContext.js';

export interface ChecklistSectionListProps {
  items: JobChecklistItemDto[];
  locale: SupportedLocale;
  editable?: boolean;
  onToggle?: (itemId: string, nextCompleted: boolean) => void;
}

export function ChecklistSectionList({
  items,
  locale,
  editable = false,
  onToggle,
}: ChecklistSectionListProps) {
  const { t } = useLocale();
  const groups = groupChecklistItemsBySection(items);

  return (
    <div className="cl-stack">
      {groups.map((group) => (
        <div key={group.key} className="cl-section-group">
          {group.title && <div className="cl-section-header">{group.title}</div>}
          {group.items.map((item) =>
            editable ? (
              <label key={item.id} className="cl-check-row">
                <input
                  type="checkbox"
                  checked={item.isCompleted}
                  onChange={(e) => onToggle?.(item.id, e.target.checked)}
                />
                <div className="cl-stack" style={{ gap: 'var(--cl-space-1)', flex: 1 }}>
                  <span
                    style={{
                      textDecoration: item.isCompleted ? 'line-through' : 'none',
                      color: item.isCompleted
                        ? 'var(--cl-color-text-muted)'
                        : 'var(--cl-color-text-primary)',
                    }}
                  >
                    {item.translatedText ?? item.sourceText}
                  </span>
                  {item.translated === false && item.sourceLanguage !== locale && (
                    <span className="cl-muted">{t('customer.untranslatedIndicator')}</span>
                  )}
                </div>
              </label>
            ) : (
              <div key={item.id} className="cl-list-item cl-row-between">
                <span>{item.translatedText ?? item.sourceText}</span>
                <span>{item.isCompleted ? '✓' : '○'}</span>
              </div>
            ),
          )}
        </div>
      ))}
    </div>
  );
}
