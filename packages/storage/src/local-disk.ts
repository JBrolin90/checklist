import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type {
  AllowedImageMimeType,
  LocalDiskStorageConfig,
  StorageProvider,
  StoredBlob,
} from './types.js';

const TENANT_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

function isEnoent(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 'ENOENT'
  );
}

export function buildPartitionedStorageKey(tenantId: string, now: Date): string {
  if (!TENANT_ID_PATTERN.test(tenantId)) {
    throw new Error(`Invalid tenantId for storage key: "${tenantId}"`);
  }
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const id = randomUUID();
  return `${tenantId}/${year}/${month}/${id}.jpg`;
}

export class LocalDiskStorageProvider implements StorageProvider {
  private readonly rootDir: string;
  private readonly now: () => Date;

  constructor(config: LocalDiskStorageConfig) {
    if (!config.rootDir || config.rootDir.trim().length === 0) {
      throw new Error('LocalDiskStorageProvider requires a non-empty rootDir');
    }
    this.rootDir = path.resolve(config.rootDir);
    this.now = config.now ?? (() => new Date());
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
    const fullPath = this.resolveSafePath(storageKey);

    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, data);

    const sha256 = createHash('sha256').update(data).digest('hex');
    return {
      storageKey,
      mimeType,
      sizeBytes: data.byteLength,
      sha256,
    };
  }

  async getStream(storageKey: string): Promise<NodeJS.ReadableStream> {
    const fullPath = this.resolveSafePath(storageKey);
    await access(fullPath);
    return createReadStream(fullPath);
  }

  async exists(storageKey: string): Promise<boolean> {
    const fullPath = this.resolveSafePath(storageKey);
    try {
      await access(fullPath);
      return true;
    } catch (err: unknown) {
      if (isEnoent(err)) {
        return false;
      }
      throw err;
    }
  }

  async delete(storageKey: string): Promise<void> {
    const fullPath = this.resolveSafePath(storageKey);
    try {
      await unlink(fullPath);
    } catch (err: unknown) {
      if (!isEnoent(err)) {
        throw err;
      }
    }
  }

  private resolveSafePath(storageKey: string): string {
    if (
      storageKey.length === 0 ||
      storageKey.includes('\0') ||
      storageKey.startsWith('/') ||
      storageKey.startsWith('\\')
    ) {
      throw new Error(`Path traversal rejected: "${storageKey}"`);
    }

    const normalizedSegments = storageKey.replace(/\\/g, '/').split('/');
    if (normalizedSegments.some((seg) => seg === '' || seg === '.' || seg === '..')) {
      throw new Error(`Path traversal rejected: "${storageKey}"`);
    }

    const candidate = path.resolve(this.rootDir, ...normalizedSegments);
    const rel = path.relative(this.rootDir, candidate);
    if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new Error(`Path traversal rejected: "${storageKey}"`);
    }

    return candidate;
  }
}
