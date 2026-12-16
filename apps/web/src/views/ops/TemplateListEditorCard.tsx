import { useState, type FormEvent } from 'react';
import {
  SUPPORTED_LOCALES,
  groupChecklistItemsBySection,
  type ChecklistTemplateDto,
  type JobTypeDto,
  type SupportedLocale,
  type TemplateItemDto,
  type TemplateJobTypeLinkDto,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';

export interface TemplateListEditorCardProps {
  templates: ChecklistTemplateDto[];
  jobTypes: JobTypeDto[];
  selectedTemplateId: string;
  items: TemplateItemDto[];
  onSelectTemplate: (id: string) => void;
  onChanged: (selectId?: string) => Promise<void>;
}

export function TemplateListEditorCard({
  templates,
  jobTypes,
  selectedTemplateId,
  items,
  onSelectTemplate,
  onChanged,
}: TemplateListEditorCardProps) {
  const { t } = useLocale();
  const [newName, setNewName] = useState('');
  const [newLang, setNewLang] = useState<SupportedLocale>('sv');
  const [firstItem, setFirstItem] = useState('');
  const [firstSection, setFirstSection] = useState('');
  const [itemKey, setItemKey] = useState('');
  const [itemSection, setItemSection] = useState('');
  const [itemLang, setItemLang] = useState<SupportedLocale>('sv');
  const [itemText, setItemText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const selected = templates.find((tpl) => tpl.id === selectedTemplateId) ?? null;
  const jtMap = new Map(jobTypes.map((jt) => [jt.id, jt]));

  const handleCreateTemplate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.createTemplate({
        name: newName.trim(),
        defaultSourceLanguage: newLang,
        items: [
          {
            itemKey: 'item_1',
            sectionName: firstSection.trim() || null,
            sourceLanguage: newLang,
            sourceText: firstItem.trim(),
            sortOrder: 10,
            isActive: true,
          },
        ],
      });
      setNewName('');
      setFirstItem('');
      setFirstSection('');
      await onChanged(res.template.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleAddItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedTemplateId) return;
    setError(null);
    try {
      await api.addTemplateItem(selectedTemplateId, {
        itemKey: itemKey.trim(),
        sectionName: itemSection.trim() || null,
        sourceLanguage: itemLang,
        sourceText: itemText.trim(),
        sortOrder: (items.length + 1) * 10,
        isActive: true,
      });
      setItemKey('');
      setItemSection('');
      setItemText('');
      await onChanged(selectedTemplateId);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const updateLinks = async (nextLinks: TemplateJobTypeLinkDto[]) => {
    if (!selected) return;
    setError(null);
    try {
      await api.setTemplateJobTypes(selected.id, { jobTypeLinks: nextLinks });
      await onChanged(selected.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const toggleLink = (jobTypeId: string) => {
    if (!selected) return;
    const current = selected.jobTypes ?? [];
    const exists = current.some((l) => l.jobTypeId === jobTypeId);
    const next = exists
      ? current.filter((l) => l.jobTypeId !== jobTypeId)
      : [...current, { jobTypeId, isDefault: false }];
    void updateLinks(next);
  };

  const toggleDefault = (jobTypeId: string) => {
    if (!selected) return;
    const current = selected.jobTypes ?? [];
    const next = current.map((l) =>
      l.jobTypeId === jobTypeId ? { ...l, isDefault: !l.isDefault } : l,
    );
    void updateLinks(next);
  };

  const grouped = groupChecklistItemsBySection(items);

  return (
    <div className="cl-stack">
      {error && <div className="cl-error">{error}</div>}

      <div className="cl-grid-2">
        <form className="cl-card cl-stack" onSubmit={(e) => void handleCreateTemplate(e)}>
          <h3 style={{ margin: 0 }}>{t('opsLead.manageTemplates')}</h3>
          <input
            className="cl-input"
            placeholder="New template name"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <input
            className="cl-input"
            placeholder={`${t('opsLead.sectionName')} (optional)`}
            value={firstSection}
            onChange={(e) => setFirstSection(e.target.value)}
          />
          <div className="cl-row">
            <select
              className="cl-select"
              style={{ width: 'auto' }}
              value={newLang}
              onChange={(e) => setNewLang(e.target.value as SupportedLocale)}
            >
              {SUPPORTED_LOCALES.map((loc) => (
                <option key={loc} value={loc}>{loc.toUpperCase()}</option>
              ))}
            </select>
            <input
              className="cl-input"
              style={{ flex: 1 }}
              placeholder="First item text"
              required
              value={firstItem}
              onChange={(e) => setFirstItem(e.target.value)}
            />
          </div>
          <button type="submit" className="cl-btn cl-btn-primary">{t('common.save')}</button>
        </form>

        <form className="cl-card cl-stack" onSubmit={(e) => void handleAddItem(e)}>
          <h3 style={{ margin: 0 }}>+ Template Item</h3>
          <select
            className="cl-select"
            value={selectedTemplateId}
            onChange={(e) => onSelectTemplate(e.target.value)}
          >
            {templates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name} ({tpl.itemCount ?? 0})
              </option>
            ))}
          </select>
          <div className="cl-row">
            <input
              className="cl-input cl-mono"
              style={{ flex: 1 }}
              placeholder="item_key"
              required
              value={itemKey}
              onChange={(e) => setItemKey(e.target.value)}
            />
            <input
              className="cl-input"
              style={{ flex: 1 }}
              placeholder={`${t('opsLead.sectionName')} (optional)`}
              value={itemSection}
              onChange={(e) => setItemSection(e.target.value)}
            />
          </div>
          <div className="cl-row">
            <select
              className="cl-select"
              style={{ width: 'auto' }}
              value={itemLang}
              onChange={(e) => setItemLang(e.target.value as SupportedLocale)}
            >
              {SUPPORTED_LOCALES.map((loc) => (
                <option key={loc} value={loc}>{loc.toUpperCase()}</option>
              ))}
            </select>
            <input
              className="cl-input"
              style={{ flex: 2 }}
              placeholder="Source text"
              required
              value={itemText}
              onChange={(e) => setItemText(e.target.value)}
            />
          </div>
          <button type="submit" className="cl-btn cl-btn-primary" disabled={!selectedTemplateId}>
            {t('common.save')}
          </button>
        </form>
      </div>

      {selected && (
        <div className="cl-card cl-stack">
          <div className="cl-row-between">
            <h3 style={{ margin: 0 }}>{selected.name}</h3>
            <div className="cl-row">
              {(selected.jobTypes ?? []).map((link) => {
                const jt = jtMap.get(link.jobTypeId);
                return (
                  <span
                    key={link.jobTypeId}
                    className={`cl-badge ${link.isDefault ? 'cl-badge-accent' : ''}`}
                  >
                    {jt?.name ?? link.jobTypeId}
                    {link.isDefault ? ' ★ Default' : ''}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="cl-role-grid">
            {jobTypes.map((jt) => {
              const link = (selected.jobTypes ?? []).find((l) => l.jobTypeId === jt.id);
              return (
                <div key={jt.id} className="cl-row" style={{ gap: 'var(--cl-space-1)' }}>
                  <button
                    type="button"
                    className={`cl-role-chip ${link ? 'cl-role-chip-active' : ''}`}
                    onClick={() => toggleLink(jt.id)}
                  >
                    {jt.name}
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

          <div className="cl-stack">
            {grouped.map((grp) => (
              <div key={grp.key} className="cl-section-group">
                {grp.title && <div className="cl-section-header">{grp.title}</div>}
                <ul className="cl-list">
                  {grp.items.map((item) => (
                    <li key={item.id} className="cl-list-item cl-row-between">
                      <span>
                        <strong>[{item.sourceLanguage.toUpperCase()}]</strong> {item.sourceText}
                      </span>
                      <span className="cl-mono cl-muted">{item.itemKey}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
