import type { SanitizeSingleItemResponse } from '@checklist/shared';
import { useLocale } from '../../../context/LocaleContext.js';

export interface ItemSanitizeCheckBannerProps {
  result: SanitizeSingleItemResponse;
  busy: boolean;
  onApplySuggested: () => void;
  onSaveAnyway: () => void;
}

export function ItemSanitizeCheckBanner({
  result,
  busy,
  onApplySuggested,
  onSaveAnyway,
}: ItemSanitizeCheckBannerProps) {
  const { t } = useLocale();
  return (
    <div
      className={
        result.status === 'duplicate' ? 'cl-banner-warn cl-stack' : 'cl-banner-info cl-stack'
      }
    >
      <strong>
        {result.status === 'duplicate'
          ? t('library.duplicateWarning')
          : t('library.suggestionFound')}
      </strong>
      {result.reason && <span className="cl-muted">{result.reason}</span>}
      {result.existingDuplicates.map((d) => (
        <div key={d.id}>
          <span className="cl-mono">{d.code}</span> — {d.sourceText}
        </div>
      ))}
      {result.suggestedItems.map((s, idx) => (
        <div key={`${s.code}-${idx}`}>
          <span className="cl-mono">{s.code}</span> — <strong>{s.sourceText}</strong>
          {s.instructions && <span className="cl-muted"> ({s.instructions})</span>}
        </div>
      ))}
      <div className="cl-row">
        {result.suggestedItems.length > 0 && (
          <button
            type="button"
            className="cl-btn cl-btn-primary cl-btn-sm"
            disabled={busy}
            onClick={onApplySuggested}
          >
            {t('library.useSuggestion')}
          </button>
        )}
        <button
          type="button"
          className="cl-btn cl-btn-sm"
          disabled={busy}
          onClick={onSaveAnyway}
        >
          {t('library.saveAnyway')}
        </button>
      </div>
    </div>
  );
}
