import { useState, type FormEvent } from 'react';
import {
  ADDON_PRICING_MODES,
  FREQUENCY_TYPES,
  formatSekFromOre,
  type AddonPricingMode,
  type CatalogItemDto,
  type FrequencyType,
  type RoomBlockDto,
} from '@checklist/shared';
import { libraryApi } from '../../../api/library-endpoints.js';
import { useLocale } from '../../../context/LocaleContext.js';

export interface ItemsLibraryTabProps {
  items: CatalogItemDto[];
  roomBlocks: RoomBlockDto[];
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function ItemsLibraryTab({ items, roomBlocks, onChanged, onError }: ItemsLibraryTabProps) {
  const { locale, t } = useLocale();
  const [filter, setFilter] = useState<'all' | 'bookable' | 'standard'>('all');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [text, setText] = useState('');
  const [instr, setInstr] = useState('');
  const [prereq, setPrereq] = useState('');
  const [freq, setFreq] = useState<FrequencyType>('every_visit');
  const [minutes, setMinutes] = useState(10);
  const [pricingMode, setPricingMode] = useState<AddonPricingMode>('hourly');
  const [priceSek, setPriceSek] = useState(0);
  const [isRut, setIsRut] = useState(true);
  const [bookable, setBookable] = useState(true);
  const [roomIds, setRoomIds] = useState<string[]>([]);

  const visible = items.filter((item) => {
    if (filter === 'bookable' && !item.customerBookable) return false;
    if (filter === 'standard' && item.customerBookable) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      (item.translatedText ?? item.sourceText).toLowerCase().includes(q) ||
      item.sourceText.toLowerCase().includes(q) ||
      item.code.toLowerCase().includes(q)
    );
  });

  const blockName = new Map(roomBlocks.map((b) => [b.id, b.translatedName ?? b.name]));

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await libraryApi.createCatalogItem({
        code: code.trim(),
        sourceLanguage: locale,
        sourceText: text.trim(),
        instructions: instr.trim() || null,
        prerequisites: prereq.trim() || null,
        frequencyType: freq,
        estimatedMinutes: minutes,
        pricingMode,
        defaultPriceOre: Math.round(priceSek * 100),
        isRutEligible: isRut,
        customerBookable: bookable,
        applicableRoomBlockIds: roomIds,
      });
      setCode('');
      setText('');
      setInstr('');
      setPrereq('');
      setRoomIds([]);
      setShowCreate(false);
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const openEdit = (item: CatalogItemDto) => {
    setEditingId(item.id);
    setText(item.sourceText);
    setInstr(item.instructions ?? '');
    setPrereq(item.prerequisites ?? '');
    setFreq(item.frequencyType);
    setMinutes(item.estimatedMinutes);
    setPricingMode(item.pricingMode);
    setPriceSek(Math.round(item.defaultPriceOre / 100));
    setIsRut(item.isRutEligible);
    setBookable(item.customerBookable);
    setRoomIds(item.applicableRoomBlockIds ?? []);
  };

