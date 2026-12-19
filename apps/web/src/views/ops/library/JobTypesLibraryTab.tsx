import { useState } from 'react';
import { formatSekFromOre, type JobTypeDto, type RoomCategory } from '@checklist/shared';
import { libraryApi } from '../../../api/library-endpoints.js';
import { useLocale } from '../../../context/LocaleContext.js';
import { JobTypeEditorModal } from './JobTypeEditorModal.js';
import { LibraryEntitySanitizeModal } from './LibraryEntitySanitizeModal.js';

export interface JobTypesLibraryTabProps {
  jobTypes: JobTypeDto[];
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

const GRID_COLS = '160px minmax(200px, 1fr) 120px 160px 64px 160px';

export function JobTypesLibraryTab({ jobTypes, onChanged, onError }: JobTypesLibraryTabProps) {
  const { t } = useLocale();
  const [showHidden, setShowHidden] = useState(false);
  const [editing, setEditing] = useState<JobTypeDto | 'new' | null>(null);
  const [showSanitize, setShowSanitize] = useState(false);

  const byId = new Map(jobTypes.map((jt) => [jt.id, jt]));
  const visible = showHidden ? jobTypes : jobTypes.filter((jt) => jt.isActive);
  const hiddenCount = jobTypes.filter((j) => !j.isActive).length;

  const resolveInheritedHourly = (jt: JobTypeDto): { ore: number | null; inherited: boolean } => {
    if (jt.defaultHourlyRateOre != null) return { ore: jt.defaultHourlyRateOre, inherited: false };
    let cursor = jt.parentJobTypeId ? byId.get(jt.parentJobTypeId) : undefined;
    const seen = new Set<string>([jt.id]);
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      if (cursor.defaultHourlyRateOre != null) {
        return { ore: cursor.defaultHourlyRateOre, inherited: true };
      }
      cursor = cursor.parentJobTypeId ? byId.get(cursor.parentJobTypeId) : undefined;
    }
    return { ore: null, inherited: false };
  };

  const handleToggleActive = async (jt: JobTypeDto) => {
    try {
      await libraryApi.updateJobType(jt.id, { isActive: !jt.isActive });
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <div className="cl-card cl-stack">
      <div className="cl-row-between">
        <label className="cl-row cl-muted" style={{ gap: 6 }}>
          <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
          <span>{t('jobType.showHidden', { count: hiddenCount })}</span>
        </label>
        <div className="cl-row">
          <button type="button" className="cl-btn" onClick={() => setShowSanitize(true)}>
            {t('library.sanitizeShort')}
          </button>
          <button type="button" className="cl-btn cl-btn-primary" onClick={() => setEditing('new')}>
            + {t('library.newJobType')}
          </button>
        </div>
      </div>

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
        <span className="cl-label">{t('jobType.colJobType')}</span>
        <span className="cl-label">{t('jobType.colCategory')}</span>
        <span className="cl-label">{t('jobType.colPricing')}</span>
        <span className="cl-label">{t('jobType.colRut')}</span>
        <span className="cl-label" style={{ textAlign: 'right' }}>{t('library.colActions')}</span>
      </div>

      <ul className="cl-list">
        {visible.map((jt) => {
          const parent = jt.parentJobTypeId ? byId.get(jt.parentJobTypeId) : undefined;
          const hourly = resolveInheritedHourly(jt);
          const aliases = jt.aliases ?? [];
          const cat = (jt.category ?? parent?.category ?? null) as RoomCategory | null;
          return (
            <li
              key={jt.id}
              className={`cl-list-item ${jt.isActive ? '' : 'cl-list-item-excluded'}`}
              style={{
                display: 'grid',
                gridTemplateColumns: GRID_COLS,
                gap: 'var(--cl-space-2)',
                alignItems: 'center',
              }}
            >
              <span className="cl-mono cl-muted">{jt.code}</span>
              <div className="cl-stack" style={{ gap: 3 }}>
                <div className="cl-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <strong>{jt.translatedName ?? jt.name}</strong>
                  {parent && (
                    <span className="cl-badge" title={t('jobType.inheritsTitle', { name: parent.name })}>
                      ↳ {parent.translatedName ?? parent.name}
                    </span>
                  )}
                </div>
                {aliases.length > 0 && (
                  <div className="cl-row" style={{ gap: 4, flexWrap: 'wrap' }}>
                    <span className="cl-muted" style={{ fontSize: 12 }}>{t('jobType.aliasesShort')}</span>
                    {aliases.map((alias) => (
                      <span key={alias} className="cl-badge">{alias}</span>
                    ))}
                  </div>
                )}
              </div>
              <span>{cat ? t(`roomCategory.${cat}`) : '—'}</span>
              <div className="cl-row" style={{ gap: 4, flexWrap: 'wrap' }}>
                {hourly.ore != null ? (
                  <span className="cl-badge cl-badge-accent">
                    {formatSekFromOre(hourly.ore)}/h{hourly.inherited ? t('jobType.inheritedSuffix') : ''}
                  </span>
                ) : null}
                {jt.defaultPerSqmRateOre != null ? (
                  <span className="cl-badge">{formatSekFromOre(jt.defaultPerSqmRateOre)}/m²</span>
                ) : null}
                {hourly.ore == null && jt.defaultPerSqmRateOre == null ? '—' : null}
              </div>
              <span>{jt.defaultIsRutEligible ? 'RUT' : '—'}</span>
              <div className="cl-row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                <button type="button" className="cl-btn cl-btn-sm" onClick={() => setEditing(jt)}>
                  {t('common.edit')}
                </button>
                <button
                  type="button"
                  className={`cl-btn cl-btn-sm ${jt.isActive ? '' : 'cl-btn-primary'}`}
                  onClick={() => void handleToggleActive(jt)}
                >
                  {jt.isActive ? t('library.visible') : t('library.hidden')}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {editing !== null && (
        <JobTypeEditorModal
          jobType={editing === 'new' ? null : editing}
          allJobTypes={jobTypes}
          onClose={() => setEditing(null)}
          onSaved={onChanged}
          onError={onError}
        />
      )}

      {showSanitize && (
        <LibraryEntitySanitizeModal
          scope="job_types"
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
