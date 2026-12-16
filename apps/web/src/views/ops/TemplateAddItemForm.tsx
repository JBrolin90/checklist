import { useState, type FormEvent } from 'react';
import {
  FREQUENCY_TYPES,
  SUPPORTED_LOCALES,
  type ChecklistTemplateDto,
  type FrequencyType,
  type SupportedLocale,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';

export interface TemplateAddItemFormProps {
  templates: ChecklistTemplateDto[];
  selectedTemplateId: string;
  itemCount: number;
  onSelectTemplate: (id: string) => void;
  onAdded: () => Promise<void>;
  onError: (msg: string) => void;
}

export function TemplateAddItemForm({
  templates,
  selectedTemplateId,
  itemCount,
  onSelectTemplate,
  onAdded,
  onError,
}: TemplateAddItemFormProps) {
  const { t } = useLocale();
  const [itemKey, setItemKey] = useState('');
  const [itemSection, setItemSection] = useState('');
  const [itemLang, setItemLang] = useState<SupportedLocale>('sv');
  const [itemText, setItemText] = useState('');
  const [itemFreq, setItemFreq] = useState<FrequencyType>('every_visit');
  const [itemMinutes, setItemMinutes] = useState(10);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedTemplateId) return;
    const derivedKey =
      itemKey.trim() ||
      itemText
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 48) ||
      `item_${Date.now()}`;
    try {
      await api.addTemplateItem(selectedTemplateId, {
        itemKey: derivedKey,
        sectionName: itemSection.trim() || null,
        sourceLanguage: itemLang,
        sourceText: itemText.trim(),
        frequencyType: itemFreq,
        cadenceInterval: itemFreq === 'every_n_visits' ? 2 : null,
        cadenceOffset: itemFreq === 'every_n_visits' ? 1 : null,
        calendarUnit: itemFreq === 'calendar' ? 'monthly' : null,
        estimatedMinutes: itemMinutes,
        sortOrder: (itemCount + 1) * 10,
        isActive: true,
      });
      setItemKey('');
      setItemSection('');
      setItemText('');
      await onAdded();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <form className="cl-card cl-stack" onSubmit={(e) => void handleSubmit(e)}>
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
          placeholder="item_key (auto if empty)"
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
      <div className="cl-row">
        <select
          className="cl-select"
          style={{ flex: 1 }}
          value={itemFreq}
          onChange={(e) => setItemFreq(e.target.value as FrequencyType)}
        >
          {FREQUENCY_TYPES.filter((f) => f !== 'addon').map((f) => (
            <option key={f} value={f}>{t(`frequency.${f}`)}</option>
          ))}
        </select>
        <input
          type="number"
          className="cl-input"
          min={0}
          max={480}
          value={itemMinutes}
          onChange={(e) => setItemMinutes(Number(e.target.value))}
          style={{ width: 80 }}
          title={t('opsLead.estimatedMinutes')}
        />
        <button type="submit" className="cl-btn cl-btn-primary" disabled={!selectedTemplateId}>
          {t('common.save')}
        </button>
      </div>
    </form>
  );
}
