import { useState, type FormEvent } from 'react';
import {
  FREQUENCY_TYPES,
  SUPPORTED_LOCALES,
  type FrequencyType,
  type SupportedLocale,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';

export interface SiteAddItemFormProps {
  siteId: string;
  templateId: string;
  onAdded: () => Promise<void>;
  onError: (msg: string) => void;
}

export function SiteAddItemForm({ siteId, templateId, onAdded, onError }: SiteAddItemFormProps) {
  const { t } = useLocale();
  const [addSection, setAddSection] = useState('');
  const [addLang, setAddLang] = useState<SupportedLocale>('sv');
  const [addText, setAddText] = useState('');
  const [addFreq, setAddFreq] = useState<FrequencyType>('every_visit');
  const [addMinutes, setAddMinutes] = useState(10);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.createSiteOverride({
        siteId,
        templateId,
        overrideType: 'add',
        sectionName: addSection.trim() || null,
        sourceLanguage: addLang,
        sourceText: addText.trim(),
        frequencyType: addFreq,
        cadenceInterval: addFreq === 'every_n_visits' ? 2 : null,
        cadenceOffset: addFreq === 'every_n_visits' ? 1 : null,
        calendarUnit: addFreq === 'calendar' ? 'monthly' : null,
        estimatedMinutes: addMinutes,
        sortOrder: 1000,
      });
      setAddSection('');
      setAddText('');
      await onAdded();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <form className="cl-row" onSubmit={(e) => void handleSubmit(e)}>
      <input
        className="cl-input"
        style={{ flex: 1, minWidth: 110 }}
        placeholder={`${t('opsLead.sectionName')} (opt.)`}
        value={addSection}
        onChange={(e) => setAddSection(e.target.value)}
      />
      <select
        className="cl-select"
        style={{ width: 'auto' }}
        value={addLang}
        onChange={(e) => setAddLang(e.target.value as SupportedLocale)}
      >
        {SUPPORTED_LOCALES.map((loc) => (
          <option key={loc} value={loc}>{loc.toUpperCase()}</option>
        ))}
      </select>
      <input
        className="cl-input"
        style={{ flex: 2, minWidth: 150 }}
        placeholder={t('opsLead.addItem')}
        required
        value={addText}
        onChange={(e) => setAddText(e.target.value)}
      />
      <select
        className="cl-select"
        style={{ width: 'auto' }}
        value={addFreq}
        onChange={(e) => setAddFreq(e.target.value as FrequencyType)}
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
        value={addMinutes}
        onChange={(e) => setAddMinutes(Number(e.target.value))}
        style={{ width: 68 }}
      />
      <button type="submit" className="cl-btn cl-btn-primary">
        {t('opsLead.addItem')}
      </button>
    </form>
  );
}
