import { useEffect, useState, type FormEvent } from 'react';
import {
  CUSTOMER_TYPES,
  type ChecklistTemplateDto,
  type CustomerDto,
  type CustomerType,
  type JobTypeDto,
  type SiteDto,
  type SiteScheduleDto,
  type UserDto,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { CollapsibleSection } from '../../components/CollapsibleSection.js';
import { useLocale } from '../../context/LocaleContext.js';
import { CustomerPremisesSection } from './CustomerPremisesSection.js';
import { InviteAccountSection } from './InviteAccountSection.js';

export interface CustomerEditorModalProps {
  customer: CustomerDto | null;
  sites: SiteDto[];
  allSites: SiteDto[];
  users: UserDto[];
  schedulesBySite: Map<string, SiteScheduleDto[]>;
  jobTypes: JobTypeDto[];
  templates: ChecklistTemplateDto[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onOpenPremise: (siteId: string) => void;
  onError: (msg: string) => void;
}

export function CustomerEditorModal({
  customer,
  sites,
  allSites,
  users,
  schedulesBySite,
  jobTypes,
  templates,
  onClose,
  onSaved,
  onOpenPremise,
  onError,
}: CustomerEditorModalProps) {
  const { t } = useLocale();
  const isEditing = customer !== null;

  const [name, setName] = useState(customer?.name ?? '');
  const [givenName, setGivenName] = useState(customer?.givenName ?? '');
  const [familyName, setFamilyName] = useState(customer?.familyName ?? '');
  const [customerType, setCustomerType] = useState<string>(customer?.customerType ?? '');
  const [isRut, setIsRut] = useState<string>(
    customer?.isRutEligible === null || customer?.isRutEligible === undefined
      ? 'inherit'
      : customer.isRutEligible ? 'yes' : 'no',
  );
  const [hourlySek, setHourlySek] = useState(
    customer?.hourlyRateOverrideOre ? String(customer.hourlyRateOverrideOre / 100) : '',
  );
  const [perSqmSek, setPerSqmSek] = useState(
    customer?.perSqmRateOverrideOre ? String(customer.perSqmRateOverrideOre / 100) : '',
  );
  const [defaultJobTypeId, setDefaultJobTypeId] = useState(customer?.defaultJobTypeId ?? '');
  const [baseTemplateId, setBaseTemplateId] = useState(customer?.baseTemplateId ?? '');
  const [defaultSiteName, setDefaultSiteName] = useState('');
  const [defaultRequiresSignoff, setDefaultRequiresSignoff] = useState(
    customer?.defaultRequiresSignoff ?? false,
  );
  const [status, setStatus] = useState<'active' | 'inactive'>(
    customer?.status === 'inactive' ? 'inactive' : 'active',
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setName(customer?.name ?? '');
    setGivenName(customer?.givenName ?? '');
    setFamilyName(customer?.familyName ?? '');
    setCustomerType(customer?.customerType ?? '');
    setIsRut(
      customer?.isRutEligible === null || customer?.isRutEligible === undefined
        ? 'inherit'
        : customer.isRutEligible ? 'yes' : 'no',
    );
    setHourlySek(customer?.hourlyRateOverrideOre ? String(customer.hourlyRateOverrideOre / 100) : '');
    setPerSqmSek(customer?.perSqmRateOverrideOre ? String(customer.perSqmRateOverrideOre / 100) : '');
    setDefaultJobTypeId(customer?.defaultJobTypeId ?? '');
    setBaseTemplateId(customer?.baseTemplateId ?? '');
    setDefaultRequiresSignoff(customer?.defaultRequiresSignoff ?? false);
    setStatus(customer?.status === 'inactive' ? 'inactive' : 'active');
    setSavedNotice(false);
  }, [customer?.id]);

  const flashSaved = () => {
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const toOre = (sek: string): number | null => {
    const trimmed = sek.trim();
    if (!trimmed) return null;
    const val = Number(trimmed);
    return Number.isFinite(val) && val >= 0 ? Math.round(val * 100) : null;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cType = (customerType || null) as CustomerType | null;
      const rutVal = cType === 'company' ? false : isRut === 'inherit' ? null : isRut === 'yes';
      const common = {
        name: name.trim(),
        givenName: givenName.trim() || null,
        familyName: familyName.trim() || null,
        customerType: cType,
        isRutEligible: rutVal,
        hourlyRateOverrideOre: toOre(hourlySek),
        perSqmRateOverrideOre: toOre(perSqmSek),
        defaultJobTypeId: defaultJobTypeId || null,
        baseTemplateId: baseTemplateId || null,
        defaultRequiresSignoff,
      };
      if (isEditing) {
        await api.updateCustomer(customer.id, { ...common, status });
        await onSaved();
        flashSaved();
      } else {
        await api.createCustomer({
          ...common,
          defaultSiteName: defaultSiteName.trim() || undefined,
        });
        await onSaved();
        onClose();
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  const unconnectedSites = allSites.filter((s) => !s.customerId);

  return (
    <div className="cl-modal-backdrop" onClick={onClose}>
      <div
        className="cl-card cl-modal-card cl-stack"
        style={{ maxWidth: 740, width: '100%', maxHeight: '92vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cl-row-between">
          <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0 }}>
              {isEditing ? t('customer.editorTitle') : t('customer.newCustomer')}
            </h2>
            {isEditing && (
              <span className={`cl-badge ${status === 'active' ? 'cl-badge-accent' : ''}`}>
                {t(status === 'active' ? 'status.active' : 'status.inactive')}
              </span>
            )}
            {savedNotice && <span className="cl-badge cl-badge-accent">{t('site.savedBadge')}</span>}
          </div>
          <button type="button" className="cl-btn cl-btn-sm" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>

        <form className="cl-list-item cl-stack" style={{ gap: 10 }} onSubmit={(e) => void handleSubmit(e)}>
          <div className="cl-grid-2">
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('customer.colName')}</span>
              <input className="cl-input" required value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('customer.colType')}</span>
              <select className="cl-select" value={customerType} onChange={(e) => setCustomerType(e.target.value)}>
                <option value="">{t('opsLead.customerUnclassified')}</option>
                {CUSTOMER_TYPES.map((ct) => (
                  <option key={ct} value={ct}>
                    {ct === 'private' ? t('opsLead.customerPrivate') : t('opsLead.customerCompany')}
                  </option>
                ))}
              </select>
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('customer.givenName')}</span>
              <input className="cl-input" value={givenName} onChange={(e) => setGivenName(e.target.value)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('customer.familyName')}</span>
              <input className="cl-input" value={familyName} onChange={(e) => setFamilyName(e.target.value)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('customer.defaultJobType')}</span>
              <select className="cl-select" value={defaultJobTypeId} onChange={(e) => setDefaultJobTypeId(e.target.value)}>
                <option value="">—</option>
                {jobTypes.filter((j) => j.isActive).map((jt) => (
                  <option key={jt.id} value={jt.id}>{jt.translatedName ?? jt.name}</option>
                ))}
              </select>
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('customer.defaultPremiseType')}</span>
              <select className="cl-select" value={baseTemplateId} onChange={(e) => setBaseTemplateId(e.target.value)}>
                <option value="">—</option>
                {templates.filter((tpl) => tpl.isActive).map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>{tpl.translatedName ?? tpl.name}</option>
                ))}
              </select>
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('customer.colRut')}</span>
              <select className="cl-select" value={customerType === 'company' ? 'no' : isRut} disabled={customerType === 'company'} onChange={(e) => setIsRut(e.target.value)}>
                <option value="inherit">—</option>
                <option value="yes">{t('common.yes')}</option>
                <option value="no">{t('common.no')}</option>
              </select>
            </label>
            {isEditing ? (
              <label className="cl-stack" style={{ gap: 4 }}>
                <span className="cl-label">{t('customer.colStatus')}</span>
                <select className="cl-select" value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}>
                  <option value="active">{t('status.active')}</option>
                  <option value="inactive">{t('status.inactive')}</option>
                </select>
              </label>
            ) : (
              <label className="cl-stack" style={{ gap: 4 }}>
                <span className="cl-label">{t('customer.defaultPremiseName')}</span>
                <input className="cl-input" value={defaultSiteName} onChange={(e) => setDefaultSiteName(e.target.value)} />
              </label>
            )}
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('customer.hourlyRateSek')}</span>
              <input type="number" min={0} className="cl-input" placeholder="—" value={hourlySek} onChange={(e) => setHourlySek(e.target.value)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('customer.perSqmRateSek')}</span>
              <input type="number" min={0} className="cl-input" placeholder="—" value={perSqmSek} onChange={(e) => setPerSqmSek(e.target.value)} />
            </label>
          </div>
          <label className="cl-row" style={{ gap: 6 }}>
            <input type="checkbox" checked={defaultRequiresSignoff} onChange={(e) => setDefaultRequiresSignoff(e.target.checked)} />
            <span>{t('customer.defaultSignoff')}</span>
          </label>
          <div className="cl-row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            {!isEditing && (
              <button type="button" className="cl-btn" disabled={saving} onClick={onClose}>{t('common.cancel')}</button>
            )}
            <button type="submit" className="cl-btn cl-btn-primary cl-btn-sm" disabled={saving}>{t('common.save')}</button>
          </div>
        </form>

        {isEditing && (
          <>
            <CollapsibleSection title={t('invite.sectionTitle')} defaultOpen>
              <InviteAccountSection
                mode="customer"
                entityId={customer.id}
                defaultDisplayName={customer.name}
                defaultGivenName={customer.givenName}
                defaultFamilyName={customer.familyName}
                users={users}
                onChanged={onSaved}
                onError={onError}
              />
            </CollapsibleSection>

            <CollapsibleSection
              title={t('customer.linkedPremises')}
              badge={<span className="cl-badge">{sites.length}</span>}
              defaultOpen
            >
              <CustomerPremisesSection
                customerId={customer.id}
                linkedSites={sites}
                unconnectedSites={unconnectedSites}
                schedulesBySite={schedulesBySite}
                templates={templates}
                onChanged={onSaved}
                onOpenPremise={(siteId) => {
                  onClose();
                  onOpenPremise(siteId);
                }}
                onError={onError}
              />
            </CollapsibleSection>
          </>
        )}
      </div>
    </div>
  );
}
