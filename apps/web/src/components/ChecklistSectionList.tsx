import { useState } from 'react';
import {
  formatFloorLabel,
  formatRoomWithFloor,
  groupChecklistItemsBySection,
  hasMultipleFloors,
  type JobChecklistItemDto,
  type SupportedLocale,
} from '@checklist/shared';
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
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const groups = groupChecklistItemsBySection(items);
  const showFloorHeaders = hasMultipleFloors(groups);
  let lastFloor: number | null = null;

  const toggleGroup = (key: string) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="cl-stack">
      {groups.map((group) => {
        const isCollapsed = Boolean(collapsed[group.key]);
        const renderFloorHeader =
          showFloorHeaders && group.floor !== null && group.floor !== lastFloor;
        if (group.floor !== null) lastFloor = group.floor;
        const headerLabel =
          group.title && !showFloorHeaders && group.floor !== null
            ? formatRoomWithFloor(group.title, group.floor, locale)
            : group.title;
        return (
          <div key={group.key} className="cl-stack" style={{ gap: 'var(--cl-space-1)' }}>
            {renderFloorHeader && group.floor !== null && (
              <div className="cl-muted" style={{ fontWeight: 600, paddingTop: 'var(--cl-space-2)' }}>
                {formatFloorLabel(group.floor, locale)}
              </div>
            )}
            <div className="cl-section-group">
            {headerLabel && (
              <button
                type="button"
                className="cl-section-header cl-row-between"
                style={{ background: 'transparent', borderTop: 'none', borderLeft: 'none', borderRight: 'none', cursor: 'pointer', width: '100%' }}
                onClick={() => toggleGroup(group.key)}
              >
                <span>
                  {isCollapsed ? '▸ ' : '▾ '}
                  {headerLabel}
                </span>
                <span className="cl-row">
                  <span className="cl-badge">
                    {group.completedCount}/{group.totalCount}
                  </span>
                  {group.estimatedMinutes > 0 && (
                    <span className="cl-badge">{group.estimatedMinutes} min</span>
                  )}
                </span>
              </button>
            )}

            {!isCollapsed &&
              group.items.map((item) => {
                const displayInstr = item.translatedInstructions ?? item.instructions;
                const displayPrereq = item.translatedPrerequisites ?? item.prerequisites;
                const showFreqBadge =
                  item.frequencyType && item.frequencyType !== 'every_visit';

                return editable ? (
                  <label key={item.id} className="cl-check-row">
                    <input
                      type="checkbox"
                      checked={item.isCompleted}
                      onChange={(e) => onToggle?.(item.id, e.target.checked)}
                    />
                    <div className="cl-stack" style={{ gap: 'var(--cl-space-1)', flex: 1 }}>
                      <div className="cl-row-between">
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
                        <span className="cl-row">
                          {showFreqBadge && (
                            <span className="cl-badge">{t(`frequency.${item.frequencyType!}`)}</span>
                          )}
                          {(item.estimatedMinutes ?? 0) > 0 && (
                            <span className="cl-badge">{item.estimatedMinutes}m</span>
                          )}
                        </span>
                      </div>
                      {displayInstr && <span className="cl-muted">{displayInstr}</span>}
                      {displayPrereq && (
                        <span className="cl-muted">
                          {t('opsLead.prerequisites')}: {displayPrereq}
                        </span>
                      )}
                      {item.translated === false && item.sourceLanguage !== locale && (
                        <span className="cl-muted">{t('customer.untranslatedIndicator')}</span>
                      )}
                    </div>
                  </label>
                ) : (
                  <div key={item.id} className="cl-list-item cl-row-between">
                    <div className="cl-stack" style={{ gap: 2 }}>
                      <span>{item.translatedText ?? item.sourceText}</span>
                      {displayInstr && <span className="cl-muted">{displayInstr}</span>}
                      {displayPrereq && (
                        <span className="cl-muted">
                          {t('opsLead.prerequisites')}: {displayPrereq}
                        </span>
                      )}
                    </div>
                    <span className="cl-row">
                      {showFreqBadge && (
                        <span className="cl-badge">{t(`frequency.${item.frequencyType!}`)}</span>
                      )}
                      <span>{item.isCompleted ? '✓' : '○'}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
