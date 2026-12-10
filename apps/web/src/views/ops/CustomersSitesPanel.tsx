import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '../../api/endpoints.js';
import type { CustomerDto, SiteDto } from '../../api/types.js';
import { CustomerStatusBadge } from '../../components/StatusBadge.js';
import { useLocale } from '../../context/LocaleContext.js';

export function CustomersSitesPanel() {
  const { t } = useLocale();
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [name, setName] = useState('');
  const [defaultSiteName, setDefaultSiteName] = useState('');
  const [defaultRequiresSignoff, setDefaultRequiresSignoff] = useState(false);
  const [siteCustomerId, setSiteCustomerId] = useState('');
  const [siteName, setSiteName] = useState('');
  const [siteAddress, setSiteAddress] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [cRes, sRes] = await Promise.all([api.listCustomers(), api.listSites()]);
      setCustomers(cRes.customers);
      setSites(sRes.sites);
      setSiteCustomerId((prev) => prev || cRes.customers[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateCustomer = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createCustomer({
        name: name.trim(),
        defaultRequiresSignoff,
        defaultSiteName: defaultSiteName.trim() || undefined,
      });
      setName('');
      setDefaultSiteName('');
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

  const toggleStatus = async (customer: CustomerDto) => {
    setError(null);
    try {
      await api.updateCustomer(customer.id, {
        status: customer.status === 'active' ? 'inactive' : 'active',
      });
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
          <input
            className="cl-input"
            placeholder="Customer name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            className="cl-input"
            placeholder="Default site name (optional)"
            value={defaultSiteName}
            onChange={(e) => setDefaultSiteName(e.target.value)}
          />
          <label className="cl-row">
            <input
              type="checkbox"
              checked={defaultRequiresSignoff}
              onChange={(e) => setDefaultRequiresSignoff(e.target.checked)}
            />
            <span>{t('customer.signOffTitle')}</span>
          </label>
          <button type="submit" className="cl-btn cl-btn-primary">
            {t('common.save')}
          </button>
        </form>

        <form className="cl-card cl-stack" onSubmit={(e) => void handleCreateSite(e)}>
          <h3 style={{ margin: 0 }}>{t('opsLead.createSite')}</h3>
          <select
            className="cl-select"
            value={siteCustomerId}
            onChange={(e) => setSiteCustomerId(e.target.value)}
            required
          >
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            className="cl-input"
            placeholder="Site name"
            required
            value={siteName}
            onChange={(e) => setSiteName(e.target.value)}
          />
          <input
            className="cl-input"
            placeholder="Address"
            value={siteAddress}
            onChange={(e) => setSiteAddress(e.target.value)}
          />
          <button type="submit" className="cl-btn cl-btn-primary" disabled={!siteCustomerId}>
            {t('common.save')}
          </button>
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
                  </div>
                  <button
                    type="button"
                    className="cl-btn cl-btn-sm"
                    onClick={() => void toggleStatus(customer)}
                  >
                    {customer.status === 'active'
                      ? t('opsLead.deactivateCustomer')
                      : t('opsLead.reactivateCustomer')}
                  </button>
                </div>
                <div className="cl-muted">
                  Sites ({customerSites.length}):{' '}
                  {customerSites.map((s) => s.name).join(', ') || t('common.empty')}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
