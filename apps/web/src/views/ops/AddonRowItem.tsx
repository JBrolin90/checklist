import { useState } from 'react';
import {
  ADDON_PRICING_MODES,
  formatSekFromOre,
  type AddonPricingMode,
  type ChecklistAddonDto,
  type RoomBlockDto,
} from '@checklist/shared';
import { catalogApi } from '../../api/catalog-endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';

export interface AddonRowItemProps {
  addon: ChecklistAddonDto;
  roomBlocks: RoomBlockDto[];
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function AddonRowItem({ addon, roomBlocks, onChanged, onError }: AddonRowItemProps) {
  const { t } = useLocale();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(addon.name);
  const [pricingMode, setPricingMode] = useState<AddonPricingMode>(addon.pricingMode);
  const [priceSek, setPriceSek] = useState(Math.round(addon.defaultPriceOre / 100));
  const [minutes, setMinutes] = useState(addon.estimatedMinutes);
  const [prereq, setPrereq] = useState(addon.prerequisites ?? '');
  const [isRut, setIsRut] = useState(addon.isRutEligible);
  const [roomIds, setRoomIds] = useState<string[]>(addon.applicableRoomBlockIds ?? []);

  const blockMap = new Map(roomBlocks.map((b) => [b.id, b.translatedName ?? b.name]));

  const toggleRoom = (id: string) => {
    setRoomIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    try {
      await catalogApi.updateAddon(addon.id, {
        name: name.trim(),
        pricingMode,
        defaultPriceOre: Math.round(priceSek * 100),
        estimatedMinutes: minutes,
        prerequisites: prereq.trim() || null,
        isRutEligible: isRut,
        applicableRoomBlockIds: roomIds,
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
          <input className="cl-input" value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 2 }} />
          <select className="cl-select" value={pricingMode} onChange={(e) => setPricingMode(e.target.value as AddonPricingMode)} style={{ width: 'auto' }}>
            {ADDON_PRICING_MODES.map((m) => <option key={m} value={m}>{t(`addonPricing.${m}`)}</option>)}
          </select>
          <input type="number" className="cl-input" min={0} value={priceSek} onChange={(e) => setPriceSek(Number(e.target.value))} style={{ width: 90 }} />
          <input type="number" className="cl-input" min={0} max={480} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} style={{ width: 70 }} />
          <label className="cl-row" style={{ gap: 4 }}>
            <input type="checkbox" checked={isRut} onChange={(e) => setIsRut(e.target.checked)} />
            <span>RUT</span>
          </label>
        </div>
        <div className="cl-row">
          <input className="cl-input" placeholder={t('opsLead.prerequisites')} value={prereq} onChange={(e) => setPrereq(e.target.value)} style={{ flex: 1 }} />
          <button type="button" className="cl-btn cl-btn-sm cl-btn-primary" onClick={() => void handleSave()}>{t('common.save')}</button>
          <button type="button" className="cl-btn cl-btn-sm" onClick={() => setEditing(false)}>{t('common.cancel')}</button>
        </div>
        {roomBlocks.length > 0 && (
          <div className="cl-row">
            <span className="cl-muted">{t('opsLead.applicableRooms')}:</span>
            {roomBlocks.map((rb) => (
              <button
                key={rb.id}
                type="button"
                className={`cl-role-chip ${roomIds.includes(rb.id) ? 'cl-role-chip-active' : ''}`}
                onClick={() => toggleRoom(rb.id)}
              >
                {rb.translatedName ?? rb.name}
              </button>
            ))}
          </div>
        )}
      </li>
    );
  }

  const displayName = addon.translatedName ?? addon.name;
  const displayDesc = addon.translatedDescription ?? addon.description;
  const displayPrereq = addon.translatedPrerequisites ?? addon.prerequisites;
  const displayUnit = addon.translatedUnitLabel ?? addon.unitLabel;
  const scopedIds = addon.applicableRoomBlockIds ?? [];

  return (
    <li className="cl-list-item cl-row-between">
      <div className="cl-stack" style={{ gap: 2 }}>
        <strong>{displayName}</strong>
        {displayDesc && <span className="cl-muted">{displayDesc}</span>}
        {displayPrereq && (
          <span className="cl-muted">{t('opsLead.prerequisites')}: {displayPrereq}</span>
        )}
        <span className="cl-muted">
          {scopedIds.length === 0
            ? t('opsLead.allRoomsGeneral')
            : scopedIds.map((id) => blockMap.get(id) ?? id.slice(0, 6)).join(', ')}
        </span>
      </div>
      <div className="cl-row">
        <span className="cl-badge">{addon.estimatedMinutes} min</span>
        <span className="cl-badge cl-badge-accent">
          {formatSekFromOre(addon.defaultPriceOre)}
          {displayUnit ? ` / ${displayUnit}` : ` (${t(`addonPricing.${addon.pricingMode}`)})`}
        </span>
        {addon.isRutEligible && (
          <span className="cl-badge" title={t('opsLead.rutPrivateOnly')}>
            RUT (private)
          </span>
        )}
        <button type="button" className="cl-btn cl-btn-sm" onClick={() => setEditing(true)}>
          {t('common.edit')}
        </button>
      </div>
    </li>
  );
}
