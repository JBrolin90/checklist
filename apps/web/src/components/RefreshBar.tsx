import { useLocale } from '../context/LocaleContext.js';
import { formatRefreshTime } from '../hooks/useAutoRefresh.js';

export interface RefreshBarProps {
  lastRefreshedAt: Date | null;
  refreshing: boolean;
  secondsUntilNext?: number;
  onRefresh: () => void | Promise<void>;
}

export function RefreshBar({
  lastRefreshedAt,
  refreshing,
  secondsUntilNext,
  onRefresh,
}: RefreshBarProps) {
  const { t } = useLocale();
  const formatted = formatRefreshTime(lastRefreshedAt);

  return (
    <div className="cl-row-between cl-list-item" role="status" aria-live="polite">
      <div className="cl-row">
        <span className="cl-mono" style={{ fontSize: 'var(--cl-font-size-sm)' }}>
          {t('customer.lastRefreshed', { time: formatted })}
        </span>
        {secondsUntilNext !== undefined && (
          <span className="cl-muted">({secondsUntilNext}s)</span>
        )}
      </div>

      <button
        type="button"
        className="cl-btn cl-btn-sm"
        disabled={refreshing}
        onClick={() => void onRefresh()}
      >
        {refreshing ? t('common.loading') : t('customer.refreshNow')}
      </button>
    </div>
  );
}
