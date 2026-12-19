import { useState, type FormEvent } from 'react';
import {
  PRICING_MODES,
  ROOM_CATEGORIES,
  formatSekFromOre,
  type JobTypeDto,
  type PricingMode,
  type RoomCategory,
} from '@checklist/shared';
import { api } from '../../../api/endpoints.js';
import { libraryApi } from '../../../api/library-endpoints.js';
import { useLocale } from '../../../context/LocaleContext.js';
import { LibraryEntitySanitizeModal } from './LibraryEntitySanitizeModal.js';

export interface JobTypesLibraryTabProps {
  jobTypes: JobTypeDto[];
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function JobTypesLibraryTab({ jobTypes, onChanged, onError }: JobTypesLibraryTabProps) {
  const { locale, t } = useLocale();
  const [showHidden, setShowHidden] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [showSanitize, setShowSanitize] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [cat, setCat] = useState<RoomCategory>('residential');
  const [pricingMode, setPricingMode] = useState<PricingMode>('hourly');
  const [hourlySek, setHourlySek] = useState(680);
  const [isRut, setIsRut] = useState(true);

  const visible = showHidden ? jobTypes : jobTypes.filter((jt) => jt.isActive);

  const handlePatch = async (
    id: string,
    patch: { isActive?: boolean; category?: RoomCategory | null; defaultIsRutEligible?: boolean },
  ) => {
    try {
      await libraryApi.updateJobType(id, patch);
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.createJobType({
        code: code.trim(),
        name: name.trim(),
        sourceLanguage: locale,
        pricingMode,
        defaultHourlyRateOre: Math.round(hourlySek * 100),
        defaultIsRutEligible: isRut,
        category: cat,
      });
      setCode('');
      setName('');
      setShowCreate(false);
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
          <span>Show hidden ({jobTypes.filter((j) => !j.isActive).length})</span>
        </label>
        <div className="cl-row">
          <button type="button" className="cl-btn" onClick={() => setShowSanitize(true)}>
            {t('library.sanitizeShort')}
          </button>
          <button type="button" className="cl-btn cl-btn-primary" onClick={() => setShowCreate(true)}>
            + {t('library.newJobType')}
          </button>
        </div>
      </div>

      {showCreate && (
        <div className="cl-modal-backdrop" onClick={() => setShowCreate(false)}>
          <form className="cl-card cl-modal-card cl-stack" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void handleCreate(e)}>
            <h3 style={{ margin: 0 }}>{t('library.newJobType')}</h3>
            <div className="cl-grid-2">
              <input className="cl-input cl-mono" placeholder="code" required value={code} onChange={(e) => setCode(e.target.value)} />
              <input className="cl-input" placeholder="Name" required value={name} onChange={(e) => setName(e.target.value)} />
              <select className="cl-select" value={cat} onChange={(e) => setCat(e.target.value as RoomCategory)}>
                {ROOM_CATEGORIES.map((c) => <option key={c} value={c}>{t(`roomCategory.${c}`)}</option>)}
              </select>
              <select className="cl-select" value={pricingMode} onChange={(e) => setPricingMode(e.target.value as PricingMode)}>
                {PRICING_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <input type="number" className="cl-input" min={0} value={hourlySek} onChange={(e) => setHourlySek(Number(e.target.value))} title="SEK/h" />
              <label className="cl-row" style={{ gap: 4 }}><input type="checkbox" checked={isRut} onChange={(e) => setIsRut(e.target.checked)} /><span>RUT (private)</span></label>
            </div>
            <div className="cl-row">
              <button type="submit" className="cl-btn cl-btn-primary">{t('common.save')}</button>
              <button type="button" className="cl-btn" onClick={() => setShowCreate(false)}>{t('common.cancel')}</button>
            </div>
          </form>
        </div>
      )}

      <ul className="cl-list">
        {visible.map((jt) => (
          <li key={jt.id} className={`cl-list-item cl-row-between ${jt.isActive ? '' : 'cl-list-item-excluded'}`}>
            <div className="cl-stack" style={{ gap: 2 }}>
              <strong>{jt.translatedName ?? jt.name}</strong>
              <span className="cl-muted">
                {jt.translatedDescription ?? jt.description ?? jt.code}
              </span>
            </div>
            <div className="cl-row">
              <select
                className="cl-select"
                style={{ width: 'auto' }}
                value={jt.category ?? ''}
                onChange={(e) =>
                  void handlePatch(jt.id, { category: (e.target.value || null) as RoomCategory | null })
                }
              >
                <option value="">—</option>
                {ROOM_CATEGORIES.map((c) => <option key={c} value={c}>{t(`roomCategory.${c}`)}</option>)}
              </select>
              {jt.defaultHourlyRateOre ? (
                <span className="cl-badge cl-badge-accent">{formatSekFromOre(jt.defaultHourlyRateOre)}/h</span>
              ) : null}
              <button
                type="button"
                className={`cl-btn cl-btn-sm ${jt.isActive ? '' : 'cl-btn-primary'}`}
                onClick={() => void handlePatch(jt.id, { isActive: !jt.isActive })}
              >
                {jt.isActive ? t('library.visible') : t('library.hidden')}
              </button>
            </div>
          </li>
        ))}
      </ul>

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
