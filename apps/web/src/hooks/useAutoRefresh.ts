import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Formats a Date into local `HH:MM:SS` for visible "Last refreshed" timestamps.
 */
export function formatRefreshTime(date: Date | null): string {
  if (!date) return '--:--:--';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export interface AutoRefreshState {
  lastRefreshedAt: Date | null;
  refreshing: boolean;
  secondsUntilNext: number;
  refreshNow: () => Promise<void>;
}

/**
 * Periodically executes `onRefresh` every `intervalMs` (default 20s, within 15-30s PRD window)
 * while tracking the visible "Last refreshed" timestamp and countdown.
 */
export function useAutoRefresh(
  onRefresh: () => Promise<void>,
  intervalMs = 20_000,
  enabled = true,
): AutoRefreshState {
  const intervalSeconds = Math.max(1, Math.round(intervalMs / 1000));
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [secondsUntilNext, setSecondsUntilNext] = useState(intervalSeconds);
  const inFlightRef = useRef(false);

  const refreshNow = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setRefreshing(true);
    try {
      await onRefresh();
      setLastRefreshedAt(new Date());
      setSecondsUntilNext(intervalSeconds);
    } finally {
      inFlightRef.current = false;
      setRefreshing(false);
    }
  }, [onRefresh, intervalSeconds]);

  useEffect(() => {
    if (!enabled) return;
    void refreshNow();
  }, [enabled, refreshNow]);

  useEffect(() => {
    if (!enabled) return;
    const tick = window.setInterval(() => {
      setSecondsUntilNext((prev) => {
        if (prev <= 1) {
          void refreshNow();
          return intervalSeconds;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(tick);
  }, [enabled, intervalSeconds, refreshNow]);

  return { lastRefreshedAt, refreshing, secondsUntilNext, refreshNow };
}
