import { useState, type FormEvent } from 'react';
import {
  CUSTOMER_TYPES,
  formatDwellingType,
  formatScheduleRule,
  type ChecklistTemplateDto,
  type CustomerDto,
  type CustomerType,
  type JobTypeDto,
  type SiteDto,
  type SiteScheduleDto,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';

export interface CustomerEditorModalProps {
  customer: CustomerDto | null;
  sites: SiteDto[];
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
  schedulesBySite,
  jobTypes,
  templates,
  onClose,
  onSaved,
  onOpenPremise,
  onError,
}: CustomerEditorModalProps) {
  const { locale, t } = useLocale();
  const isEditing = customer !== null;

  const [name, setName] = useState(customer?.name ?? '');
  const [givenName, setGivenName] = useState(customer?.givenName ?? '');
  const [familyName, setFamilyName] = useState(customer?.familyName ?? '');
  const [customerType, setCustomerType] = useState<string>(customer?.customerType ?? '');
  const [isRut, setIsRut] = useState<string>(
    customer?.isRutEligible === null || customer?.isRutEligible === undefined
      ? 'inherit'
      : customer.isRutEligible
        ? 'yes'
        : 'no',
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
  const [newPremiseName, setNewPremiseName] = useState('');
  const [saving, setSaving] = useState(false);

  const tplById = new Map(templates.map((tpl) => [tpl.id, tpl]));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cType = (customerType || null) as CustomerType | null;
      const rutVal = cType === 'company' ? false : isRut === 'inherit' ? null : isRut === 'yes';
      if (isEditing) {
        await api.updateCustomer(customer.id, {
          name: name.trim(),
          givenName: givenName.trim() || null,
          familyName: familyName.trim() || null,
          customerType: cType,
          isRutEligible: rutVal,
          defaultJobTypeId: defaultJobTypeId || null,
          baseTemplateId: baseTemplateId || null,
          defaultRequiresSignoff,
          status,
        });
      } else {
        await api.createCustomer({
          name: name.trim(),
          givenName: givenName.trim() || null,
          familyName: familyName.trim() || null,
          customerType: cType,
          isRutEligible: rutVal,
          defaultJobTypeId: defaultJobTypeId || null,
          baseTemplateId: baseTemplateId || null,
          defaultRequiresSignoff,
          defaultSiteName: defaultSiteName.trim() || undefined,
        });
      }
      await onSaved();
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  const handleAddPremise = async () => {
    if (!customer || !newPremiseName.trim()) return;
    setSaving(true);
    try {
      await api.createSite({ customerId: customer.id, name: newPremiseName.trim() });
      setNewPremiseName('');
      await onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="cl-modal-backdrop" onClick={onClose}>
      <form
        className="cl-card cl-modal-card cl-stack"
        style={{ maxWidth: 680, width: '100%', maxHeight: '90vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div className="cl-row-between">
          <h3 style={{ margin: 0 }}>
            {isEditing ? customer.name : t('customer.newCustomer')}
          </h3>
          {isEditing && (
            <span className={`cl-badge ${status === 'active' ? 'cl-badge-accent' : ''}`}>
              {t(status === 'active' ? 'status.active' : 'status.inactive')}
            </span>
          )}
        </div>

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
        </div>

        <label className="cl-row" style={{ gap: 6 }}>
          <input type="checkbox" checked={defaultRequiresSignoff} onChange={(e) => setDefaultRequiresSignoff(e.target.checked)} />
          <span>{t('customer.defaultSignoff')}</span>
        </label>

        {isEditing && (
          <div className="cl-stack" style={{ gap: 8, paddingTop: 8, borderTop: '1px solid var(--cl-border)' }}>
            <div className="cl-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
              <span className="cl-label">{t('customer.linkedPremises')} ({sites.length})</span>
              <div className="cl-row" style={{ gap: 6 }}>
                <input
                  className="cl-input"
                  style={{ width: 200 }}
                  placeholder={t('premise.name')}
                  value={newPremiseName}
                  onChange={(e) => setNewPremiseName(e.target.value)}
                />
                <button type="button" className="cl-btn cl-btn-sm" disabled={saving || !newPremiseName.trim()} onClick={() => void handleAddPremise()}>
                  + {t('customer.addPremise')}
                </button>
              </div>
            </div>

            {sites.length === 0 ? (
              <div className="cl-muted">{t('customer.noPremises')}</div>
            ) : (
              <ul className="cl-list">
                {sites.map((s) => {
                  const sRules = schedulesBySite.get(s.id) ?? [];
                  const tpl = s.baseTemplateId ? tplById.get(s.baseTemplateId) : undefined;
                  const meta = [
                    tpl?.translatedName ?? tpl?.name,
                    s.dwellingType ? formatDwellingType(s.dwellingType, locale) : null,
                    s.address,
                  ].filter(Boolean).join(' · ');
                  return (
                    <li key={s.id} className="cl-list-item cl-row-between" style={{ gap: 8 }}>
                      <div className="cl-stack" style={{ gap: 2 }}>
                        <strong>{s.name}</strong>
                        <span className="cl-muted">{meta || '—'}</span>
                        {sRules.length > 0 && (
                          <div className="cl-row" style={{ gap: 4, flexWrap: 'wrap' }}>
                            {sRules.map((r) => (
                              <span key={r.id} className="cl-badge cl-badge-accent">
                                {formatScheduleRule(r, locale)}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        className="cl-btn cl-btn-sm"
                        onClick={() => {
                          onClose();
                          onOpenPremise(s.id);
                        }}
                      >
                        {t('customer.customize')}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        <div className="cl-row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="cl-btn" disabled={saving} onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="cl-btn cl-btn-primary" disabled={saving}>{t('common.save')}</button>
        </div>
      </form>
    </div>
  );
}
