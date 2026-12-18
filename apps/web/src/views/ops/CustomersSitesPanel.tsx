import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CUSTOMER_TYPES, type CustomerType } from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import type {
  ChecklistTemplateDto,
  CustomerDto,
  JobTypeDto,
  SiteDto,
} from '../../api/types.js';
import { CustomerStatusBadge } from '../../components/StatusBadge.js';
import { useLocale } from '../../context/LocaleContext.js';
import { SiteChecklistCustomizer } from './SiteChecklistCustomizer.js';

function findDefaultTemplateForJobType(
  templates: ChecklistTemplateDto[],
  jobTypeId: string,
): string {
  const explicitDefault = templates.find((tpl) =>
    tpl.jobTypes?.some((l) => l.jobTypeId === jobTypeId && l.isDefault),
  );
  if (explicitDefault) return explicitDefault.id;
  const anyLinked = templates.find((tpl) =>
    tpl.jobTypes?.some((l) => l.jobTypeId === jobTypeId),
  );
  return anyLinked?.id ?? '';
}

export function CustomersSitesPanel() {
  const { locale, t } = useLocale();
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [jobTypes, setJobTypes] = useState<JobTypeDto[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplateDto[]>([]);
  const [name, setName] = useState('');
  const [customerType, setCustomerType] = useState<CustomerType | ''>('');
  const [defaultSiteName, setDefaultSiteName] = useState('');
  const [defaultJobTypeId, setDefaultJobTypeId] = useState('');
  const [baseTemplateId, setBaseTemplateId] = useState('');
  const [defaultRequiresSignoff, setDefaultRequiresSignoff] = useState(false);
  const [siteCustomerId, setSiteCustomerId] = useState('');
  const [siteName, setSiteName] = useState('');
  const [siteAddress, setSiteAddress] = useState('');
  const [customizingSiteId, setCustomizingSiteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [cRes, sRes, jtRes, tplRes] = await Promise.all([
        api.listCustomers(),
        api.listSites(),
        api.listJobTypes(locale),
        api.listTemplates(),
      ]);
      setCustomers(cRes.customers);
      setSites(sRes.sites);
      setJobTypes(jtRes.jobTypes);
      setTemplates(tplRes.templates);
      setSiteCustomerId((prev) => prev || cRes.customers[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [locale, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleNewCustomerJobType = (nextJobTypeId: string) => {
    setDefaultJobTypeId(nextJobTypeId);
    setBaseTemplateId(
      nextJobTypeId ? findDefaultTemplateForJobType(templates, nextJobTypeId) : '',
    );
  };

  const handleCreateCustomer = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createCustomer({
        name: name.trim(),
        customerType: customerType || null,
        isRutEligible: customerType === 'company' ? false : undefined,
        defaultJobTypeId: defaultJobTypeId || null,
        baseTemplateId: baseTemplateId || null,
        defaultRequiresSignoff,
        defaultSiteName: defaultSiteName.trim() || undefined,
      });
      setName('');
      setCustomerType('');
      setDefaultSiteName('');
      setDefaultJobTypeId('');
      setBaseTemplateId('');
      setDefaultRequiresSignoff(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleCreateSite = async (e: FormEvent) => {
    e.preventDefault();
    if (!siteCustomerId) return;
    setError(null);
    try {
      await api.createSite({
        customerId: siteCustomerId,
        name: siteName.trim(),
        address: siteAddress.trim() || undefined,
      });
      setSiteName('');
      setSiteAddress('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const patchCustomer = async (
    customerId: string,
    patch: {
      status?: 'active' | 'inactive';
      customerType?: CustomerType | null;
      isRutEligible?: boolean | null;
      defaultJobTypeId?: string | null;
      baseTemplateId?: string | null;
    },
  ) => {
    setError(null);
    try {
      await api.updateCustomer(customerId, patch);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const patchSiteBase = async (siteId: string, nextTemplateId: string) => {
    setError(null);
    try {
      await api.updateSite(siteId, { baseTemplateId: nextTemplateId || null });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <div className="cl-stack">
      {error && <div className="cl-error">{error}</div>}

      <div className="cl-grid-2">
        <form className="cl-card cl-stack" onSubmit={(e) => void handleCreateCustomer(e)}>
          <h3 style={{ margin: 0 }}>{t('opsLead.createCustomer')}</h3>
          <input className="cl-input" placeholder="Customer name" required value={name} onChange={(e) => setName(e.target.value)} />
          <select className="cl-select" value={customerType} onChange={(e) => setCustomerType(e.target.value as CustomerType | '')}>
            <option value="">{t('opsLead.customerType')}: {t('opsLead.customerUnclassified')}</option>
            {CUSTOMER_TYPES.map((ct) => (
              <option key={ct} value={ct}>
                {ct === 'private' ? t('opsLead.customerPrivate') : t('opsLead.customerCompany')}
              </option>
            ))}
          </select>
          <input className="cl-input" placeholder="Default site name (optional)" value={defaultSiteName} onChange={(e) => setDefaultSiteName(e.target.value)} />
          <select className="cl-select" value={defaultJobTypeId} onChange={(e) => handleNewCustomerJobType(e.target.value)}>
            <option value="">Default Job Type (optional)</option>
            {jobTypes.map((jt) => <option key={jt.id} value={jt.id}>{jt.translatedName ?? jt.name}</option>)}
          </select>
          <select className="cl-select" value={baseTemplateId} onChange={(e) => setBaseTemplateId(e.target.value)}>
            <option value="">{t('opsLead.baseChecklist')} (auto from job type)</option>
            {templates.map((tpl) => <option key={tpl.id} value={tpl.id}>{tpl.name}</option>)}
          </select>
          <label className="cl-row">
            <input type="checkbox" checked={defaultRequiresSignoff} onChange={(e) => setDefaultRequiresSignoff(e.target.checked)} />
            <span>{t('customer.signOffTitle')}</span>
          </label>
          <button type="submit" className="cl-btn cl-btn-primary">{t('common.save')}</button>
        </form>

        <form className="cl-card cl-stack" onSubmit={(e) => void handleCreateSite(e)}>
          <h3 style={{ margin: 0 }}>{t('opsLead.createSite')}</h3>
          <select className="cl-select" value={siteCustomerId} onChange={(e) => setSiteCustomerId(e.target.value)} required>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input className="cl-input" placeholder="Site name" required value={siteName} onChange={(e) => setSiteName(e.target.value)} />
          <input className="cl-input" placeholder="Address" value={siteAddress} onChange={(e) => setSiteAddress(e.target.value)} />
          <button type="submit" className="cl-btn cl-btn-primary" disabled={!siteCustomerId}>{t('common.save')}</button>
        </form>
      </div>

      <div className="cl-card cl-stack">
        <h3 style={{ margin: 0 }}>{t('nav.customers')}</h3>
        <ul className="cl-list">
          {customers.map((customer) => {
            const customerSites = sites.filter((s) => s.customerId === customer.id);
            return (
              <li key={customer.id} className="cl-list-item cl-stack" style={{ gap: 'var(--cl-space-2)' }}>
                <div className="cl-row-between">
                  <div className="cl-row">
                    <strong>{customer.name}</strong>
                    <CustomerStatusBadge status={customer.status} />
                    <select
                      className="cl-select"
                      style={{ width: 'auto' }}
                      aria-label={t('opsLead.customerType')}
                      value={customer.customerType ?? ''}
                      onChange={(e) => {
                        const next = (e.target.value || null) as CustomerType | null;
                        void patchCustomer(customer.id, {
                          customerType: next,
                          ...(next === 'company' ? { isRutEligible: false } : {}),
                        });
                      }}
                    >
                      <option value="">{t('opsLead.customerUnclassified')}</option>
                      <option value="private">{t('opsLead.customerPrivate')}</option>
                      <option value="company">{t('opsLead.customerCompany')}</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    className="cl-btn cl-btn-sm"
                    onClick={() =>
                      void patchCustomer(customer.id, {
                        status: customer.status === 'active' ? 'inactive' : 'active',
                      })
                    }
                  >
                    {customer.status === 'active' ? t('opsLead.deactivateCustomer') : t('opsLead.reactivateCustomer')}
                  </button>
                </div>

                <div className="cl-grid-2">
                  <select
                    className="cl-select"
                    value={customer.defaultJobTypeId ?? ''}
                    onChange={(e) =>
                      void patchCustomer(customer.id, { defaultJobTypeId: e.target.value || null })
                    }
                  >
                    <option value="">Default Job Type: None</option>
                    {jobTypes.map((jt) => <option key={jt.id} value={jt.id}>{jt.translatedName ?? jt.name}</option>)}
                  </select>
                  <select
                    className="cl-select"
                    value={customer.baseTemplateId ?? ''}
                    onChange={(e) =>
                      void patchCustomer(customer.id, { baseTemplateId: e.target.value || null })
                    }
                  >
                    <option value="">{t('opsLead.baseChecklist')}: Job-Type Default</option>
                    {templates.map((tpl) => <option key={tpl.id} value={tpl.id}>{tpl.name}</option>)}
                  </select>
                </div>

                {customerSites.map((s) => (
                  <div key={s.id} className="cl-row-between" style={{ paddingTop: 4 }}>
                    <span className="cl-muted">{s.name}</span>
                    <div className="cl-row">
                      <select
                        className="cl-select"
                        style={{ width: 'auto' }}
                        value={s.baseTemplateId ?? ''}
                        onChange={(e) => void patchSiteBase(s.id, e.target.value)}
                      >
                        <option value="">Inherit customer base</option>
                        {templates.map((tpl) => <option key={tpl.id} value={tpl.id}>{tpl.name}</option>)}
                      </select>
                      <button
                        type="button"
                        className="cl-btn cl-btn-sm"
                        onClick={() => setCustomizingSiteId(customizingSiteId === s.id ? null : s.id)}
                      >
                        {t('opsLead.customizeChecklist')}
                      </button>
                    </div>
                  </div>
                ))}
              </li>
            );
          })}
        </ul>
      </div>

      {customizingSiteId && (
        <SiteChecklistCustomizer
          customers={customers}
          sites={sites}
          templates={templates}
          initialSiteId={customizingSiteId}
          onBaseChanged={load}
        />
      )}
    </div>
  );
}
