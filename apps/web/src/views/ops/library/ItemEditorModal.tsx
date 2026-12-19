import { useState, type FormEvent } from 'react';
import {
  ADDON_PRICING_MODES,
  FREQUENCY_TYPES,
  type AddonPricingMode,
  type CatalogItemDto,
  type FrequencyType,
  type RoomBlockDto,
  type SanitizeSingleItemResponse,
} from '@checklist/shared';
import { libraryApi } from '../../../api/library-endpoints.js';
import { useLocale } from '../../../context/LocaleContext.js';
import { ItemSanitizeCheckBanner } from './ItemSanitizeCheckBanner.js';
import { ItemEditorDeleteAction } from './ItemEditorDeleteAction.js';

export interface ItemEditorModalProps {
  item: CatalogItemDto | null;
  roomBlocks: RoomBlockDto[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (msg: string) => void;
}

export function ItemEditorModal({
  item,
  roomBlocks,
  onClose,
  onSaved,
  onError,
}: ItemEditorModalProps) {
  const { locale, t } = useLocale();
  const isEditing = item !== null;
  const isNonSourceLocale = isEditing && locale !== item.sourceLanguage;

  const [code, setCode] = useState(item?.code ?? '');
  const [text, setText] = useState(isEditing ? (item.translatedText ?? item.sourceText) : '');
  const [instr, setInstr] = useState(
    isEditing ? (item.translatedInstructions ?? item.instructions ?? '') : '',
  );
  const [prereq, setPrereq] = useState(
    isEditing ? (item.translatedPrerequisites ?? item.prerequisites ?? '') : '',
  );
  const [unitLabel, setUnitLabel] = useState(
    isEditing ? (item.translatedUnitLabel ?? item.unitLabel ?? '') : '',
  );
  const [freq, setFreq] = useState<FrequencyType>(item?.frequencyType ?? 'every_visit');
  const [minutes, setMinutes] = useState(item?.estimatedMinutes ?? 10);
  const [pricingMode, setPricingMode] = useState<AddonPricingMode>(item?.pricingMode ?? 'hourly');
  const [priceSek, setPriceSek] = useState(item ? Math.round(item.defaultPriceOre / 100) : 0);
  const [isRut, setIsRut] = useState(item?.isRutEligible ?? true);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<SanitizeSingleItemResponse | null>(null);
  const blockNameById = new Map(roomBlocks.map((b) => [b.id, b.translatedName ?? b.name]));
  const linkedBlockNames = (item?.linkedRoomBlockIds ?? []).map((id) => blockNameById.get(id) ?? id.slice(0, 6));
  const commonPayload = () => ({
    unitLabel: unitLabel.trim() || null,
    frequencyType: freq,
    pricingMode,
    defaultPriceOre: Math.round(priceSek * 100),
    isRutEligible: isRut,
  });
  const createDraftRaw = async () => {
    await libraryApi.createCatalogItem({
      ...commonPayload(),
      code: code.trim(),
      sourceLanguage: locale,
      sourceText: text.trim(),
      instructions: instr.trim() || null,
      prerequisites: prereq.trim() || null,
      estimatedMinutes: minutes,
    });
    await onSaved();
    onClose();
  };
  const applySuggested = async () => {
    if (!checkResult || checkResult.suggestedItems.length === 0) return;
    setSaving(true);
    try {
      for (const s of checkResult.suggestedItems) {
        await libraryApi.createCatalogItem({
          ...commonPayload(),
          code: s.code,
          sourceLanguage: locale,
          sourceText: s.sourceText,
          instructions: s.instructions ?? (instr.trim() || null),
          prerequisites: s.prerequisites ?? (prereq.trim() || null),
          estimatedMinutes: s.estimatedMinutes ?? minutes,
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
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isEditing) {
      setSaving(true);
      try {
        await libraryApi.updateCatalogItem(item.id, {
          ...commonPayload(),
          editingLanguage: locale,
          sourceText: text.trim(),
          instructions: instr.trim() || null,
          prerequisites: prereq.trim() || null,
          estimatedMinutes: minutes,
        });
        await onSaved();
        onClose();
      } catch (err) {
        onError(err instanceof Error ? err.message : t('error.unknownError'));
      } finally {
        setSaving(false);
      }
      return;
    }

    // Creating a new item manually: run sanitizer check first
    setChecking(true);
    setCheckResult(null);
    try {
      const check = await libraryApi.checkSingleSanitizeItem({
        code: code.trim() || undefined,
        sourceLanguage: locale,
        sourceText: text.trim(),
        instructions: instr.trim() || null,
        prerequisites: prereq.trim() || null,
        estimatedMinutes: minutes,
      });
      if (check.status === 'ok') {
        setChecking(false);
        setSaving(true);
        await createDraftRaw();
      } else {
        setCheckResult(check);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setChecking(false);
      setSaving(false);
    }
  };

  const busy = saving || checking;

  return (
    <div className="cl-modal-backdrop" onClick={onClose}>
      <form
        className="cl-card cl-modal-card cl-stack"
        style={{ maxWidth: 580, width: '100%' }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div className="cl-row-between">
          <h3 style={{ margin: 0 }}>{isEditing ? t('common.edit') : t('library.newItem')}</h3>
          <span className="cl-badge">
            {t('library.editingInLanguage')}: {locale.toUpperCase()}
          </span>
        </div>

        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('library.itemCode')}</span>
          <input
            className="cl-input cl-mono"
            placeholder="e.g. dammsug_golvet"
            required
            disabled={isEditing}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>

        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('opsLead.taskText')}</span>
          <input className="cl-input" required autoFocus value={text} onChange={(e) => setText(e.target.value)} />
          {isNonSourceLocale && (
            <span className="cl-muted">
              {t('library.canonicalSource')}: {item.sourceText}
            </span>
          )}
        </label>

        {isEditing && (
          <div className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('library.usedInRoomTypes')}</span>
            {linkedBlockNames.length === 0 ? (
              <span className="cl-muted">{t('library.notInAnyRoomType')}</span>
            ) : (
              <div className="cl-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                {linkedBlockNames.map((name) => (
                  <span key={name} className="cl-badge">{name}</span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="cl-grid-2">
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('library.defaultCadence')}</span>
            <select className="cl-select" value={freq} onChange={(e) => setFreq(e.target.value as FrequencyType)}>
              {FREQUENCY_TYPES.map((f) => <option key={f} value={f}>{t(`frequency.${f}`)}</option>)}
            </select>
          </label>
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('opsLead.estimatedMinutes')}</span>
            <input type="number" className="cl-input" min={0} max={1440} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
          </label>
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">Pricing Mode</span>
            <select className="cl-select" value={pricingMode} onChange={(e) => setPricingMode(e.target.value as AddonPricingMode)}>
              {ADDON_PRICING_MODES.map((m) => <option key={m} value={m}>{t(`addonPricing.${m}`)}</option>)}
            </select>
          </label>
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">Default Price (SEK)</span>
            <input type="number" className="cl-input" min={0} value={priceSek} onChange={(e) => setPriceSek(Number(e.target.value))} />
          </label>
        </div>

        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('opsLead.instructions')}</span>
          <input className="cl-input" value={instr} onChange={(e) => setInstr(e.target.value)} />
        </label>
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('opsLead.prerequisites')}</span>
          <input className="cl-input" value={prereq} onChange={(e) => setPrereq(e.target.value)} />
        </label>
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">Unit Label</span>
          <input className="cl-input" value={unitLabel} onChange={(e) => setUnitLabel(e.target.value)} />
        </label>
        <label className="cl-row" style={{ gap: 6 }}>
          <input type="checkbox" checked={isRut} onChange={(e) => setIsRut(e.target.checked)} />
          <span>RUT (private)</span>
        </label>

        {checking && <div className="cl-banner-info">{t('library.checkingItem')}</div>}

        {checkResult && checkResult.status !== 'ok' && (
          <ItemSanitizeCheckBanner
            result={checkResult}
            busy={busy}
            onApplySuggested={() => void applySuggested()}
            onSaveAnyway={() => {
              setSaving(true);
              void createDraftRaw()
                .catch((err: unknown) => {
                  onError(err instanceof Error ? err.message : t('error.unknownError'));
                })
                .finally(() => setSaving(false));
            }}
          />
        )}

        <div className="cl-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div className="cl-row">
            <button type="submit" className="cl-btn cl-btn-primary" disabled={busy}>
              {t('common.save')}
            </button>
            <button type="button" className="cl-btn" onClick={onClose} disabled={busy}>
              {t('common.cancel')}
            </button>
          </div>
          {isEditing && (
            <ItemEditorDeleteAction
              linkedCount={linkedBlockNames.length}
              disabled={busy}
              onConfirmDelete={async () => {
                setSaving(true);
                try {
                  await libraryApi.deleteCatalogItem(item.id);
                  await onSaved();
                  onClose();
                } catch (err) {
                  onError(err instanceof Error ? err.message : t('error.unknownError'));
                } finally {
                  setSaving(false);
                }
              }}
            />
          )}
        </div>
      </form>
    </div>
  );
}
