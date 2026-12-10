export const PHOTO_RETENTION_MS = 48 * 60 * 60 * 1000; // 2 days
export const PHOTO_MAX_WIDTH = 1600;
export const PHOTO_JPEG_QUALITY = 0.72;
export const PHOTO_SANDBOX_SUBDIR = 'checklist_photos/';
const MANIFEST_FILENAME = 'manifest.json';

export interface PhotoManifestEntry {
  photoId: string;
  localUri: string;
  jobId: string;
  jobChecklistItemId: string | null;
  capturedAt: string;
  syncedAt: string | null;
}

export interface PurgePlan {
  toDelete: PhotoManifestEntry[];
  toKeep: PhotoManifestEntry[];
  pendingUnsyncedCount: number;
}

/**
 * Pure BYOD photo hygiene planner:
 * - NEVER deletes entries with `syncedAt === null` (unsynced photos are preserved regardless of age).
 * - Purges confirmed-synced entries (`syncedAt !== null`) older than `retentionMs` (default 48h).
 * - Reports `pendingUnsyncedCount` so the UI shows a visible warning banner until all photos sync.
 */
export function computePurgePlan(
  entries: readonly PhotoManifestEntry[],
  nowMs: number,
  retentionMs: number = PHOTO_RETENTION_MS,
): PurgePlan {
  const toDelete: PhotoManifestEntry[] = [];
  const toKeep: PhotoManifestEntry[] = [];
  let pendingUnsyncedCount = 0;

  for (const entry of entries) {
    if (entry.syncedAt === null) {
      pendingUnsyncedCount += 1;
      toKeep.push(entry);
      continue;
    }

    const referenceTimeMs = Date.parse(entry.syncedAt) || Date.parse(entry.capturedAt);
    const ageMs = nowMs - referenceTimeMs;
    if (!Number.isNaN(ageMs) && ageMs >= retentionMs) {
      toDelete.push(entry);
    } else {
      toKeep.push(entry);
    }
  }

  return { toDelete, toKeep, pendingUnsyncedCount };
}

export interface PhotoSandboxStats {
  totalTracked: number;
  pendingUnsyncedCount: number;
  purgedCount: number;
}

async function getFsModule() {
  return import('expo-file-system/legacy');
}

async function getImageManipulatorModule() {
  return import('expo-image-manipulator');
}

async function ensureSandboxDir(): Promise<string> {
  const FileSystem = await getFsModule();
  const base = FileSystem.documentDirectory;
  if (!base) {
    throw new Error('App documentDirectory is unavailable');
  }
  const dir = `${base}${PHOTO_SANDBOX_SUBDIR}`;
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir;
}

async function readManifest(dir: string): Promise<PhotoManifestEntry[]> {
  const FileSystem = await getFsModule();
  const manifestUri = `${dir}${MANIFEST_FILENAME}`;
  const info = await FileSystem.getInfoAsync(manifestUri);
  if (!info.exists) return [];
  try {
    const raw = await FileSystem.readAsStringAsync(manifestUri);
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as PhotoManifestEntry[]) : [];
  } catch {
    return [];
  }
}

async function writeManifest(dir: string, entries: PhotoManifestEntry[]): Promise<void> {
  const FileSystem = await getFsModule();
  const manifestUri = `${dir}${MANIFEST_FILENAME}`;
  await FileSystem.writeAsStringAsync(manifestUri, JSON.stringify(entries, null, 2));
}

function createLocalPhotoId(): string {
  return `photo_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Compresses a captured camera image to JPEG (maxWidth 1600, quality 0.72) and stores it
 * strictly inside the app's private `documentDirectory/checklist_photos/` sandbox.
 * Never writes to the device's personal camera roll or media library.
 */
export async function savePhotoToSandbox(
  sourceUri: string,
  jobId: string,
  jobChecklistItemId: string | null = null,
): Promise<PhotoManifestEntry> {
  const [FileSystem, ImageManipulator] = await Promise.all([
    getFsModule(),
    getImageManipulatorModule(),
  ]);
  const dir = await ensureSandboxDir();
  const manipulated = await ImageManipulator.manipulateAsync(
    sourceUri,
    [{ resize: { width: PHOTO_MAX_WIDTH } }],
    { compress: PHOTO_JPEG_QUALITY, format: ImageManipulator.SaveFormat.JPEG },
  );

  const photoId = createLocalPhotoId();
  const localUri = `${dir}${photoId}.jpg`;
  await FileSystem.copyAsync({ from: manipulated.uri, to: localUri });

  // Clean up temporary camera/manipulator cache copies if distinct
  if (manipulated.uri !== localUri) {
    await FileSystem.deleteAsync(manipulated.uri, { idempotent: true });
  }

  const entry: PhotoManifestEntry = {
    photoId,
    localUri,
    jobId,
    jobChecklistItemId,
    capturedAt: new Date().toISOString(),
    syncedAt: null,
  };

  const entries = await readManifest(dir);
  entries.push(entry);
  await writeManifest(dir, entries);
  return entry;
}

export async function markPhotoSynced(photoId: string, syncedAt = new Date().toISOString()): Promise<void> {
  const dir = await ensureSandboxDir();
  const entries = await readManifest(dir);
  const next = entries.map((e) => (e.photoId === photoId ? { ...e, syncedAt } : e));
  await writeManifest(dir, next);
}

export async function getUnsyncedPhotos(jobId?: string): Promise<PhotoManifestEntry[]> {
  const dir = await ensureSandboxDir();
  const entries = await readManifest(dir);
  return entries.filter((e) => e.syncedAt === null && (!jobId || e.jobId === jobId));
}

export async function purgeExpiredSyncedPhotos(
  nowMs: number = Date.now(),
  retentionMs: number = PHOTO_RETENTION_MS,
): Promise<PhotoSandboxStats> {
  const FileSystem = await getFsModule();
  const dir = await ensureSandboxDir();
  const entries = await readManifest(dir);
  const plan = computePurgePlan(entries, nowMs, retentionMs);

  for (const expired of plan.toDelete) {
    await FileSystem.deleteAsync(expired.localUri, { idempotent: true });
  }
  if (plan.toDelete.length > 0) {
    await writeManifest(dir, plan.toKeep);
  }

  return {
    totalTracked: plan.toKeep.length,
    pendingUnsyncedCount: plan.pendingUnsyncedCount,
    purgedCount: plan.toDelete.length,
  };
}
