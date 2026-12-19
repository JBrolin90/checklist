import { useState, type FormEvent } from 'react';
import {
  PRICING_MODES,
  ROOM_CATEGORIES,
  type JobTypeDto,
  type PricingMode,
  type RoomCategory,
} from '@checklist/shared';
import { api } from '../../../api/endpoints.js';
import { libraryApi } from '../../../api/library-endpoints.js';
import { useLocale } from '../../../context/LocaleContext.js';

export interface JobTypeEditorModalProps {
  jobType: JobTypeDto | null;
  allJobTypes: JobTypeDto[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (msg: string) => void;
}

function getDescendantIds(all: JobTypeDto[], rootId: string): Set<string> {
  const blocked = new Set<string>([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const jt of all) {
      if (jt.parentJobTypeId && blocked.has(jt.parentJobTypeId) && !blocked.has(jt.id)) {
        blocked.add(jt.id);
        changed = true;
      }
    }
  }
  return blocked;
}

function parseAliasesInput(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLocaleLowerCase('sv');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export function JobTypeEditorModal({
  jobType,
  allJobTypes,
  onClose,
  onSaved,
  onError,
}: JobTypeEditorModalProps) {
  const { locale, t } = useLocale();
  const isEditing = jobType !== null;
  const sourceLang = jobType?.sourceLanguage ?? 'sv';
  const isNonSourceLocale = isEditing && locale !== sourceLang;

  const [code, setCode] = useState(jobType?.code ?? '');
  const [name, setName] = useState(isEditing ? (jobType.translatedName ?? jobType.name) : '');
  const [description, setDescription] = useState(
    isEditing ? (jobType.translatedDescription ?? jobType.description ?? '') : '',
  );
  const [parentId, setParentId] = useState(jobType?.parentJobTypeId ?? '');
  const [aliasesText, setAliasesText] = useState((jobType?.aliases ?? []).join(', '));
  const [category, setCategory] = useState<string>(jobType?.category ?? 'residential');
  const [pricingMode, setPricingMode] = useState<PricingMode>(jobType?.pricingMode ?? 'hourly');
  const [hourlySek, setHourlySek] = useState(
    jobType?.defaultHourlyRateOre != null ? String(jobType.defaultHourlyRateOre / 100) : '',
  );
  const [perSqmSek, setPerSqmSek] = useState(
    jobType?.defaultPerSqmRateOre != null ? String(jobType.defaultPerSqmRateOre / 100) : '',
  );
  const [vatPct, setVatPct] = useState(String((jobType?.vatRateBps ?? 2500) / 100));
  const [isRut, setIsRut] = useState(jobType?.defaultIsRutEligible ?? true);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const blockedIds = isEditing ? getDescendantIds(allJobTypes, jobType.id) : new Set<string>();
  const parentCandidates = allJobTypes.filter((jt) => jt.isActive && !blockedIds.has(jt.id));
  const parsedAliases = parseAliasesInput(aliasesText);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const hourlyOre = hourlySek.trim() ? Math.round(Number(hourlySek) * 100) : null;
      const perSqmOre = perSqmSek.trim() ? Math.round(Number(perSqmSek) * 100) : null;
      const vatBps = Math.max(0, Math.min(10_000, Math.round((Number(vatPct) || 0) * 100)));
      const catVal = (category || null) as RoomCategory | null;

      if (isEditing) {
        await libraryApi.updateJobType(jobType.id, {
          editingLanguage: locale,
          name: name.trim(),
          description: description.trim() || null,
          parentJobTypeId: parentId || null,
          aliases: parsedAliases,
          category: catVal,
          pricingMode,
          defaultHourlyRateOre: hourlyOre,
          defaultPerSqmRateOre: perSqmOre,
          vatRateBps: vatBps,
          defaultIsRutEligible: isRut,
        });
      } else {
        await api.createJobType({
          code: code.trim(),
          name: name.trim(),
          description: description.trim() || null,
          parentJobTypeId: parentId || null,
          aliases: parsedAliases,
          sourceLanguage: locale,
          category: catVal,
          pricingMode,
          defaultHourlyRateOre: hourlyOre,
          defaultPerSqmRateOre: perSqmOre,
          vatRateBps: vatBps,
          defaultIsRutEligible: isRut,
        });
      }
      await onSaved();
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!isEditing) return;
    setSaving(true);
    try {
      await libraryApi.deleteJobType(jobType.id);
      await onSaved();
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="cl-modal-backdrop" onClick={onClose}>
      <form
        className="cl-card cl-modal-card cl-stack"
        style={{ maxWidth: 560, width: '100%' }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div className="cl-row-between">
          <h3 style={{ margin: 0 }}>{isEditing ? t('jobType.editTitle') : t('library.newJobType')}</h3>
          <span className="cl-badge">
            {t('library.editingInLanguage')}: {locale.toUpperCase()}
          </span>
        </div>

        <div className="cl-grid-2">
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('jobType.code')}</span>
            <input
              className="cl-input cl-mono"
              required
              disabled={isEditing}
              placeholder={t('jobType.codePlaceholder')}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('jobType.name')}</span>
            <input
              className="cl-input"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            {isNonSourceLocale && (
              <span className="cl-muted">
                {t('library.canonicalSource')}: {jobType.name}
              </span>
            )}
          </label>
        </div>

        <div className="cl-grid-2">
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('jobType.inheritsFrom')}</span>
            <select className="cl-select" value={parentId} onChange={(e) => setParentId(e.target.value)}>
              <option value="">{t('jobType.noParent')}</option>
              {parentCandidates.map((cand) => (
                <option key={cand.id} value={cand.id}>
                  {cand.translatedName ?? cand.name} ({cand.code})
                </option>
              ))}
            </select>
          </label>
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('jobType.colCategory')}</span>
            <select className="cl-select" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">—</option>
              {ROOM_CATEGORIES.map((c) => (
                <option key={c} value={c}>{t(`roomCategory.${c}`)}</option>
              ))}
            </select>
          </label>
        </div>

        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('jobType.aliasesLabel')}</span>
          <input
            className="cl-input"
            placeholder={t('jobType.aliasesPlaceholder')}
            value={aliasesText}
            onChange={(e) => setAliasesText(e.target.value)}
          />
          {parsedAliases.length > 0 && (
            <div className="cl-row" style={{ flexWrap: 'wrap', gap: 4 }}>
              {parsedAliases.map((a) => (
                <span key={a} className="cl-badge">{a}</span>
              ))}
            </div>
          )}
        </label>

        <div className="cl-grid-2">
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('jobType.pricingMode')}</span>
            <select className="cl-select" value={pricingMode} onChange={(e) => setPricingMode(e.target.value as PricingMode)}>
              {PRICING_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('jobType.vatPct')}</span>
            <input type="number" className="cl-input" min={0} max={100} step="0.5" value={vatPct} onChange={(e) => setVatPct(e.target.value)} />
          </label>
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('jobType.defaultHourlyRate')}</span>
            <input type="number" className="cl-input" min={0} placeholder="—" value={hourlySek} onChange={(e) => setHourlySek(e.target.value)} />
          </label>
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('jobType.defaultPerSqmRate')}</span>
            <input type="number" className="cl-input" min={0} placeholder="—" value={perSqmSek} onChange={(e) => setPerSqmSek(e.target.value)} />
          </label>
        </div>

        <label className="cl-row" style={{ gap: 6 }}>
          <input type="checkbox" checked={isRut} onChange={(e) => setIsRut(e.target.checked)} />
          <span>{t('jobType.rutDefaultLabel')}</span>
        </label>

        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('jobType.description')}</span>
          <textarea className="cl-input" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>

        <div className="cl-row-between">
          <div>
            {isEditing && !confirmDelete && (
              <button type="button" className="cl-btn cl-btn-danger" disabled={saving} onClick={() => setConfirmDelete(true)}>
                {t('common.delete')}
              </button>
            )}
            {isEditing && confirmDelete && (
              <div className="cl-row" style={{ gap: 6 }}>
                <button type="button" className="cl-btn cl-btn-danger" disabled={saving} onClick={() => void handleDelete()}>
                  {t('jobType.confirmDelete')}
                </button>
                <button type="button" className="cl-btn" disabled={saving} onClick={() => setConfirmDelete(false)}>
                  {t('common.cancel')}
                </button>
              </div>
            )}
          </div>
          <div className="cl-row">
            <button type="button" className="cl-btn" disabled={saving} onClick={onClose}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="cl-btn cl-btn-primary" disabled={saving}>
              {t('common.save')}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
