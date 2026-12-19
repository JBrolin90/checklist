import { useState } from 'react';
import { useLocale } from '../../../context/LocaleContext.js';

export interface ItemEditorDeleteActionProps {
  linkedCount: number;
  disabled: boolean;
  onConfirmDelete: () => Promise<void>;
}

export function ItemEditorDeleteAction({
  linkedCount,
  disabled,
  onConfirmDelete,
}: ItemEditorDeleteActionProps) {
  const { t } = useLocale();
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        className="cl-btn cl-btn-danger"
        disabled={disabled}
        onClick={() => setConfirming(true)}
      >
        {t('library.deleteItem')}
      </button>
    );
  }

  return (
    <div className="cl-banner-warn cl-stack" style={{ gap: 6, width: '100%' }}>
      <span>
        {t('library.deleteConfirm')}
        {linkedCount > 0 ? ` (${linkedCount})` : ''}
      </span>
      <div className="cl-row">
        <button
          type="button"
          className="cl-btn cl-btn-danger cl-btn-sm"
          disabled={disabled}
          onClick={() => void onConfirmDelete()}
        >
          {t('library.deleteConfirmBtn')}
        </button>
        <button
          type="button"
          className="cl-btn cl-btn-sm"
          disabled={disabled}
          onClick={() => setConfirming(false)}
        >
          {t('common.cancel')}
        </button>
      </div>
    </div>
  );
}
