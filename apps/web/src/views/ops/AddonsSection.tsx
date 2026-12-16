import { useState, type FormEvent } from 'react';
import {
  ADDON_PRICING_MODES,
  formatSekFromOre,
  type AddonPricingMode,
  type ChecklistAddonDto,
} from '@checklist/shared';
import { catalogApi } from '../../api/catalog-endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';

export interface AddonsSectionProps {
  addons: ChecklistAddonDto[];
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function AddonsSection({ addons, onChanged, onError }: AddonsSectionProps) {
  const { t } = useLocale();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [pricingMode, setPricingMode] = useState<AddonPricingMode>('fixed');
  const [priceSek, setPriceSek] = useState(500);
  const [minutes, setMinutes] = useState(45);
  const [prereq, setPrereq] = useState('');
  const [isRut, setIsRut] = useState(true);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await catalogApi.createAddon({
        code: code.trim(),
        name: name.trim(),
        sourceLanguage: 'sv',
        pricingMode,
        defaultPriceOre: Math.round(priceSek * 100),
        estimatedMinutes: minutes,
        prerequisites: prereq.trim() || null,
        isRutEligible: isRut,
        customerBookable: true,
      });
      setCode('');
      setName('');
      setPrereq('');
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <div className="cl-card cl-stack">
      <h3 style={{ margin: 0 }}>{t('opsLead.addons')}</h3>

      <form className="cl-row" onSubmit={(e) => void handleCreate(e)}>
        <input className="cl-input cl-mono" placeholder="code" value={code} onChange={(e) => setCode(e.target.value)} required style={{ flex: 1 }} />
        <input className="cl-input" placeholder="Add-on name" value={name} onChange={(e) => setName(e.target.value)} required style={{ flex: 1 }} />
        <select className="cl-select" value={pricingMode} onChange={(e) => setPricingMode(e.target.value as AddonPricingMode)} style={{ width: 'auto' }}>
          {ADDON_PRICING_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <input type="number" className="cl-input" min={0} value={priceSek} onChange={(e) => setPriceSek(Number(e.target.value))} style={{ width: 90 }} title="Gross SEK" />
        <input type="number" className="cl-input" min={0} max={480} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} style={{ width: 75 }} title="Min" />
        <input className="cl-input" placeholder={t('opsLead.prerequisites')} value={prereq} onChange={(e) => setPrereq(e.target.value)} style={{ flex: 1 }} />
        <label className="cl-row" style={{ gap: 4 }}>
          <input type="checkbox" checked={isRut} onChange={(e) => setIsRut(e.target.checked)} />
          <span>RUT</span>
        </label>
        <button type="submit" className="cl-btn cl-btn-primary">{t('common.save')}</button>
      </form>

      <ul className="cl-list">
        {addons.map((a) => (
          <li key={a.id} className="cl-list-item cl-row-between">
            <div className="cl-stack" style={{ gap: 2 }}>
              <strong>{a.name}</strong>
              {a.prerequisites && <span className="cl-muted">{t('opsLead.prerequisites')}: {a.prerequisites}</span>}
            </div>
            <div className="cl-row">
              <span className="cl-badge">{a.estimatedMinutes} min</span>
              <span className="cl-badge cl-badge-accent">
                {formatSekFromOre(a.defaultPriceOre)}{a.unitLabel ? ` / ${a.unitLabel}` : ''}
              </span>
              {a.isRutEligible && <span className="cl-badge">RUT 50%</span>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
