import { useState } from 'react';
import {
  FREQUENCY_TYPES,
  type FrequencyType,
  type RoomBlockItemDto,
} from '@checklist/shared';
import { catalogApi } from '../../api/catalog-endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';

export interface RoomBlockItemRowProps {
  blockId: string;
  item: RoomBlockItemDto;
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function RoomBlockItemRow({ blockId, item, onChanged, onError }: RoomBlockItemRowProps) {
  const { locale, t } = useLocale();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(item.sourceText);
  const [instr, setInstr] = useState(item.instructions ?? '');
  const [prereq, setPrereq] = useState(item.prerequisites ?? '');
  const [freq, setFreq] = useState<FrequencyType>(item.frequencyType);
  const [minutes, setMinutes] = useState(item.estimatedMinutes);

  const handleSave = async () => {
    if (!text.trim()) return;
    try {
      await catalogApi.updateRoomBlockItem(blockId, item.id, {
        sourceText: text.trim(),
        instructions: instr.trim() || null,
        prerequisites: prereq.trim() || null,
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
          <select className="cl-select" value={freq} onChange={(e) => setFreq(e.target.value as FrequencyType)} style={{ width: 'auto' }}>
            {FREQUENCY_TYPES.filter((f) => f !== 'addon').map((f) => (
              <option key={f} value={f}>{t(`frequency.${f}`)}</option>
            ))}
          </select>
          <input type="number" className="cl-input" min={0} max={240} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} style={{ width: 70 }} />
        </div>
        <div className="cl-row">
          <input className="cl-input" placeholder={t('opsLead.instructions')} value={instr} onChange={(e) => setInstr(e.target.value)} style={{ flex: 1 }} />
          <input className="cl-input" placeholder={t('opsLead.prerequisites')} value={prereq} onChange={(e) => setPrereq(e.target.value)} style={{ flex: 1 }} />
          <button type="button" className="cl-btn cl-btn-sm cl-btn-primary" onClick={() => void handleSave()}>{t('common.save')}</button>
          <button type="button" className="cl-btn cl-btn-sm" onClick={() => setEditing(false)}>{t('common.cancel')}</button>
        </div>
      </li>
    );
  }

  const displayText = item.translatedText ?? item.sourceText;
  const displayInstr = item.translatedInstructions ?? item.instructions;
  const displayPrereq = item.translatedPrerequisites ?? item.prerequisites;

  return (
    <li className="cl-list-item cl-row-between">
      <div className="cl-stack" style={{ gap: 2 }}>
        <span>
          <strong>{displayText}</strong>
          {displayText !== item.sourceText && (
            <span className="cl-muted" style={{ marginLeft: 6 }}>
              ([{item.sourceLanguage.toUpperCase()}] {item.sourceText})
            </span>
          )}
        </span>
        {displayInstr && <span className="cl-muted">{displayInstr}</span>}
        {displayPrereq && (
          <span className="cl-muted">{t('opsLead.prerequisites')}: {displayPrereq}</span>
        )}
        {item.translated === false && item.sourceLanguage !== locale && (
          <span className="cl-muted">{t('customer.untranslatedIndicator')}</span>
        )}
      </div>
      <span className="cl-row">
        <span className="cl-badge">{t(`frequency.${item.frequencyType}`)}</span>
        <span className="cl-badge">{item.estimatedMinutes} min</span>
        <button type="button" className="cl-btn cl-btn-sm" onClick={() => setEditing(true)}>
          {t('common.edit')}
        </button>
      </span>
    </li>
  );
}
