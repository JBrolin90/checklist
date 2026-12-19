import { useEffect, useState, type FormEvent } from 'react';
import type {
  ChecklistTemplateDto,
  CustomerDto,
  CustomerType,
  JobTypeDto,
  SiteDto,
  SiteScheduleDto,
  UserDto,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { CollapsibleSection } from '../../components/CollapsibleSection.js';
import { useLocale } from '../../context/LocaleContext.js';
import { CustomerDetailsForm } from './CustomerDetailsForm.js';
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
  const [email, setEmail] = useState(customer?.email ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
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
    setEmail(customer?.email ?? '');
    setPhone(customer?.phone ?? '');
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
        email: email.trim() || null,
        phone: phone.trim() || null,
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
        await api.createCustomer({ ...common, defaultSiteName: defaultSiteName.trim() || undefined });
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

        <CustomerDetailsForm
          isEditing={isEditing}
          saving={saving}
          name={name}
          onNameChange={setName}
          givenName={givenName}
          onGivenNameChange={setGivenName}
          familyName={familyName}
          onFamilyNameChange={setFamilyName}
          email={email}
          onEmailChange={setEmail}
          phone={phone}
          onPhoneChange={setPhone}
          customerType={customerType}
          onCustomerTypeChange={setCustomerType}
          isRut={isRut}
          onIsRutChange={setIsRut}
          hourlySek={hourlySek}
          onHourlySekChange={setHourlySek}
          perSqmSek={perSqmSek}
          onPerSqmSekChange={setPerSqmSek}
          defaultJobTypeId={defaultJobTypeId}
          onDefaultJobTypeIdChange={setDefaultJobTypeId}
          baseTemplateId={baseTemplateId}
          onBaseTemplateIdChange={setBaseTemplateId}
          defaultSiteName={defaultSiteName}
          onDefaultSiteNameChange={setDefaultSiteName}
          defaultRequiresSignoff={defaultRequiresSignoff}
          onDefaultRequiresSignoffChange={setDefaultRequiresSignoff}
          status={status}
          onStatusChange={setStatus}
          jobTypes={jobTypes}
          templates={templates}
          onSubmit={(e) => void handleSubmit(e)}
          onCancel={onClose}
        />

        {isEditing && (
          <>
            <CollapsibleSection title={t('invite.sectionTitle')} defaultOpen>
              <InviteAccountSection
                mode="customer"
                entityId={customer.id}
                defaultDisplayName={name.trim() || customer.name}
                defaultGivenName={givenName.trim() || customer.givenName}
                defaultFamilyName={familyName.trim() || customer.familyName}
                defaultEmail={email.trim() || customer.email}
                defaultPhone={phone.trim() || customer.phone}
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
