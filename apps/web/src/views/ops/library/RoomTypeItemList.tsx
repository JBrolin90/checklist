import type {
  CatalogItemDto,
  InheritedRoomBlockItemLinkDto,
  RoomBlockItemLinkDto,
} from '@checklist/shared';
import { useLocale } from '../../../context/LocaleContext.js';

const GRID_COLS = 'minmax(140px, 210px) 1fr minmax(110px, 140px) 104px auto';

export interface RoomTypeItemListProps {
  links: RoomBlockItemLinkDto[];
  inheritedLinks: InheritedRoomBlockItemLinkDto[];
  allLinks: RoomBlockItemLinkDto[];
  itemById: Map<string, CatalogItemDto>;
  blockNameById: Map<string, string>;
  onChangeLinks: (next: RoomBlockItemLinkDto[]) => void;
  onPersistLinks: (next: RoomBlockItemLinkDto[]) => Promise<void>;
}

export function RoomTypeItemList({
  links,
  inheritedLinks,
  allLinks,
  itemById,
  blockNameById,
  onChangeLinks,
  onPersistLinks,
}: RoomTypeItemListProps) {
  const { t } = useLocale();

  return (
    <>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: GRID_COLS,
          gap: 'var(--cl-space-2)',
          padding: '0 var(--cl-space-3)',
          alignItems: 'center',
        }}
      >
        <span className="cl-label">{t('library.colId')}</span>
        <span className="cl-label">{t('library.colItem')}</span>
        <span className="cl-label">{t('library.colCadence')}</span>
        <span className="cl-label">{t('library.colMinutes')}</span>
        <span className="cl-label">{t('library.colActions')}</span>
      </div>

      {links.length === 0 && inheritedLinks.length === 0 ? (
        <div className="cl-muted">{t('library.noItemsInRoom')}</div>
      ) : (
        <ul className="cl-list">
          {links.map((link) => {
            const item = itemById.get(link.itemId);
            if (!item) return null;
            return (
              <li
                key={link.itemId}
                className="cl-list-item"
                style={{
                  display: 'grid',
                  gridTemplateColumns: GRID_COLS,
                  gap: 'var(--cl-space-2)',
                  alignItems: 'center',
                }}
              >
                <span
                  className="cl-mono cl-muted"
                  style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}
                >
                  {item.code}
                </span>
                <strong>{item.translatedText ?? item.sourceText}</strong>
                <span className="cl-muted">
                  {t(`frequency.${link.overrideFrequencyType ?? item.frequencyType}`)}
                </span>
                <input
                  type="number"
                  className="cl-input"
                  style={{ width: 84 }}
                  min={0}
                  max={480}
                  value={link.overrideEstimatedMinutes ?? ''}
                  placeholder={`${item.estimatedMinutes}m`}
                  onChange={(e) => {
                    const val = e.target.value === '' ? null : Number(e.target.value);
                    onChangeLinks(
                      allLinks.map((p) =>
                        p.itemId === link.itemId ? { ...p, overrideEstimatedMinutes: val } : p,
                      ),
                    );
                  }}
                  onBlur={() => void onPersistLinks(allLinks)}
                  title={`Default: ${item.estimatedMinutes} min`}
                />
                <button
                  type="button"
                  className="cl-btn cl-btn-sm cl-btn-danger"
                  title={t('library.removeFromRoom')}
                  onClick={() =>
                    void onPersistLinks(allLinks.filter((l) => l.itemId !== link.itemId))
                  }
                >
                  ×
                </button>
              </li>
            );
          })}
          {inheritedLinks.map((link) => {
            const item = itemById.get(link.itemId);
            if (!item) return null;
            const srcLabel = blockNameById.get(link.sourceRoomBlockId) ?? link.sourceRoomBlockName;
            return (
              <li
                key={`inh-${link.itemId}`}
                className="cl-list-item"
                style={{
                  display: 'grid',
                  gridTemplateColumns: GRID_COLS,
                  gap: 'var(--cl-space-2)',
                  alignItems: 'center',
                  opacity: 0.85,
                }}
              >
                <span
                  className="cl-mono cl-muted"
                  style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}
                >
                  {item.code}
                </span>
                <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <span>{item.translatedText ?? item.sourceText}</span>
                  <span className="cl-badge">
                    {t('library.inheritedBadge')}: {srcLabel}
                  </span>
                </div>
                <span className="cl-muted">
                  {t(`frequency.${link.overrideFrequencyType ?? item.frequencyType}`)}
                </span>
                <span className="cl-muted">
                  {link.overrideEstimatedMinutes ?? item.estimatedMinutes} min
                </span>
                <span className="cl-muted">—</span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
