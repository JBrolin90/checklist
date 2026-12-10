import { useEffect, useState, type ChangeEvent } from 'react';
import type { JobPhotoDto } from '@checklist/shared';
import { apiClient } from '../api/client.js';
import { useLocale } from '../context/LocaleContext.js';

function AuthenticatedPhoto({ photo }: { photo: JobPhotoDto }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    let active = true;
    const url = photo.url ?? `/api/v1/jobs/${photo.jobId}/photos/${photo.id}`;
    void apiClient
      .fetchBlob(url)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (active) setSrc(null);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photo.id, photo.jobId, photo.url]);

  return (
    <div className="cl-list-item cl-stack" style={{ gap: 'var(--cl-space-1)', padding: 'var(--cl-space-2)' }}>
      {src ? (
        <img src={src} alt="Exception" className="cl-photo-thumb" />
      ) : (
        <div className="cl-photo-thumb cl-row" style={{ justifyContent: 'center' }}>
          <span className="cl-muted">JPEG</span>
        </div>
      )}
      <span className="cl-muted">{new Date(photo.createdAt).toLocaleTimeString()}</span>
    </div>
  );
}

async function compressToJpeg(file: File): Promise<Blob> {
  if (file.type === 'image/jpeg' && file.size <= 1_500_000) {
    return file;
  }
  const bitmap = await createImageBitmap(file);
  const maxDim = 1600;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('JPEG compression failed'))),
      'image/jpeg',
      0.78,
    );
  });
}

export interface PhotoGalleryProps {
  photos: JobPhotoDto[];
  canUpload?: boolean;
  onUpload?: (jpegBlob: Blob) => Promise<void>;
}

/**
 * Displays immutable exception photos (no delete action) and optional JPEG upload.
 */
export function PhotoGallery({ photos, canUpload = false, onUpload }: PhotoGalleryProps) {
  const { t } = useLocale();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpload) return;

    setUploading(true);
    setError(null);
    try {
      const jpegBlob = await compressToJpeg(file);
      await onUpload(jpegBlob);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="cl-stack">
      <div className="cl-row-between">
        <h3 style={{ margin: 0 }}>{t('customer.exceptionPhotos')}</h3>
        {canUpload && onUpload && (
          <label className="cl-btn cl-btn-sm">
            {uploading ? t('employee.photoUploading') : t('employee.addPhoto')}
            <input
              type="file"
              accept="image/jpeg,image/*"
              style={{ display: 'none' }}
              disabled={uploading}
              onChange={(e) => void handleFileChange(e)}
            />
          </label>
        )}
      </div>

      {canUpload && <span className="cl-muted">{t('employee.photoImmutableHint')}</span>}
      {error && <div className="cl-error">{error}</div>}

      {photos.length === 0 ? (
        <p className="cl-muted" style={{ margin: 0 }}>
          {t('common.empty')}
        </p>
      ) : (
        <div className="cl-photo-grid">
          {photos.map((photo) => (
            <AuthenticatedPhoto key={photo.id} photo={photo} />
          ))}
        </div>
      )}
    </div>
  );
}
