import type { FormEvent } from 'react';
import {
  CUSTOMER_TYPES,
  type ChecklistTemplateDto,
  type JobTypeDto,
} from '@checklist/shared';
import { useLocale } from '../../context/LocaleContext.js';

export interface CustomerDetailsFormProps {
  isEditing: boolean;
  saving: boolean;
  name: string;
  onNameChange: (v: string) => void;
  givenName: string;
  onGivenNameChange: (v: string) => void;
  familyName: string;
  onFamilyNameChange: (v: string) => void;
  email: string;
  onEmailChange: (v: string) => void;
  phone: string;
  onPhoneChange: (v: string) => void;
  customerType: string;
  onCustomerTypeChange: (v: string) => void;
  isRut: string;
  onIsRutChange: (v: string) => void;
  hourlySek: string;
  onHourlySekChange: (v: string) => void;
  perSqmSek: string;
  onPerSqmSekChange: (v: string) => void;
  defaultJobTypeId: string;
  onDefaultJobTypeIdChange: (v: string) => void;
  baseTemplateId: string;
  onBaseTemplateIdChange: (v: string) => void;
  defaultSiteName: string;
  onDefaultSiteNameChange: (v: string) => void;
  defaultRequiresSignoff: boolean;
  onDefaultRequiresSignoffChange: (v: boolean) => void;
  status: 'active' | 'inactive';
  onStatusChange: (v: 'active' | 'inactive') => void;
  jobTypes: JobTypeDto[];
  templates: ChecklistTemplateDto[];
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
}

export function CustomerDetailsForm(p: CustomerDetailsFormProps) {
  const { t } = useLocale();
  return (
    <form className="cl-list-item cl-stack" style={{ gap: 10 }} onSubmit={p.onSubmit}>
      <div className="cl-grid-2">
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('customer.colName')}</span>
          <input className="cl-input" required value={p.name} onChange={(e) => p.onNameChange(e.target.value)} />
        </label>
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('customer.colType')}</span>
          <select className="cl-select" value={p.customerType} onChange={(e) => p.onCustomerTypeChange(e.target.value)}>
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
          <input className="cl-input" value={p.givenName} onChange={(e) => p.onGivenNameChange(e.target.value)} />
        </label>
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('customer.familyName')}</span>
          <input className="cl-input" value={p.familyName} onChange={(e) => p.onFamilyNameChange(e.target.value)} />
        </label>
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('employee.email')}</span>
          <input className="cl-input" type="email" value={p.email} onChange={(e) => p.onEmailChange(e.target.value)} />
        </label>
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('employee.phone')}</span>
          <input className="cl-input" value={p.phone} onChange={(e) => p.onPhoneChange(e.target.value)} />
        </label>
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('customer.defaultJobType')}</span>
          <select className="cl-select" value={p.defaultJobTypeId} onChange={(e) => p.onDefaultJobTypeIdChange(e.target.value)}>
            <option value="">—</option>
            {p.jobTypes.filter((j) => j.isActive).map((jt) => (
              <option key={jt.id} value={jt.id}>{jt.translatedName ?? jt.name}</option>
            ))}
          </select>
        </label>
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('customer.defaultPremiseType')}</span>
          <select className="cl-select" value={p.baseTemplateId} onChange={(e) => p.onBaseTemplateIdChange(e.target.value)}>
            <option value="">—</option>
            {p.templates.filter((tpl) => tpl.isActive).map((tpl) => (
              <option key={tpl.id} value={tpl.id}>{tpl.translatedName ?? tpl.name}</option>
            ))}
          </select>
        </label>
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('customer.colRut')}</span>
          <select
            className="cl-select"
            value={p.customerType === 'company' ? 'no' : p.isRut}
            disabled={p.customerType === 'company'}
            onChange={(e) => p.onIsRutChange(e.target.value)}
          >
            <option value="inherit">—</option>
            <option value="yes">{t('common.yes')}</option>
            <option value="no">{t('common.no')}</option>
          </select>
        </label>
        {p.isEditing ? (
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('customer.colStatus')}</span>
            <select className="cl-select" value={p.status} onChange={(e) => p.onStatusChange(e.target.value as 'active' | 'inactive')}>
              <option value="active">{t('status.active')}</option>
              <option value="inactive">{t('status.inactive')}</option>
            </select>
          </label>
        ) : (
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('customer.defaultPremiseName')}</span>
            <input className="cl-input" value={p.defaultSiteName} onChange={(e) => p.onDefaultSiteNameChange(e.target.value)} />
          </label>
        )}
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('customer.hourlyRateSek')}</span>
          <input type="number" min={0} className="cl-input" placeholder="—" value={p.hourlySek} onChange={(e) => p.onHourlySekChange(e.target.value)} />
        </label>
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('customer.perSqmRateSek')}</span>
          <input type="number" min={0} className="cl-input" placeholder="—" value={p.perSqmSek} onChange={(e) => p.onPerSqmSekChange(e.target.value)} />
        </label>
      </div>
      <label className="cl-row" style={{ gap: 6 }}>
        <input type="checkbox" checked={p.defaultRequiresSignoff} onChange={(e) => p.onDefaultRequiresSignoffChange(e.target.checked)} />
        <span>{t('customer.defaultSignoff')}</span>
      </label>
      <div className="cl-row" style={{ justifyContent: 'flex-end', gap: 8 }}>
        {!p.isEditing && (
          <button type="button" className="cl-btn" disabled={p.saving} onClick={p.onCancel}>{t('common.cancel')}</button>
        )}
        <button type="submit" className="cl-btn cl-btn-primary cl-btn-sm" disabled={p.saving}>{t('common.save')}</button>
      </div>
    </form>
  );
}
