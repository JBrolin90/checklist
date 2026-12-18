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
import { RoomBlockItemRow } from './RoomBlockItemRow.js';

export interface RoomBlocksSectionProps {
  roomBlocks: RoomBlockDto[];
  selectedBlockId: string;
  onSelectBlockId: (id: string) => void;
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function RoomBlocksSection({
  roomBlocks,
  selectedBlockId,
  onSelectBlockId,
  onChanged,
  onError,
}: RoomBlocksSectionProps) {
  const { locale, t } = useLocale();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<RoomCategory>('residential');
  const [baseMinutes, setBaseMinutes] = useState(5);

  const [editingBlock, setEditingBlock] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCat, setEditCat] = useState<RoomCategory>('residential');
  const [editBaseMin, setEditBaseMin] = useState(5);
  const [editInstr, setEditInstr] = useState('');

  const [itemText, setItemText] = useState('');
  const [itemLang, setItemLang] = useState<SupportedLocale>('sv');
  const [itemFreq, setItemFreq] = useState<FrequencyType>('every_visit');
  const [itemMinutes, setItemMinutes] = useState(10);
  const [itemInstr, setItemInstr] = useState('');

  const activeBlock = roomBlocks.find((b) => b.id === selectedBlockId) ?? roomBlocks[0] ?? null;

  const startEditBlock = (block: RoomBlockDto) => {
    setEditName(block.name);
    setEditCat(block.category);
    setEditBaseMin(block.baseMinutes);
    setEditInstr(block.instructions ?? '');
    setEditingBlock(true);
  };

  const handleSaveBlock = async () => {
    if (!activeBlock || !editName.trim()) return;
    try {
      await catalogApi.updateRoomBlock(activeBlock.id, {
        name: editName.trim(),
        category: editCat,
        baseMinutes: editBaseMin,
        instructions: editInstr.trim() || null,
      });
      setEditingBlock(false);
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleCreateBlock = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await catalogApi.createRoomBlock({
        code: code.trim(),
        name: name.trim(),
        category,
        baseMinutes,
        sourceLanguage: locale,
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
        <input className="cl-input" placeholder={t('opsLead.roomName')} value={name} onChange={(e) => setName(e.target.value)} required style={{ flex: 1 }} />
        <select className="cl-select" value={category} onChange={(e) => setCategory(e.target.value as RoomCategory)} style={{ width: 'auto' }}>
          {ROOM_CATEGORIES.map((c) => <option key={c} value={c}>{t(`roomCategory.${c}`)}</option>)}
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
                onClick={() => {
                  onSelectBlockId(b.id);
                  setEditingBlock(false);
                }}
              >
                {b.translatedName ?? b.name} ({b.items?.length ?? 0})
              </button>
            ))}
          </div>

          {activeBlock && (
            <div className="cl-stack">
              {editingBlock ? (
                <div className="cl-list-item cl-row">
                  <input className="cl-input" value={editName} onChange={(e) => setEditName(e.target.value)} style={{ flex: 1 }} />
                  <select className="cl-select" value={editCat} onChange={(e) => setEditCat(e.target.value as RoomCategory)} style={{ width: 'auto' }}>
                    {ROOM_CATEGORIES.map((c) => <option key={c} value={c}>{t(`roomCategory.${c}`)}</option>)}
                  </select>
                  <input type="number" className="cl-input" min={0} max={240} value={editBaseMin} onChange={(e) => setEditBaseMin(Number(e.target.value))} style={{ width: 70 }} />
                  <input className="cl-input" placeholder={t('opsLead.instructions')} value={editInstr} onChange={(e) => setEditInstr(e.target.value)} style={{ flex: 1 }} />
                  <button type="button" className="cl-btn cl-btn-sm cl-btn-primary" onClick={() => void handleSaveBlock()}>{t('common.save')}</button>
                  <button type="button" className="cl-btn cl-btn-sm" onClick={() => setEditingBlock(false)}>{t('common.cancel')}</button>
                </div>
              ) : (
                <div className="cl-row-between">
                  <div className="cl-muted">
                    <strong>{activeBlock.translatedName ?? activeBlock.name}</strong> ·{' '}
                    {t(`roomCategory.${activeBlock.category}`)} · +{activeBlock.baseMinutes} min
                    {(activeBlock.translatedInstructions ?? activeBlock.instructions)
                      ? ` · ${activeBlock.translatedInstructions ?? activeBlock.instructions}`
                      : ''}
                  </div>
                  <button type="button" className="cl-btn cl-btn-sm" onClick={() => startEditBlock(activeBlock)}>
                    {t('common.edit')}
                  </button>
                </div>
              )}

              <ul className="cl-list">
                {(activeBlock.items ?? []).map((it) => (
                  <RoomBlockItemRow
                    key={it.id}
                    blockId={activeBlock.id}
                    item={it}
                    onChanged={onChanged}
                    onError={onError}
                  />
                ))}
              </ul>

              <form className="cl-row" onSubmit={(e) => void handleAddItem(e)}>
                <select className="cl-select" value={itemLang} onChange={(e) => setItemLang(e.target.value as SupportedLocale)} style={{ width: 'auto' }}>
                  {SUPPORTED_LOCALES.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
                </select>
                <input className="cl-input" placeholder={t('opsLead.taskText')} value={itemText} onChange={(e) => setItemText(e.target.value)} required style={{ flex: 2 }} />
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
