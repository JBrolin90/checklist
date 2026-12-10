export type AllowedImageMimeType = 'image/jpeg';

export interface StoredBlob {
  storageKey: string;
  mimeType: AllowedImageMimeType;
  sizeBytes: number;
  sha256: string;
}

export interface StorageProvider {
  put(
    tenantId: string,
    pathHint: string,
    data: Buffer,
    mimeType: AllowedImageMimeType,
  ): Promise<StoredBlob>;
  getStream(storageKey: string): Promise<NodeJS.ReadableStream>;
  exists(storageKey: string): Promise<boolean>;
  delete(storageKey: string): Promise<void>;
}

export interface LocalDiskStorageConfig {
  rootDir: string;
  now?: () => Date;
}
