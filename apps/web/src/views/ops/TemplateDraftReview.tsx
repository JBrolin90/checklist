import {
  SUPPORTED_LOCALES,
  type JobTypeDto,
  type SupportedLocale,
  type TemplateImportItemDto,
  type TemplateJobTypeLinkDto,
} from '@checklist/shared';
import { useLocale } from '../../context/LocaleContext.js';

export interface DraftTemplateState {
  extractedFormat: string;
  templateName: string;
  defaultSourceLanguage: SupportedLocale;
  links: TemplateJobTypeLinkDto[];
  items: TemplateImportItemDto[];
}

export interface TemplateDraftReviewProps {
  draft: DraftTemplateState;
  jobTypes: JobTypeDto[];
  saving: boolean;
  onChange: (next: DraftTemplateState) => void;
  onSave: () => void;
  onCancel: () => void;
}

export function TemplateDraftReview({
  draft,
  jobTypes,
  saving,
  onChange,
  onSave,
  onCancel,
}: TemplateDraftReviewProps) {
  const { t } = useLocale();

  const toggleJobType = (jobTypeId: string) => {
    const exists = draft.links.some((l) => l.jobTypeId === jobTypeId);
    onChange({
      ...draft,
      links: exists
        ? draft.links.filter((l) => l.jobTypeId !== jobTypeId)
        : [...draft.links, { jobTypeId, isDefault: false }],
    });
  };

  const toggleDefault = (jobTypeId: string) => {
    onChange({
      ...draft,
      links: draft.links.map((l) =>
        l.jobTypeId === jobTypeId ? { ...l, isDefault: !l.isDefault } : l,
      ),
    });
  };

  const updateItem = (idx: number, patch: Partial<TemplateImportItemDto>) => {
    onChange({
      ...draft,
      items: draft.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    });
  };

  return (
    <div className="cl-stack">
      <div className="cl-banner-info">
        Parsed ({draft.extractedFormat}) — {draft.items.length} items ready for review.
      </div>
      <div className="cl-grid-2">
        <label className="cl-label">
          Template Name
          <input
            className="cl-input"
            value={draft.templateName}
            onChange={(e) => onChange({ ...draft, templateName: e.target.value })}
          />
        </label>
        <label className="cl-label">
          Default Language
          <select
            className="cl-select"
            value={draft.defaultSourceLanguage}
            onChange={(e) =>
              onChange({ ...draft, defaultSourceLanguage: e.target.value as SupportedLocale })
            }
          >
            {SUPPORTED_LOCALES.map((loc) => (
              <option key={loc} value={loc}>{loc.toUpperCase()}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="cl-stack" style={{ gap: 'var(--cl-space-1)' }}>
        <span className="cl-muted">{t('opsLead.templateJobTypes')}</span>
        <div className="cl-role-grid">
          {jobTypes.map((jt) => {
            const link = draft.links.find((l) => l.jobTypeId === jt.id);
            return (
              <div key={jt.id} className="cl-row" style={{ gap: 'var(--cl-space-1)' }}>
                <button
                  type="button"
                  className={`cl-role-chip ${link ? 'cl-role-chip-active' : ''}`}
                  onClick={() => toggleJobType(jt.id)}
                >
                  {jt.translatedName ?? jt.name} ({jt.code})
                </button>
                {link && (
                  <label className="cl-muted" style={{ display: 'inline-flex', gap: 4 }}>
                    <input
                      type="checkbox"
                      checked={link.isDefault}
                      onChange={() => toggleDefault(jt.id)}
                    />
                    {t('opsLead.defaultForJobType')}
                  </label>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <ul className="cl-list">
        {draft.items.map((item, idx) => (
          <li key={`${item.itemKey}-${idx}`} className="cl-list-item cl-row">
            <input
              className="cl-input"
              style={{ flex: 1, minWidth: 120 }}
              placeholder={t('opsLead.sectionName')}
              value={item.sectionName ?? ''}
              onChange={(e) => updateItem(idx, { sectionName: e.target.value || null })}
            />
            <select
              className="cl-select"
              style={{ width: 'auto' }}
              value={item.sourceLanguage}
              onChange={(e) =>
                updateItem(idx, { sourceLanguage: e.target.value as SupportedLocale })
              }
            >
              {SUPPORTED_LOCALES.map((loc) => (
                <option key={loc} value={loc}>{loc.toUpperCase()}</option>
              ))}
            </select>
            <input
              className="cl-input"
              style={{ flex: 3, minWidth: 200 }}
              value={item.sourceText}
              onChange={(e) => updateItem(idx, { sourceText: e.target.value })}
            />
            <button
              type="button"
              className="cl-btn cl-btn-sm cl-btn-danger"
              onClick={() =>
                onChange({ ...draft, items: draft.items.filter((_, i) => i !== idx) })
              }
            >
              {t('common.delete')}
            </button>
          </li>
        ))}
      </ul>

      <div className="cl-row-between">
        <button
          type="button"
          className="cl-btn cl-btn-sm"
          onClick={() =>
            onChange({
              ...draft,
              items: [
                ...draft.items,
                {
                  itemKey: `item_${draft.items.length + 1}`,
                  sectionName: null,
                  sourceLanguage: draft.defaultSourceLanguage,
                  sourceText: '',
                  sortOrder: (draft.items.length + 1) * 10,
                },
              ],
            })
          }
        >
          + Row
        </button>
        <div className="cl-row">
          <button type="button" className="cl-btn" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="cl-btn cl-btn-primary"
            disabled={saving || !draft.templateName.trim() || draft.items.length === 0}
            onClick={onSave}
          >
            {saving ? t('common.loading') : t('common.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