  const handleSaveEdit = async (itemId: string) => {
    try {
      await libraryApi.updateCatalogItem(itemId, {
        sourceText: text.trim(),
        instructions: instr.trim() || null,
        prerequisites: prereq.trim() || null,
        frequencyType: freq,
        estimatedMinutes: minutes,
        pricingMode,
        defaultPriceOre: Math.round(priceSek * 100),
        isRutEligible: isRut,
        customerBookable: bookable,
        applicableRoomBlockIds: roomIds,
      });
      setEditingId(null);
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <div className="cl-card cl-stack">
      <div className="cl-row-between">
        <div className="cl-row">
          <input
            className="cl-input"
            placeholder={t('common.search')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 220 }}
          />
          <select className="cl-select" style={{ width: 'auto' }} value={filter} onChange={(e) => setFilter(e.target.value as 'all' | 'bookable' | 'standard')}>
            <option value="all">All ({items.length})</option>
            <option value="bookable">{t('library.customerBookable')}</option>
            <option value="standard">Standard Tasks</option>
          </select>
        </div>
        <button type="button" className="cl-btn cl-btn-primary" onClick={() => setShowCreate(true)}>
          + {t('library.newItem')}
        </button>
      </div>

      {showCreate && (
        <div className="cl-modal-backdrop" onClick={() => setShowCreate(false)}>
          <form className="cl-card cl-modal-card cl-stack" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void handleCreate(e)}>
            <h3 style={{ margin: 0 }}>{t('library.newItem')}</h3>
            <div className="cl-grid-2">
              <input className="cl-input cl-mono" placeholder="code (e.g. kyl_inv)" required value={code} onChange={(e) => setCode(e.target.value)} />
              <input className="cl-input" placeholder={t('opsLead.taskText')} required value={text} onChange={(e) => setText(e.target.value)} />
              <select className="cl-select" value={freq} onChange={(e) => setFreq(e.target.value as FrequencyType)}>
                {FREQUENCY_TYPES.map((f) => <option key={f} value={f}>{t(`frequency.${f}`)}</option>)}
              </select>
              <input type="number" className="cl-input" min={0} max={480} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} title={t('opsLead.estimatedMinutes')} />
              <select className="cl-select" value={pricingMode} onChange={(e) => setPricingMode(e.target.value as AddonPricingMode)}>
                {ADDON_PRICING_MODES.map((m) => <option key={m} value={m}>{t(`addonPricing.${m}`)}</option>)}
              </select>
              <input type="number" className="cl-input" min={0} value={priceSek} onChange={(e) => setPriceSek(Number(e.target.value))} placeholder="SEK" />
            </div>
            <input className="cl-input" placeholder={t('opsLead.instructions')} value={instr} onChange={(e) => setInstr(e.target.value)} />
            <input className="cl-input" placeholder={t('opsLead.prerequisites')} value={prereq} onChange={(e) => setPrereq(e.target.value)} />
            <div className="cl-row">
              <label className="cl-row" style={{ gap: 4 }}><input type="checkbox" checked={isRut} onChange={(e) => setIsRut(e.target.checked)} /><span>RUT (private)</span></label>
              <label className="cl-row" style={{ gap: 4 }}><input type="checkbox" checked={bookable} onChange={(e) => setBookable(e.target.checked)} /><span>{t('library.customerBookable')}</span></label>
            </div>
            <div className="cl-row">
              <button type="submit" className="cl-btn cl-btn-primary">{t('common.save')}</button>
              <button type="button" className="cl-btn" onClick={() => setShowCreate(false)}>{t('common.cancel')}</button>
            </div>
          </form>
        </div>
      )}

      <ul className="cl-list">
        {visible.map((item) => (
          <li key={item.id} className="cl-list-item cl-stack" style={{ gap: 'var(--cl-space-1)' }}>
            {editingId === item.id ? (
              <div className="cl-stack" style={{ gap: 'var(--cl-space-1)' }}>
                <div className="cl-row">
                  <input className="cl-input" value={text} onChange={(e) => setText(e.target.value)} style={{ flex: 2 }} />
                  <select className="cl-select" value={freq} onChange={(e) => setFreq(e.target.value as FrequencyType)} style={{ width: 'auto' }}>
                    {FREQUENCY_TYPES.map((f) => <option key={f} value={f}>{t(`frequency.${f}`)}</option>)}
                  </select>
                  <input type="number" className="cl-input" min={0} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} style={{ width: 70 }} />
                  <input type="number" className="cl-input" min={0} value={priceSek} onChange={(e) => setPriceSek(Number(e.target.value))} style={{ width: 85 }} title="SEK" />
                </div>
                <div className="cl-row">
                  <input className="cl-input" placeholder={t('opsLead.instructions')} value={instr} onChange={(e) => setInstr(e.target.value)} style={{ flex: 1 }} />
                  <input className="cl-input" placeholder={t('opsLead.prerequisites')} value={prereq} onChange={(e) => setPrereq(e.target.value)} style={{ flex: 1 }} />
                  <label className="cl-row" style={{ gap: 4 }}><input type="checkbox" checked={bookable} onChange={(e) => setBookable(e.target.checked)} /><span>Add-on</span></label>
                  <label className="cl-row" style={{ gap: 4 }}><input type="checkbox" checked={isRut} onChange={(e) => setIsRut(e.target.checked)} /><span>RUT</span></label>
                  <button type="button" className="cl-btn cl-btn-sm cl-btn-primary" onClick={() => void handleSaveEdit(item.id)}>{t('common.save')}</button>
                  <button type="button" className="cl-btn cl-btn-sm" onClick={() => setEditingId(null)}>{t('common.cancel')}</button>
                </div>
              </div>
            ) : (
              <div className="cl-row-between">
                <div className="cl-stack" style={{ gap: 2 }}>
                  <strong>{item.translatedText ?? item.sourceText}</strong>
                  {(item.translatedInstructions ?? item.instructions) && (
                    <span className="cl-muted">{item.translatedInstructions ?? item.instructions}</span>
                  )}
                  <span className="cl-muted">
                    {item.applicableRoomBlockIds.length === 0
                      ? t('opsLead.allRoomsGeneral')
                      : item.applicableRoomBlockIds.map((id) => blockName.get(id) ?? id.slice(0, 6)).join(', ')}
                  </span>
                </div>
                <div className="cl-row">
                  <span className="cl-badge">{t(`frequency.${item.frequencyType}`)}</span>
                  <span className="cl-badge">{item.estimatedMinutes} min</span>
                  {item.defaultPriceOre > 0 && (
                    <span className="cl-badge cl-badge-accent">{formatSekFromOre(item.defaultPriceOre)}</span>
                  )}
                  {item.customerBookable && <span className="cl-badge">{t('library.customerBookable')}</span>}
                  <button type="button" className="cl-btn cl-btn-sm" onClick={() => openEdit(item)}>{t('common.edit')}</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
