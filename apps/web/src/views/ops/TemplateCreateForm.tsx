import { useState, type FormEvent } from 'react';
import {
  SUPPORTED_LOCALES,
  type ChecklistTemplateDto,
  type SupportedLocale,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';

export interface TemplateCreateFormProps {
  templates: ChecklistTemplateDto[];
  onCreated: (newId: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function TemplateCreateForm({ templates, onCreated, onError }: TemplateCreateFormProps) {
  const { t } = useLocale();
  const [newName, setNewName] = useState('');
  const [parentId, setParentId] = useState('');
  const [newLang, setNewLang] = useState<SupportedLocale>('sv');
  const [firstItem, setFirstItem] = useState('');
  const [firstSection, setFirstSection] = useState('');
  const [estMin, setEstMin] = useState(10);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.createTemplate({
        name: newName.trim(),
        parentTemplateId: parentId || null,
        defaultSourceLanguage: newLang,
        items: firstItem.trim()
          ? [
              {
                itemKey: 'item_1',
                sectionName: firstSection.trim() || null,
                sourceLanguage: newLang,
                sourceText: firstItem.trim(),
                estimatedMinutes: estMin,
                sortOrder: 10,
                isActive: true,
              },
            ]
          : [],
      });
      setNewName('');
      setParentId('');
      setFirstItem('');
      setFirstSection('');
      await onCreated(res.template.id);
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <form className="cl-card cl-stack" onSubmit={(e) => void handleSubmit(e)}>
      <h3 style={{ margin: 0 }}>{t('opsLead.manageTemplates')}</h3>
      <input
        className="cl-input"
        placeholder="New template name"
        required
        value={newName}
        onChange={(e) => setNewName(e.target.value)}
      />
      <select className="cl-select" value={parentId} onChange={(e) => setParentId(e.target.value)}>
        <option value="">{t('opsLead.parentTemplate')}: None</option>
        {templates.map((tpl) => (
          <option key={tpl.id} value={tpl.id}>{tpl.name}</option>
        ))}
      </select>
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
          placeholder={parentId ? 'Optional extra item text' : 'First item text'}
          required={!parentId}
          value={firstItem}
          onChange={(e) => setFirstItem(e.target.value)}
        />
        <input
          type="number"
          className="cl-input"
          min={0}
          max={480}
          value={estMin}
          onChange={(e) => setEstMin(Number(e.target.value))}
          style={{ width: 70 }}
          title={t('opsLead.estimatedMinutes')}
        />
      </div>
      <button type="submit" className="cl-btn cl-btn-primary">{t('common.save')}</button>
    </form>
  );
}
