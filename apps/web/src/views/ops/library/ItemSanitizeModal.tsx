import { useEffect, useState } from 'react';
import type { SanitizeCatalogPreviewResponse, SanitizeProposalActionDto } from '@checklist/shared';
import { libraryApi } from '../../../api/library-endpoints.js';
import { useLocale } from '../../../context/LocaleContext.js';

export interface ItemSanitizeModalProps {
  onClose: () => void;
  onApplied: (summary: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function ItemSanitizeModal({ onClose, onApplied, onError }: ItemSanitizeModalProps) {
  const { t } = useLocale();
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [preview, setPreview] = useState<SanitizeCatalogPreviewResponse | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showKept, setShowKept] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLocalError(null);
    libraryApi
      .previewSanitizeItems()
      .then((res) => {
        if (!active) return;
        setPreview(res);
        setSelectedIds(
          new Set(res.actions.filter((a) => a.action !== 'keep').map((a) => a.id)),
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
  }, [t]);

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const visibleActions: SanitizeProposalActionDto[] = (preview?.actions ?? []).filter(
    (a) => showKept || a.action !== 'keep',
  );

  const selectedActions = (preview?.actions ?? []).filter(
    (a) => selectedIds.has(a.id) && a.action !== 'keep',
  );

  const handleApply = async () => {
    if (selectedActions.length === 0) return;
    setApplying(true);
    setLocalError(null);
    try {
      const res = await libraryApi.applySanitizeItems({
        actions: selectedActions.map((a) => ({
          action: a.action,
          sourceItemIds: a.sourceItemIds,
          resultItems: a.resultItems,
          reason: a.reason,
        })),
      });
      await onApplied(
        `${t('library.sanitizeApplied')} (+${res.createdCount}, ~${res.updatedCount}, -${res.deactivatedCount}, links:${res.remappedLinksCount})`,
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
        style={{ maxWidth: 860, width: '100%', maxHeight: '85vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cl-row-between">
          <h3 style={{ margin: 0 }}>{t('library.sanitizePreviewTitle')}</h3>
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
                <span className="cl-badge cl-badge-accent">
                  {preview.totalBefore} → {preview.totalAfter}
                </span>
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

            {visibleActions.length === 0 ? (
              <div className="cl-muted">{t('library.sanitizeEmpty')}</div>
            ) : (
              <ul className="cl-list">
                {visibleActions.map((act) => (
                  <li key={act.id} className="cl-list-item cl-stack" style={{ gap: 6 }}>
                    <div className="cl-row-between">
                      <label className="cl-row" style={{ gap: 8 }}>
                        <input
                          type="checkbox"
                          disabled={act.action === 'keep'}
                          checked={selectedIds.has(act.id)}
                          onChange={() => toggle(act.id)}
                        />
                        <span className="cl-badge">{act.action.toUpperCase()}</span>
                        {act.reason && <span className="cl-muted">{act.reason}</span>}
                      </label>
                    </div>
                    <div className="cl-grid-2">
                      <div className="cl-stack" style={{ gap: 2 }}>
                        <span className="cl-label">Before</span>
                        {act.sourceItems.map((s) => (
                          <div key={s.id}>
                            <span className="cl-mono cl-muted">{s.code}</span> — {s.sourceText}
                          </div>
                        ))}
                      </div>
                      <div className="cl-stack" style={{ gap: 2 }}>
                        <span className="cl-label">After</span>
                        {act.resultItems.map((r, idx) => (
                          <div key={`${act.id}-${idx}`}>
                            <span className="cl-mono cl-muted">{r.code}</span> —{' '}
                            <strong>{r.sourceText}</strong>
                            {r.instructions && (
                              <span className="cl-muted"> ({r.instructions})</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="cl-row">
              <button
                type="button"
                className="cl-btn cl-btn-primary"
                disabled={applying || selectedActions.length === 0}
                onClick={() => void handleApply()}
              >
                {t('library.applySanitization')} ({selectedActions.length})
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
