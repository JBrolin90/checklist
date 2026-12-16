import { useEffect, useState, type FormEvent } from 'react';
import type { SiteDto } from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';

export interface SitePricingProfileFormProps {
  site: SiteDto;
  onSaved: () => Promise<void>;
  onError: (msg: string) => void;
}

export function SitePricingProfileForm({ site, onSaved, onError }: SitePricingProfileFormProps) {
  const { t } = useLocale();
  const [areaSqm, setAreaSqm] = useState(site.areaSqm ? String(site.areaSqm) : '');
  const [isRut, setIsRut] = useState<string>(
    site.isRutEligible === null || site.isRutEligible === undefined ? 'inherit' : site.isRutEligible ? 'yes' : 'no',
  );
  const [hourlySek, setHourlySek] = useState(
    site.hourlyRateOverrideOre ? String(site.hourlyRateOverrideOre / 100) : '',
  );
  const [travelSek, setTravelSek] = useState(String((site.travelFeeOre ?? 0) / 100));
  const [materialSek, setMaterialSek] = useState(String((site.materialFeeOre ?? 0) / 100));
  const [firstExtra, setFirstExtra] = useState(String(site.firstVisitExtraMinutes ?? 0));

  useEffect(() => {
    setAreaSqm(site.areaSqm ? String(site.areaSqm) : '');
    setIsRut(
      site.isRutEligible === null || site.isRutEligible === undefined ? 'inherit' : site.isRutEligible ? 'yes' : 'no',
    );
    setHourlySek(site.hourlyRateOverrideOre ? String(site.hourlyRateOverrideOre / 100) : '');
    setTravelSek(String((site.travelFeeOre ?? 0) / 100));
    setMaterialSek(String((site.materialFeeOre ?? 0) / 100));
    setFirstExtra(String(site.firstVisitExtraMinutes ?? 0));
  }, [site]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.updateSite(site.id, {
        areaSqm: areaSqm.trim() ? Number(areaSqm) : null,
        isRutEligible: isRut === 'inherit' ? null : isRut === 'yes',
        hourlyRateOverrideOre: hourlySek.trim() ? Math.round(Number(hourlySek) * 100) : null,
        travelFeeOre: Math.round(Number(travelSek || 0) * 100),
        materialFeeOre: Math.round(Number(materialSek || 0) * 100),
        firstVisitExtraMinutes: Number(firstExtra || 0),
      });
      await onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <form className="cl-list-item cl-stack" onSubmit={(e) => void handleSave(e)}>
      <strong>{t('opsLead.siteProfilePricing')}</strong>
      <div className="cl-grid-2">
        <label className="cl-label">
          {t('opsLead.areaSqm')}
          <input type="number" className="cl-input" min={1} value={areaSqm} onChange={(e) => setAreaSqm(e.target.value)} />
        </label>
        <label className="cl-label">
          {t('opsLead.rutEligible')}
          <select className="cl-select" value={isRut} onChange={(e) => setIsRut(e.target.value)}>
            <option value="inherit">Inherit</option>
            <option value="yes">{t('common.yes')}</option>
            <option value="no">{t('common.no')}</option>
          </select>
        </label>
        <label className="cl-label">
          {t('opsLead.hourlyRateSek')}
          <input type="number" className="cl-input" min={0} placeholder="Default" value={hourlySek} onChange={(e) => setHourlySek(e.target.value)} />
        </label>
        <label className="cl-label">
          {t('opsLead.travelFeeSek')}
          <input type="number" className="cl-input" min={0} value={travelSek} onChange={(e) => setTravelSek(e.target.value)} />
        </label>
        <label className="cl-label">
          {t('opsLead.materialFeeSek')}
          <input type="number" className="cl-input" min={0} value={materialSek} onChange={(e) => setMaterialSek(e.target.value)} />
        </label>
        <label className="cl-label">
          {t('opsLead.firstVisitExtraMin')}
          <input type="number" className="cl-input" min={0} value={firstExtra} onChange={(e) => setFirstExtra(e.target.value)} />
        </label>
      </div>
      <div>
        <button type="submit" className="cl-btn cl-btn-primary">{t('common.save')}</button>
      </div>
    </form>
  );
}
