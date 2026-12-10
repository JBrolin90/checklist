import type { JobSseEvent } from '@checklist/shared';

export type SseConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'closed';

export interface SseSubscriptionOptions {
  baseUrl: string;
  jobId: string;
  getAccessToken: () => string | null;
  onEvent: (event: JobSseEvent) => void;
  onStateChange?: (state: SseConnectionState) => void;
  fetchImpl?: typeof fetch;
}

export interface ParsedSseResult {
  events: JobSseEvent[];
  remainder: string;
}

/**
 * Pure SSE frame parser suitable for incremental streaming chunks and unit testing.
 */
export function parseSseChunk(buffer: string): ParsedSseResult {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const blocks = normalized.split('\n\n');
  const remainder = blocks.pop() ?? '';
  const events: JobSseEvent[] = [];

  for (const block of blocks) {
    const dataLines: string[] = [];
    for (const line of block.split('\n')) {
      if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) continue;
    const raw = dataLines.join('\n').trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as JobSseEvent;
      if (parsed && typeof parsed.type === 'string') {
        events.push(parsed);
      }
    } catch {
      // Ignore malformed frames
    }
  }

  return { events, remainder };
}

/**
 * Subscribes to live peer updates on an active job (`GET /api/v1/jobs/:jobId/events`)
 * with exponential reconnect backoff and clean abort on unmount.
 */
export function subscribeJobEvents(options: SseSubscriptionOptions): () => void {
  const fetchImpl = options.fetchImpl ?? fetch;
  const cleanBase = options.baseUrl.replace(/\/+$/, '');
  const url = `${cleanBase}/api/v1/jobs/${options.jobId}/events`;

  let closed = false;
  let attempt = 0;
  let activeController: AbortController | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const scheduleReconnect = () => {
    if (closed) return;
    attempt += 1;
    const delayMs = Math.min(15_000, 1_000 * 2 ** Math.min(attempt - 1, 4));
    options.onStateChange?.('reconnecting');
    retryTimer = setTimeout(() => {
      void connect();
    }, delayMs);
  };

  const connect = async () => {
    if (closed) return;
    const token = options.getAccessToken();
    if (!token) {
      scheduleReconnect();
      return;
    }

    activeController = new AbortController();
    options.onStateChange?.(attempt === 0 ? 'connecting' : 'reconnecting');

    try {
      const res = await fetchImpl(url, {
        method: 'GET',
        headers: {
          Accept: 'text/event-stream',
          Authorization: `Bearer ${token}`,
        },
        signal: activeController.signal,
      });

      if (!res.ok) {
        scheduleReconnect();
        return;
      }

      attempt = 0;
      options.onStateChange?.('connected');

      const reader = res.body?.getReader();
      if (!reader) {
        // Fallback when runtime fetch doesn't expose ReadableStream
        const text = await res.text();
        const { events } = parseSseChunk(text);
        for (const ev of events) options.onEvent(ev);
        scheduleReconnect();
        return;
      }

      const decoder = new TextDecoder();
      let buffer = '';
      while (!closed) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        const { events, remainder } = parseSseChunk(buffer);
        buffer = remainder;
        for (const ev of events) options.onEvent(ev);
      }

      if (!closed) scheduleReconnect();
    } catch {
      if (!closed) scheduleReconnect();
    }
  };

  void connect();

  return () => {
    closed = true;
    if (retryTimer) clearTimeout(retryTimer);
    activeController?.abort();
    options.onStateChange?.('closed');
  };
}
