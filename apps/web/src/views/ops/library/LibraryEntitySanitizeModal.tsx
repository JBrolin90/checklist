import { useEffect, useState } from 'react';
import type {
  SanitizeEntitiesPreviewResponse,
  SanitizeEntitySuggestionDto,
  SanitizeLibraryScope,
} from '@checklist/shared';
import { libraryApi } from '../../../api/library-endpoints.js';
import { useLocale } from '../../../context/LocaleContext.js';

export interface LibraryEntitySanitizeModalProps {
  scope: SanitizeLibraryScope;
  onClose: () => void;
  onApplied: (summary: string) => Promise<void>;
  onError: (msg: string) => void;
}

const ADVISORY_ACTIONS = new Set(['keep', 'split_note', 'inherit_note']);

export function LibraryEntitySanitizeModal({
  scope,
  onClose,
  onApplied,
  onError,
}: LibraryEntitySanitizeModalProps) {
  const { t } = useLocale();
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [preview, setPreview] = useState<SanitizeEntitiesPreviewResponse | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showKept, setShowKept] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const title =
    scope === 'room_types'
      ? t('library.sanitizeRoomTypesTitle')
      : scope === 'premise_types'
        ? t('library.sanitizePremiseTypesTitle')
        : t('library.sanitizeJobTypesTitle');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLocalError(null);
    libraryApi
      .previewSanitizeEntities(scope)
      .then((res) => {
        if (!active) return;
        setPreview(res);
        setSelectedIds(
          new Set(
            res.suggestions.filter((s) => !ADVISORY_ACTIONS.has(s.action)).map((s) => s.id),
          ),
        );
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLocalError(err instanceof Error ? err.message : t('error.unknownError'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scope, t]);

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const visible: SanitizeEntitySuggestionDto[] = (preview?.suggestions ?? []).filter(
    (s) => showKept || s.action !== 'keep',
  );
  const applicable = (preview?.suggestions ?? []).filter(
    (s) => selectedIds.has(s.id) && !ADVISORY_ACTIONS.has(s.action),
  );

  const handleApply = async () => {
    if (applicable.length === 0) return;
    setApplying(true);
    setLocalError(null);
    try {
      const res = await libraryApi.applySanitizeEntities(scope, {
        changes: applicable.map((c) => ({
          action: c.action,
          targetId: c.targetId,
          suggestedCode: c.suggestedCode ?? null,
          suggestedName: c.suggestedName ?? null,
          suggestedCategory: c.suggestedCategory ?? null,
          suggestedIsRutEligible: c.suggestedIsRutEligible ?? null,
          suggestedParentId: c.suggestedParentId ?? null,
          ...(c.suggestedSplits ? { suggestedSplits: c.suggestedSplits } : {}),
        })),
      });
      await onApplied(
        `${t('library.sanitizeApplied')} (~${res.updatedCount}, -${res.deactivatedCount})`,
      );
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('error.unknownError');
      setLocalError(msg);
      onError(msg);
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="cl-modal-backdrop" onClick={onClose}>
      <div
        className="cl-card cl-modal-card cl-stack"
        style={{ maxWidth: 780, width: '100%', maxHeight: '85vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cl-row-between">
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button type="button" className="cl-btn cl-btn-sm" onClick={onClose}>
            {t('common.cancel')}
          </button>
        </div>

        {loading && (
          <div className="cl-banner-info" role="status" aria-live="polite">
            {t('library.sanitizeRunning')}
          </div>
        )}
        {localError && <div className="cl-error">{localError}</div>}

        {preview && !loading && (
          <>
            <div className="cl-row-between">
              <div className="cl-row">
                <span className="cl-badge">Model: {preview.modelName}</span>
                {preview.usedFallback && <span className="cl-badge">Fallback</span>}
              </div>
              <label className="cl-row" style={{ gap: 6 }}>
                <input
                  type="checkbox"
                  checked={showKept}
                  onChange={(e) => setShowKept(e.target.checked)}
                />
                <span className="cl-muted">Show unchanged</span>
              </label>
            </div>

            {visible.length === 0 ? (
              <div className="cl-muted">{t('library.sanitizeEmpty')}</div>
            ) : (
              <ul className="cl-list">
                {visible.map((s) => {
                  const isAdvisory = ADVISORY_ACTIONS.has(s.action);
                  return (
                    <li key={s.id} className="cl-list-item cl-stack" style={{ gap: 4 }}>
                      <label className="cl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                        <input
                          type="checkbox"
                          disabled={isAdvisory}
                          checked={selectedIds.has(s.id)}
                          onChange={() => toggle(s.id)}
                        />
                        <span className="cl-badge">{s.action.toUpperCase()}</span>
                        {s.currentCode && <span className="cl-mono cl-muted">{s.currentCode}</span>}
                        <strong>{s.currentName}</strong>
                        {s.suggestedName && <span>→ <strong>{s.suggestedName}</strong></span>}
                        {s.suggestedCode && <span className="cl-mono">({s.suggestedCode})</span>}
                        {s.suggestedCategory && (
                          <span className="cl-badge">{t(`roomCategory.${s.suggestedCategory}`)}</span>
                        )}
                        {s.suggestedParentName && (
                          <span className="cl-badge">
                            {t('library.inheritsFrom')}: {s.suggestedParentName}
                          </span>
                        )}
                        {typeof s.suggestedIsRutEligible === 'boolean' && (
                          <span className="cl-badge">
                            RUT: {s.suggestedIsRutEligible ? 'Yes' : 'No'}
                          </span>
                        )}
                      </label>
                      {s.suggestedSplits && s.suggestedSplits.length > 0 && (
                        <div className="cl-row" style={{ flexWrap: 'wrap', gap: 6, paddingLeft: 24 }}>
                          {s.suggestedSplits.map((sp, idx) => (
                            <span key={`${s.id}-sp-${idx}`} className="cl-badge cl-badge-accent">
                              → <span className="cl-mono">{sp.code}</span> {sp.name}
                              {sp.itemIds ? ` (${sp.itemIds.length})` : ''}
                            </span>
                          ))}
                        </div>
                      )}
                      {s.reason && <span className="cl-muted">{s.reason}</span>}
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="cl-row">
              <button
                type="button"
                className="cl-btn cl-btn-primary"
                disabled={applying || applicable.length === 0}
                onClick={() => void handleApply()}
              >
                {t('library.applySanitization')} ({applicable.length})
              </button>
              <button type="button" className="cl-btn" onClick={onClose} disabled={applying}>
                {t('common.cancel')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
