import { useEffect, useState } from 'react';
import type { JobSseEvent } from '@checklist/shared';
import { apiClient } from '../api/client.js';

export type SseStatus = 'connecting' | 'connected' | 'reconnecting';

const EVENT_TYPES = [
  'item_toggled',
  'note_added',
  'photo_added',
  'time_entry_updated',
  'job_status_changed',
  'heartbeat',
] as const;

/**
 * Subscribes to real-time SSE peer updates for a single active job session
 * using a short-lived single-use SSE ticket (`POST /api/v1/auth/sse-ticket`).
 */
export function useJobSse(
  jobId: string | null,
  onEvent: (event: JobSseEvent) => void,
): SseStatus {
  const [status, setStatus] = useState<SseStatus>('connecting');

  useEffect(() => {
    if (!jobId || typeof EventSource === 'undefined') return;

    let cancelled = false;
    let source: EventSource | null = null;
    let reconnectTimer: number | null = null;

    const connect = async () => {
      if (cancelled) return;
      setStatus((prev) => (prev === 'connected' ? 'reconnecting' : 'connecting'));
      try {
        const { ticket } = await apiClient.getSseTicket();
        if (cancelled) return;

        const url = `/api/v1/jobs/${jobId}/events?ticket=${encodeURIComponent(ticket)}`;
        source = new EventSource(url);

        source.onopen = () => {
          if (!cancelled) setStatus('connected');
        };

        for (const eventType of EVENT_TYPES) {
          source.addEventListener(eventType, (msg) => {
            try {
              const parsed = JSON.parse((msg as MessageEvent<string>).data) as JobSseEvent;
              if (!cancelled) {
                setStatus('connected');
                onEvent(parsed);
              }
            } catch {
              // Ignore malformed SSE payload
            }
          });
        }

        source.onerror = () => {
          source?.close();
          source = null;
          if (!cancelled) {
            setStatus('reconnecting');
            reconnectTimer = window.setTimeout(() => void connect(), 3000);
          }
        };
      } catch {
        if (!cancelled) {
          setStatus('reconnecting');
          reconnectTimer = window.setTimeout(() => void connect(), 4000);
        }
      }
    };

    void connect();

    return () => {
      cancelled = true;
      source?.close();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    };
  }, [jobId, onEvent]);

  return status;
}
