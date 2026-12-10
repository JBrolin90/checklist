import type { ServerResponse } from 'node:http';
import type { JobSseEvent } from '@checklist/shared';

interface SseClient {
  id: string;
  res: ServerResponse;
}

export class SseHub {
  private readonly channels = new Map<string, Map<string, SseClient>>();
  private readonly keepAliveIntervalMs: number;
  private keepAliveTimer: NodeJS.Timeout | null = null;
  private nextClientId = 1;

  constructor(keepAliveIntervalMs = 20_000) {
    this.keepAliveIntervalMs = keepAliveIntervalMs;
  }

  private channelKey(tenantId: string, jobId: string): string {
    return `${tenantId}:${jobId}`;
  }

  subscribe(tenantId: string, jobId: string, res: ServerResponse): () => void {
    const key = this.channelKey(tenantId, jobId);
    let clients = this.channels.get(key);
    if (!clients) {
      clients = new Map<string, SseClient>();
      this.channels.set(key, clients);
    }

    const clientId = String(this.nextClientId++);
    clients.set(clientId, { id: clientId, res });
    this.ensureKeepAlive();

    const unsubscribe = () => {
      const current = this.channels.get(key);
      if (!current) return;
      current.delete(clientId);
      if (current.size === 0) {
        this.channels.delete(key);
      }
      if (this.channels.size === 0 && this.keepAliveTimer) {
        clearInterval(this.keepAliveTimer);
        this.keepAliveTimer = null;
      }
    };

    res.on('close', unsubscribe);
    return unsubscribe;
  }

  broadcast(tenantId: string, jobId: string, event: JobSseEvent): void {
    const clients = this.channels.get(this.channelKey(tenantId, jobId));
    if (!clients || clients.size === 0) return;

    const payload = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
    for (const client of clients.values()) {
      if (!client.res.writableEnded) {
        client.res.write(payload);
      }
    }
  }

  subscriberCount(tenantId: string, jobId: string): number {
    return this.channels.get(this.channelKey(tenantId, jobId))?.size ?? 0;
  }

  closeAll(): void {
    if (this.keepAliveTimer) {
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
    for (const clients of this.channels.values()) {
      for (const client of clients.values()) {
        if (!client.res.writableEnded) {
          client.res.end();
        }
      }
    }
    this.channels.clear();
  }

  private ensureKeepAlive(): void {
    if (this.keepAliveTimer || this.keepAliveIntervalMs <= 0) return;
    this.keepAliveTimer = setInterval(() => {
      for (const clients of this.channels.values()) {
        for (const client of clients.values()) {
          if (!client.res.writableEnded) {
            client.res.write(': keep-alive\n\n');
          }
        }
      }
    }, this.keepAliveIntervalMs);
    this.keepAliveTimer.unref();
  }
}
