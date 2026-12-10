import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { buildPartitionedStorageKey } from './local-disk.js';
import type { AllowedImageMimeType, StorageProvider, StoredBlob } from './types.js';

export class InMemoryStorageProvider implements StorageProvider {
  private readonly blobs = new Map<string, Buffer>();
  private readonly now: () => Date;

  constructor(options?: { now?: () => Date }) {
    this.now = options?.now ?? (() => new Date());
  }

  async put(
    tenantId: string,
    _pathHint: string,
    data: Buffer,
    mimeType: AllowedImageMimeType,
  ): Promise<StoredBlob> {
    if (mimeType !== 'image/jpeg') {
      throw new Error(`Unsupported mimeType: "${String(mimeType)}"`);
    }

    const storageKey = buildPartitionedStorageKey(tenantId, this.now());
    const copy = Buffer.from(data);
    this.blobs.set(storageKey, copy);

    const sha256 = createHash('sha256').update(copy).digest('hex');
    return {
      storageKey,
      mimeType,
      sizeBytes: copy.byteLength,
      sha256,
    };
  }

  async getStream(storageKey: string): Promise<NodeJS.ReadableStream> {
    const blob = this.blobs.get(storageKey);
    if (!blob) {
      throw new Error(`Storage object not found: "${storageKey}"`);
    }
    return Readable.from([Buffer.from(blob)]);
  }

  async exists(storageKey: string): Promise<boolean> {
    return this.blobs.has(storageKey);
  }

  async delete(storageKey: string): Promise<void> {
    this.blobs.delete(storageKey);
  }
}
