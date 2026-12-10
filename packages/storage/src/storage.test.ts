import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InMemoryStorageProvider, LocalDiskStorageProvider } from './index.js';

async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

describe('@checklist/storage', () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(path.join(tmpdir(), 'checklist-storage-test-'));
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  it('LocalDiskStorageProvider puts, streams, checks existence, computes SHA-256, and deletes', async () => {
    const fixedDate = new Date('2026-04-15T10:00:00.000Z');
    const storage = new LocalDiskStorageProvider({
      rootDir: tempRoot,
      now: () => fixedDate,
    });

    const payload = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x10, 0x20, 0x30, 0xff, 0xd9]);
    const expectedSha = createHash('sha256').update(payload).digest('hex');

    const stored = await storage.put('tenant-abc', 'photo.jpg', payload, 'image/jpeg');
    expect(stored.mimeType).toBe('image/jpeg');
    expect(stored.sizeBytes).toBe(payload.byteLength);
    expect(stored.sha256).toBe(expectedSha);
    expect(stored.storageKey).toMatch(/^tenant-abc\/2026\/04\/[0-9a-f-]{36}\.jpg$/);

    expect(await storage.exists(stored.storageKey)).toBe(true);
    expect(await storage.exists('tenant-abc/2026/04/nonexistent.jpg')).toBe(false);

    const stream = await storage.getStream(stored.storageKey);
    const readBack = await streamToBuffer(stream);
    expect(readBack.equals(payload)).toBe(true);

    await storage.delete(stored.storageKey);
    expect(await storage.exists(stored.storageKey)).toBe(false);

    // Idempotent delete
    await expect(storage.delete(stored.storageKey)).resolves.toBeUndefined();
  });

  it('LocalDiskStorageProvider strictly rejects path-traversal attempts', async () => {
    const storage = new LocalDiskStorageProvider({ rootDir: tempRoot });

    const maliciousKeys = [
      '../escape.jpg',
      'tenant/../../etc/passwd',
      '/etc/passwd',
      '\\windows\\system32\\config',
      'tenant/2026/04/../../../secret.jpg',
      'tenant/2026/04/file\0.jpg',
      '',
    ];

    for (const key of maliciousKeys) {
      await expect(storage.exists(key)).rejects.toThrow(/traversal/i);
      await expect(storage.getStream(key)).rejects.toThrow(/traversal/i);
      await expect(storage.delete(key)).rejects.toThrow(/traversal/i);
    }

    await expect(
      storage.put('../evil', 'x.jpg', Buffer.from('abc'), 'image/jpeg'),
    ).rejects.toThrow(/Invalid tenantId/i);
  });

  it('InMemoryStorageProvider supports put, getStream, exists, delete, and SHA-256', async () => {
    const storage = new InMemoryStorageProvider({
      now: () => new Date('2026-11-02T08:30:00.000Z'),
    });
    const payload = Buffer.from('fake-jpeg-bytes');
    const expectedSha = createHash('sha256').update(payload).digest('hex');

    const stored = await storage.put('t1', 'hint.jpg', payload, 'image/jpeg');
    expect(stored.storageKey).toMatch(/^t1\/2026\/11\/[0-9a-f-]{36}\.jpg$/);
    expect(stored.sha256).toBe(expectedSha);
    expect(stored.sizeBytes).toBe(payload.byteLength);

    expect(await storage.exists(stored.storageKey)).toBe(true);
    const readBack = await streamToBuffer(await storage.getStream(stored.storageKey));
    expect(readBack.equals(payload)).toBe(true);

    await storage.delete(stored.storageKey);
    expect(await storage.exists(stored.storageKey)).toBe(false);
    await expect(storage.getStream(stored.storageKey)).rejects.toThrow(/not found/i);
  });
});
