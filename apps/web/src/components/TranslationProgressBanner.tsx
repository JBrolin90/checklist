import { useLocale } from '../context/LocaleContext.js';

export interface TranslationProgressBannerProps {
  /** Completed count when progress is determinate; omit for indeterminate busy bar. */
  done?: number;
  /** Total count when progress is determinate; omit for indeterminate busy bar. */
  total?: number;
  /** Optional custom label overriding default `translation.inProgress`. */
  label?: string;
}

/**
 * Reusable progress indicator displayed whenever UI/data translation is running.
 * Supports both determinate (`done / total` with percentage) and indeterminate modes.
 */
export function TranslationProgressBanner({
  done,
  total,
  label,
}: TranslationProgressBannerProps) {
  const { t } = useLocale();
  const isDeterminate =
    typeof done === 'number' && typeof total === 'number' && total > 0;
  const pct = isDeterminate ? Math.round((Math.min(done, total) / total) * 100) : 0;

  return (
    <div className="cl-banner-info cl-stack" style={{ gap: 6 }} role="status" aria-live="polite">
      <div className="cl-row-between">
        <span>
          {isDeterminate
            ? t('translation.progressCount', { done: Math.min(done, total), total, pct })
            : (label ?? t('translation.inProgress'))}
        </span>
        {isDeterminate && (
          <span className="cl-mono cl-muted">{pct}%</span>
        )}
      </div>
      <progress
        value={isDeterminate ? Math.min(done, total) : undefined}
        max={isDeterminate ? total : undefined}
        style={{
          width: '100%',
          height: 8,
          accentColor: 'var(--cl-color-accent-primary)',
        }}
      />
    </div>
  );
}
