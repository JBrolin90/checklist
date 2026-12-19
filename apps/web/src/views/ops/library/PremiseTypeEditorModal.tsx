import { useState, type FormEvent } from 'react';
import type { ChecklistTemplateDto, RoomCategory } from '@checklist/shared';
import { api } from '../../../api/endpoints.js';
import { useLocale } from '../../../context/LocaleContext.js';

export interface PremiseTypeEditorModalProps {
  template: ChecklistTemplateDto | null;
  allTemplates: ChecklistTemplateDto[];
  onClose: () => void;
  onSaved: (selectedId?: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function PremiseTypeEditorModal({
  template,
  allTemplates,
  onClose,
  onSaved,
  onError,
}: PremiseTypeEditorModalProps) {
  const { locale, t } = useLocale();
  const isEditing = template !== null;
  const sourceLang = template?.defaultSourceLanguage ?? 'sv';
  const isNonSourceLocale = isEditing && locale !== sourceLang;

  const [name, setName] = useState(
    isEditing ? (template.translatedName ?? template.name) : '',
  );
  const [description, setDescription] = useState(
    isEditing ? (template.translatedDescription ?? template.description ?? '') : '',
  );
  const [category, setCategory] = useState<RoomCategory>(template?.category ?? 'residential');
  const [parentId, setParentId] = useState(template?.parentTemplateId ?? '');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (isEditing) {
        await api.updateTemplate(template.id, {
          editingLanguage: locale,
          name: name.trim(),
          description: description.trim() || null,
          category,
          parentTemplateId: parentId || null,
        });
        await onSaved(template.id);
      } else {
        const res = await api.createTemplate({
          name: name.trim(),
          description: description.trim() || null,
          category,
          parentTemplateId: parentId || null,
          defaultSourceLanguage: locale,
          items: [],
        });
        await onSaved(res.template.id);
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
      await api.deleteTemplate(template.id);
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
            {isEditing ? t('library.editPremiseType') : t('library.newPremiseType')}
          </h3>
          <span className="cl-badge">
            {t('library.editingInLanguage')}: {locale.toUpperCase()}
          </span>
        </div>

        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">Name (e.g. 2 ROK, Litet kontor)</span>
          <input
            className="cl-input"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {isNonSourceLocale && (
            <span className="cl-muted">
              {t('library.canonicalSource')}: {template.name}
            </span>
          )}
        </label>

        <div className="cl-grid-2">
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">Type</span>
            <select
              className="cl-select"
              value={category}
              onChange={(e) => setCategory(e.target.value as RoomCategory)}
            >
              <option value="residential">{t('library.residentialGroup')}</option>
              <option value="commercial">
                {t('library.commercialGroup')} — {t('library.officesSubgroup')}
              </option>
              <option value="property">
                {t('library.commercialGroup')} — {t('library.propertiesSubgroup')}
              </option>
            </select>
          </label>
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('library.inheritsFrom')}</span>
            <select
              className="cl-select"
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
            >
              <option value="">None</option>
              {allTemplates
                .filter((tpl) => tpl.isActive && (!template || tpl.id !== template.id))
                .map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.translatedName ?? tpl.name}
                  </option>
                ))}
            </select>
          </label>
        </div>

        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">Description</span>
          <input
            className="cl-input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          {isNonSourceLocale && template.description && (
            <span className="cl-muted">
              {t('library.canonicalSource')}: {template.description}
            </span>
          )}
        </label>

        {confirmDelete && isEditing && (
          <div className="cl-banner-warn cl-stack" style={{ gap: 6 }}>
            <span>{t('library.deletePremiseTypeConfirm')}</span>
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
              {t('library.deletePremiseType')}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
