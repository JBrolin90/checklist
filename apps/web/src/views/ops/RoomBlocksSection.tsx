import { useState, type FormEvent } from 'react';
import {
  FREQUENCY_TYPES,
  ROOM_CATEGORIES,
  SUPPORTED_LOCALES,
  type FrequencyType,
  type RoomBlockDto,
  type RoomCategory,
  type SupportedLocale,
} from '@checklist/shared';
import { catalogApi } from '../../api/catalog-endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';

export interface RoomBlocksSectionProps {
  roomBlocks: RoomBlockDto[];
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function RoomBlocksSection({ roomBlocks, onChanged, onError }: RoomBlocksSectionProps) {
  const { t } = useLocale();
  const [selectedId, setSelectedId] = useState(roomBlocks[0]?.id ?? '');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<RoomCategory>('residential');
  const [baseMinutes, setBaseMinutes] = useState(5);

  const [itemText, setItemText] = useState('');
  const [itemLang, setItemLang] = useState<SupportedLocale>('sv');
  const [itemFreq, setItemFreq] = useState<FrequencyType>('every_visit');
  const [itemMinutes, setItemMinutes] = useState(10);
  const [itemInstr, setItemInstr] = useState('');

  const activeBlock = roomBlocks.find((b) => b.id === selectedId) ?? roomBlocks[0] ?? null;

  const handleCreateBlock = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await catalogApi.createRoomBlock({
        code: code.trim(),
        name: name.trim(),
        category,
        baseMinutes,
        sourceLanguage: 'sv',
      });
      setCode('');
      setName('');
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleAddItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeBlock) return;
    const slug = itemText
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
    try {
      await catalogApi.addRoomBlockItem(activeBlock.id, {
        itemKey: slug || `item_${Date.now()}`,
        sourceLanguage: itemLang,
        sourceText: itemText.trim(),
        instructions: itemInstr.trim() || null,
        frequencyType: itemFreq,
        cadenceInterval: itemFreq === 'every_n_visits' ? 2 : null,
        cadenceOffset: itemFreq === 'every_n_visits' ? 1 : null,
        calendarUnit: itemFreq === 'calendar' ? 'monthly' : null,
        estimatedMinutes: itemMinutes,
        sortOrder: ((activeBlock.items?.length ?? 0) + 1) * 10,
        isActive: true,
      });
      setItemText('');
      setItemInstr('');
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <div className="cl-card cl-stack">
      <h3 style={{ margin: 0 }}>{t('opsLead.roomBlocks')}</h3>

      <form className="cl-row" onSubmit={(e) => void handleCreateBlock(e)}>
        <input className="cl-input cl-mono" placeholder="code (e.g. balkong)" value={code} onChange={(e) => setCode(e.target.value)} required style={{ flex: 1 }} />
        <input className="cl-input" placeholder="Room name" value={name} onChange={(e) => setName(e.target.value)} required style={{ flex: 1 }} />
        <select className="cl-select" value={category} onChange={(e) => setCategory(e.target.value as RoomCategory)} style={{ width: 'auto' }}>
          {ROOM_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input type="number" className="cl-input" min={0} max={240} value={baseMinutes} onChange={(e) => setBaseMinutes(Number(e.target.value))} style={{ width: 80 }} title={t('opsLead.estimatedMinutes')} />
        <button type="submit" className="cl-btn cl-btn-primary">{t('common.save')}</button>
      </form>

      {roomBlocks.length > 0 && (
        <div className="cl-stack">
          <div className="cl-row">
            {roomBlocks.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`cl-btn cl-btn-sm ${activeBlock?.id === b.id ? 'cl-btn-primary' : ''}`}
                onClick={() => setSelectedId(b.id)}
              >
                {b.name} ({b.items?.length ?? 0})
              </button>
            ))}
          </div>

          {activeBlock && (
            <div className="cl-stack">
              <div className="cl-muted">
                <strong>{activeBlock.name}</strong> · {activeBlock.category} · +{activeBlock.baseMinutes} min base
                {activeBlock.instructions ? ` · ${activeBlock.instructions}` : ''}
              </div>
              <ul className="cl-list">
                {(activeBlock.items ?? []).map((it) => (
                  <li key={it.id} className="cl-list-item cl-row-between">
                    <span>
                      <strong>[{it.sourceLanguage.toUpperCase()}]</strong> {it.sourceText}
                      {it.instructions && <span className="cl-muted"> — {it.instructions}</span>}
                    </span>
                    <span className="cl-row">
                      <span className="cl-badge">{t(`frequency.${it.frequencyType}`)}</span>
                      <span className="cl-badge">{it.estimatedMinutes} min</span>
                    </span>
                  </li>
                ))}
              </ul>
              <form className="cl-row" onSubmit={(e) => void handleAddItem(e)}>
                <select className="cl-select" value={itemLang} onChange={(e) => setItemLang(e.target.value as SupportedLocale)} style={{ width: 'auto' }}>
                  {SUPPORTED_LOCALES.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
                </select>
                <input className="cl-input" placeholder="Task text" value={itemText} onChange={(e) => setItemText(e.target.value)} required style={{ flex: 2 }} />
                <input className="cl-input" placeholder={`${t('opsLead.instructions')} (opt.)`} value={itemInstr} onChange={(e) => setItemInstr(e.target.value)} style={{ flex: 1 }} />
                <select className="cl-select" value={itemFreq} onChange={(e) => setItemFreq(e.target.value as FrequencyType)} style={{ width: 'auto' }}>
                  {FREQUENCY_TYPES.filter((f) => f !== 'addon').map((f) => <option key={f} value={f}>{t(`frequency.${f}`)}</option>)}
                </select>
                <input type="number" className="cl-input" min={0} max={240} value={itemMinutes} onChange={(e) => setItemMinutes(Number(e.target.value))} style={{ width: 70 }} />
                <button type="submit" className="cl-btn cl-btn-primary">{t('common.save')}</button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
