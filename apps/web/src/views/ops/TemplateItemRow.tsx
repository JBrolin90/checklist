import { useState } from 'react';
import {
  FREQUENCY_TYPES,
  type FrequencyType,
  type TemplateItemDto,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';

export interface TemplateItemRowProps {
  templateId: string;
  item: TemplateItemDto;
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function TemplateItemRow({ templateId, item, onChanged, onError }: TemplateItemRowProps) {
  const { t } = useLocale();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(item.sourceText);
  const [section, setSection] = useState(item.sectionName ?? '');
  const [instr, setInstr] = useState(item.instructions ?? '');
  const [freq, setFreq] = useState<FrequencyType>(item.frequencyType ?? 'every_visit');
  const [minutes, setMinutes] = useState(item.estimatedMinutes ?? 0);

  const handleSave = async () => {
    if (!text.trim()) return;
    try {
      await api.updateTemplateItem(templateId, item.id, {
        itemKey: item.itemKey,
        sourceLanguage: item.sourceLanguage,
        sourceText: text.trim(),
        sectionName: section.trim() || null,
        instructions: instr.trim() || null,
        frequencyType: freq,
        estimatedMinutes: minutes,
      });
      setEditing(false);
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  if (editing) {
    return (
      <li className="cl-list-item cl-stack" style={{ gap: 'var(--cl-space-1)' }}>
        <div className="cl-row">
          <input className="cl-input" value={text} onChange={(e) => setText(e.target.value)} style={{ flex: 2 }} />
          <input className="cl-input" placeholder={t('opsLead.sectionName')} value={section} onChange={(e) => setSection(e.target.value)} style={{ flex: 1 }} />
          <select className="cl-select" value={freq} onChange={(e) => setFreq(e.target.value as FrequencyType)} style={{ width: 'auto' }}>
            {FREQUENCY_TYPES.filter((f) => f !== 'addon').map((f) => (
              <option key={f} value={f}>{t(`frequency.${f}`)}</option>
            ))}
          </select>
          <input type="number" className="cl-input" min={0} max={240} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} style={{ width: 70 }} />
        </div>
        <div className="cl-row">
          <input className="cl-input" placeholder={t('opsLead.instructions')} value={instr} onChange={(e) => setInstr(e.target.value)} style={{ flex: 1 }} />
          <button type="button" className="cl-btn cl-btn-sm cl-btn-primary" onClick={() => void handleSave()}>{t('common.save')}</button>
          <button type="button" className="cl-btn cl-btn-sm" onClick={() => setEditing(false)}>{t('common.cancel')}</button>
        </div>
      </li>
    );
  }

  return (
    <li className="cl-list-item cl-row-between">
      <span>
        <strong>[{item.sourceLanguage.toUpperCase()}]</strong> {item.sourceText}
        {item.instructions && <span className="cl-muted"> — {item.instructions}</span>}
      </span>
      <span className="cl-row">
        {item.frequencyType && (
          <span className="cl-badge">{t(`frequency.${item.frequencyType}`)}</span>
        )}
        {(item.estimatedMinutes ?? 0) > 0 && (
          <span className="cl-badge">{item.estimatedMinutes} min</span>
        )}
        <span className="cl-mono cl-muted">{item.itemKey}</span>
        <button type="button" className="cl-btn cl-btn-sm" onClick={() => setEditing(true)}>
          {t('common.edit')}
        </button>
      </span>
    </li>
  );
}
