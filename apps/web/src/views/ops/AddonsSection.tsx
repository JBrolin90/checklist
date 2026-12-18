import { useState, type FormEvent } from 'react';
import {
  ADDON_PRICING_MODES,
  type AddonPricingMode,
  type ChecklistAddonDto,
  type RoomBlockDto,
} from '@checklist/shared';
import { catalogApi } from '../../api/catalog-endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';
import { AddonRowItem } from './AddonRowItem.js';

export interface AddonsSectionProps {
  addons: ChecklistAddonDto[];
  roomBlocks: RoomBlockDto[];
  activeRoomBlockId: string | null;
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function AddonsSection({
  addons,
  roomBlocks,
  activeRoomBlockId,
  onChanged,
  onError,
}: AddonsSectionProps) {
  const { locale, t } = useLocale();
  const [showAll, setShowAll] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [pricingMode, setPricingMode] = useState<AddonPricingMode>('fixed');
  const [priceSek, setPriceSek] = useState(500);
  const [minutes, setMinutes] = useState(45);
  const [prereq, setPrereq] = useState('');
  const [isRut, setIsRut] = useState(true);
  const [roomIds, setRoomIds] = useState<string[]>([]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await catalogApi.createAddon({
        code: code.trim(),
        name: name.trim(),
        sourceLanguage: locale,
        pricingMode,
        defaultPriceOre: Math.round(priceSek * 100),
        estimatedMinutes: minutes,
        prerequisites: prereq.trim() || null,
        isRutEligible: isRut,
        customerBookable: true,
        applicableRoomBlockIds: roomIds,
      });
      setCode('');
      setName('');
      setPrereq('');
      setRoomIds([]);
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const activeBlock = activeRoomBlockId ? roomBlocks.find((b) => b.id === activeRoomBlockId) : null;
  const visibleAddons =
    showAll || !activeRoomBlockId
      ? addons
      : addons.filter((a) => {
          const ids = a.applicableRoomBlockIds ?? [];
          return ids.length === 0 || ids.includes(activeRoomBlockId);
        });

  return (
    <div className="cl-card cl-stack">
      <div className="cl-row-between">
        <h3 style={{ margin: 0 }}>{t('opsLead.addons')}</h3>
        {activeBlock && (
          <label className="cl-row cl-muted" style={{ gap: 6 }}>
            <input
              type="checkbox"
              checked={showAll}
              onChange={(e) => setShowAll(e.target.checked)}
            />
            <span>
              {showAll
                ? `${addons.length} / ${addons.length}`
                : `${activeBlock.translatedName ?? activeBlock.name} + ${t('opsLead.allRoomsGeneral')}`}
            </span>
          </label>
        )}
      </div>

      <form className="cl-stack" style={{ gap: 'var(--cl-space-1)' }} onSubmit={(e) => void handleCreate(e)}>
        <div className="cl-row">
          <input className="cl-input cl-mono" placeholder="code" value={code} onChange={(e) => setCode(e.target.value)} required style={{ flex: 1 }} />
          <input className="cl-input" placeholder={t('opsLead.addonName')} value={name} onChange={(e) => setName(e.target.value)} required style={{ flex: 1 }} />
          <select className="cl-select" value={pricingMode} onChange={(e) => setPricingMode(e.target.value as AddonPricingMode)} style={{ width: 'auto' }}>
            {ADDON_PRICING_MODES.map((m) => <option key={m} value={m}>{t(`addonPricing.${m}`)}</option>)}
          </select>
          <input type="number" className="cl-input" min={0} value={priceSek} onChange={(e) => setPriceSek(Number(e.target.value))} style={{ width: 90 }} title="Gross SEK" />
          <input type="number" className="cl-input" min={0} max={480} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} style={{ width: 75 }} title="Min" />
          <input className="cl-input" placeholder={t('opsLead.prerequisites')} value={prereq} onChange={(e) => setPrereq(e.target.value)} style={{ flex: 1 }} />
          <label className="cl-row" style={{ gap: 4 }} title={t('opsLead.rutPrivateOnly')}>
            <input type="checkbox" checked={isRut} onChange={(e) => setIsRut(e.target.checked)} />
            <span>RUT</span>
          </label>
          <button type="submit" className="cl-btn cl-btn-primary">{t('common.save')}</button>
        </div>
        {roomBlocks.length > 0 && (
          <div className="cl-row">
            <span className="cl-muted">{t('opsLead.applicableRooms')}:</span>
            {roomBlocks.map((rb) => (
              <button
                key={rb.id}
                type="button"
                className={`cl-role-chip ${roomIds.includes(rb.id) ? 'cl-role-chip-active' : ''}`}
                onClick={() =>
                  setRoomIds((prev) =>
                    prev.includes(rb.id) ? prev.filter((x) => x !== rb.id) : [...prev, rb.id],
                  )
                }
              >
                {rb.translatedName ?? rb.name}
              </button>
            ))}
          </div>
        )}
      </form>

      <ul className="cl-list">
        {visibleAddons.map((a) => (
          <AddonRowItem
            key={a.id}
            addon={a}
            roomBlocks={roomBlocks}
            onChanged={onChanged}
            onError={onError}
          />
        ))}
      </ul>
    </div>
  );
}
