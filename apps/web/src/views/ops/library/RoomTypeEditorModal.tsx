import { useState, type FormEvent } from 'react';
import {
  ROOM_CATEGORIES,
  type RoomBlockDto,
  type RoomCategory,
} from '@checklist/shared';
import { catalogApi } from '../../../api/catalog-endpoints.js';
import { useLocale } from '../../../context/LocaleContext.js';

export interface RoomTypeEditorModalProps {
  block: RoomBlockDto | null;
  allBlocks: RoomBlockDto[];
  onClose: () => void;
  onSaved: (selectedId?: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function RoomTypeEditorModal({
  block,
  allBlocks,
  onClose,
  onSaved,
  onError,
}: RoomTypeEditorModalProps) {
  const { locale, t } = useLocale();
  const isEditing = block !== null;
  const isNonSourceLocale = isEditing && locale !== block.sourceLanguage;

  const [code, setCode] = useState(block?.code ?? '');
  const [name, setName] = useState(isEditing ? (block.translatedName ?? block.name) : '');
  const [parentId, setParentId] = useState(block?.parentRoomBlockId ?? '');
  const [category, setCategory] = useState<RoomCategory>(block?.category ?? 'residential');
  const [baseMinutes, setBaseMinutes] = useState(block?.baseMinutes ?? 5);
  const [instructions, setInstructions] = useState(
    isEditing ? (block.translatedInstructions ?? block.instructions ?? '') : '',
  );
  const [prerequisites, setPrerequisites] = useState(
    isEditing ? (block.translatedPrerequisites ?? block.prerequisites ?? '') : '',
  );
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (isEditing) {
        await catalogApi.updateRoomBlock(block.id, {
          editingLanguage: locale,
          parentRoomBlockId: parentId || null,
          name: name.trim(),
          category,
          baseMinutes,
          instructions: instructions.trim() || null,
          prerequisites: prerequisites.trim() || null,
        });
        await onSaved(block.id);
      } else {
        const res = await catalogApi.createRoomBlock({
          code: code.trim(),
          parentRoomBlockId: parentId || null,
          name: name.trim(),
          category,
          baseMinutes,
          instructions: instructions.trim() || null,
          prerequisites: prerequisites.trim() || null,
          sourceLanguage: locale,
        });
        await onSaved(res.roomBlock.id);
      }
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!isEditing) return;
    setSaving(true);
    try {
      await catalogApi.deleteRoomBlock(block.id);
      await onSaved('');
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="cl-modal-backdrop" onClick={onClose}>
      <form
        className="cl-card cl-modal-card cl-stack"
        style={{ maxWidth: 520, width: '100%' }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div className="cl-row-between">
          <h3 style={{ margin: 0 }}>
            {isEditing ? t('library.editRoomType') : t('library.newRoomType')}
          </h3>
          <span className="cl-badge">
            {t('library.editingInLanguage')}: {locale.toUpperCase()}
          </span>
        </div>

        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('library.itemCode')}</span>
          <input
            className="cl-input cl-mono"
            placeholder="e.g. balkong"
            required
            disabled={isEditing}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>

        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('opsLead.roomName')}</span>
          <input
            className="cl-input"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {isNonSourceLocale && (
            <span className="cl-muted">
              {t('library.canonicalSource')}: {block.name}
            </span>
          )}
        </label>

        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('library.inheritsFrom')}</span>
          <select
            className="cl-select"
            value={parentId}
            onChange={(e) => setParentId(e.target.value)}
          >
            <option value="">{t('library.noParentRoom')}</option>
            {allBlocks
              .filter((b) => b.isActive && (!block || b.id !== block.id))
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.translatedName ?? b.name} ({b.code})
                </option>
              ))}
          </select>
        </label>

        <div className="cl-grid-2">
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">Category</span>
            <select
              className="cl-select"
              value={category}
              onChange={(e) => setCategory(e.target.value as RoomCategory)}
            >
              {ROOM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`roomCategory.${c}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('library.roomBaseMin')}</span>
            <input
              type="number"
              className="cl-input"
              min={0}
              max={1440}
              value={baseMinutes}
              onChange={(e) => setBaseMinutes(Number(e.target.value))}
            />
          </label>
        </div>

        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('opsLead.instructions')}</span>
          <input
            className="cl-input"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
          />
        </label>

        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('opsLead.prerequisites')}</span>
          <input
            className="cl-input"
            value={prerequisites}
            onChange={(e) => setPrerequisites(e.target.value)}
          />
        </label>

        {confirmDelete && isEditing && (
          <div className="cl-banner-warn cl-stack" style={{ gap: 6 }}>
            <span>
              {t('library.deleteRoomTypeConfirm')}
              {block.linkedItemCount ? ` (${block.linkedItemCount})` : ''}
            </span>
            <div className="cl-row">
              <button
                type="button"
                className="cl-btn cl-btn-danger cl-btn-sm"
                disabled={saving}
                onClick={() => void handleDelete()}
              >
                {t('library.deleteConfirmBtn')}
              </button>
              <button
                type="button"
                className="cl-btn cl-btn-sm"
                disabled={saving}
                onClick={() => setConfirmDelete(false)}
              >
                {t('common.cancel')}
              </button>
            </div>
          </div>
        )}

        <div className="cl-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div className="cl-row">
            <button type="submit" className="cl-btn cl-btn-primary" disabled={saving}>
              {t('common.save')}
            </button>
            <button type="button" className="cl-btn" onClick={onClose} disabled={saving}>
              {t('common.cancel')}
            </button>
          </div>
          {isEditing && !confirmDelete && (
            <button
              type="button"
              className="cl-btn cl-btn-danger"
              disabled={saving}
              onClick={() => setConfirmDelete(true)}
            >
              {t('library.deleteRoomType')}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
