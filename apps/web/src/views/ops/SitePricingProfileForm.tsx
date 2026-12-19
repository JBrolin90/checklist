import { useEffect, useState, type FormEvent } from 'react';
import {
  DWELLING_TYPES,
  ROOM_CATEGORIES,
  formatDwellingType,
  getDwellingTypeFieldLabel,
  type ChecklistTemplateDto,
  type CustomerType,
  type DwellingType,
  type SiteDto,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';

export interface SitePricingProfileFormProps {
  site: SiteDto;
  templates?: ChecklistTemplateDto[];
  customerType?: CustomerType | null;
  customerIsRutEligible?: boolean | null;
  onSaved: () => Promise<void>;
  onPremiseTypeSelected?: (templateId: string) => Promise<void>;
  onError: (msg: string) => void;
  hideHeader?: boolean;
}

export function SitePricingProfileForm({
  site,
  templates = [],
  customerType,
  customerIsRutEligible,
  onSaved,
  onPremiseTypeSelected,
  onError,
  hideHeader = false,
}: SitePricingProfileFormProps) {
  const { locale, t } = useLocale();
  const [baseTemplateId, setBaseTemplateId] = useState<string>(site.baseTemplateId ?? '');
  const [dwellingType, setDwellingType] = useState<string>(site.dwellingType ?? '');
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
  const [occupantCount, setOccupantCount] = useState(
    site.occupantCount !== null && site.occupantCount !== undefined ? String(site.occupantCount) : '',
  );
  const [petCount, setPetCount] = useState(String(site.petCount ?? 0));
  const [savedNotice, setSavedNotice] = useState(false);

  const flashSaved = () => {
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  // Only reset form state when switching to a DIFFERENT site (never wipe unsaved edits on save/refresh)
  useEffect(() => {
    setBaseTemplateId(site.baseTemplateId ?? '');
    setAreaSqm(site.areaSqm ? String(site.areaSqm) : '');
    setIsRut(
      site.isRutEligible === null || site.isRutEligible === undefined ? 'inherit' : site.isRutEligible ? 'yes' : 'no',
    );
    setHourlySek(site.hourlyRateOverrideOre ? String(site.hourlyRateOverrideOre / 100) : '');
    setTravelSek(String((site.travelFeeOre ?? 0) / 100));
    setMaterialSek(String((site.materialFeeOre ?? 0) / 100));
    setFirstExtra(String(site.firstVisitExtraMinutes ?? 0));
    setOccupantCount(
      site.occupantCount !== null && site.occupantCount !== undefined ? String(site.occupantCount) : '',
    );
    setPetCount(String(site.petCount ?? 0));
    setDwellingType(site.dwellingType ?? '');
  }, [site.id]);

  const activeTemplates = templates.filter((tpl) => tpl.isActive);
  const relevantCategories =
    customerType === 'private'
      ? (['residential'] as const)
      : customerType === 'company'
        ? (['commercial', 'property'] as const)
        : ROOM_CATEGORIES;

  const filteredTemplates = activeTemplates.filter(
    (tpl) =>
      (relevantCategories as readonly string[]).includes(tpl.category ?? 'residential') ||
      tpl.id === baseTemplateId,
  );

  const handlePremiseTypeChange = async (nextId: string) => {
    setBaseTemplateId(nextId);
    try {
      await api.updateSite(site.id, { baseTemplateId: nextId || null });
      if (onPremiseTypeSelected) {
        await onPremiseTypeSelected(nextId);
      } else {
        await onSaved();
      }
      flashSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.updateSite(site.id, {
        baseTemplateId: baseTemplateId || null,
        areaSqm: areaSqm.trim() ? Number(areaSqm) : null,
        isRutEligible: isRut === 'inherit' ? null : isRut === 'yes',
        hourlyRateOverrideOre: hourlySek.trim() ? Math.round(Number(hourlySek) * 100) : null,
        travelFeeOre: Math.round(Number(travelSek || 0) * 100),
        materialFeeOre: Math.round(Number(materialSek || 0) * 100),
        firstVisitExtraMinutes: Number(firstExtra || 0),
        occupantCount: occupantCount.trim() ? Number(occupantCount) : null,
        petCount: Number(petCount || 0),
        dwellingType: (dwellingType || null) as DwellingType | null,
      });
      await onSaved();
      flashSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const isCompany = customerType === 'company' || customerIsRutEligible === false;
  const showOptGroups = relevantCategories.length > 1;

  return (
    <form className={hideHeader ? 'cl-stack' : 'cl-list-item cl-stack'} onSubmit={(e) => void handleSave(e)}>
      {!hideHeader ? (
        <div className="cl-row-between">
          <div className="cl-row" style={{ gap: 8 }}>
            <strong>{t('opsLead.siteProfilePricing')}</strong>
            {savedNotice && <span className="cl-badge cl-badge-accent">{t('site.savedBadge')}</span>}
          </div>
          {isCompany && (
            <span className="cl-badge">{t('opsLead.rutCompanyExcluded')}</span>
          )}
        </div>
      ) : (savedNotice || isCompany) ? (
        <div className="cl-row" style={{ gap: 8 }}>
          {savedNotice && <span className="cl-badge cl-badge-accent">{t('site.savedBadge')}</span>}
          {isCompany && <span className="cl-badge">{t('opsLead.rutCompanyExcluded')}</span>}
        </div>
      ) : null}
      <div className="cl-grid-2">
        <label className="cl-label">
          {getDwellingTypeFieldLabel(locale)}
          <select
            className="cl-select"
            value={dwellingType}
            onChange={(e) => setDwellingType(e.target.value)}
          >
            <option value="">—</option>
            {DWELLING_TYPES.map((dt) => (
              <option key={dt} value={dt}>
                {formatDwellingType(dt, locale)}
              </option>
            ))}
          </select>
        </label>
        <label className="cl-label">
          {t('premise.premiseType')}
          <select
            className="cl-select"
            value={baseTemplateId}
            onChange={(e) => void handlePremiseTypeChange(e.target.value)}
          >
            <option value="">{t('site.inheritPremiseDefault')}</option>
            {showOptGroups
              ? ROOM_CATEGORIES.map((cat) => {
                  const group = filteredTemplates.filter((tpl) => (tpl.category ?? 'residential') === cat);
                  if (group.length === 0) return null;
                  return (
                    <optgroup key={cat} label={t(`roomCategory.${cat}`)}>
                      {group.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.translatedName ?? tpl.name}
                        </option>
                      ))}
                    </optgroup>
                  );
                })
              : filteredTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.translatedName ?? tpl.name}
                  </option>
                ))}
          </select>
        </label>
        <label className="cl-label">
          {t('opsLead.areaSqm')}
          <input type="number" className="cl-input" min={1} value={areaSqm} onChange={(e) => setAreaSqm(e.target.value)} />
        </label>
        <label className="cl-label">
          {t('opsLead.rutEligible')}
          <select className="cl-select" value={isRut} onChange={(e) => setIsRut(e.target.value)} disabled={isCompany}>
            <option value="inherit">{t('site.inherit')}</option>
            <option value="yes">{t('common.yes')}</option>
            <option value="no">{t('common.no')}</option>
          </select>
        </label>
        <label className="cl-label">
          {t('opsLead.occupantCount')}
          <input type="number" className="cl-input" min={0} max={500} placeholder="0" value={occupantCount} onChange={(e) => setOccupantCount(e.target.value)} />
        </label>
        <label className="cl-label">
          {t('opsLead.petCount')}
          <input type="number" className="cl-input" min={0} max={100} value={petCount} onChange={(e) => setPetCount(e.target.value)} />
        </label>
        <label className="cl-label">
          {t('opsLead.hourlyRateSek')}
          <input type="number" className="cl-input" min={0} placeholder="—" value={hourlySek} onChange={(e) => setHourlySek(e.target.value)} />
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
      <div className="cl-row">
        <button type="submit" className="cl-btn cl-btn-primary cl-btn-sm">
          {t('common.save')}
        </button>
      </div>
    </form>
  );
}
