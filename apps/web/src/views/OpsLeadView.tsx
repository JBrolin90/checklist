import { useState } from 'react';
import { useLocale } from '../context/LocaleContext.js';
import { CatalogPanel } from './ops/CatalogPanel.js';
import { CustomersSitesPanel } from './ops/CustomersSitesPanel.js';
import { JobsDispatchPanel } from './ops/JobsDispatchPanel.js';
import { NotificationsSyncPanel } from './ops/NotificationsSyncPanel.js';
import { TemplatesOverridesPanel } from './ops/TemplatesOverridesPanel.js';
import { UsersInvitePanel } from './ops/UsersInvitePanel.js';

type OpsTab = 'jobs' | 'customers' | 'templates' | 'catalog' | 'users' | 'notifications';

export function OpsLeadView() {
  const { t } = useLocale();
  const [tab, setTab] = useState<OpsTab>('jobs');

  const tabs: Array<{ id: OpsTab; label: string }> = [
    { id: 'jobs', label: t('nav.jobs') },
    { id: 'customers', label: t('nav.customers') },
    { id: 'templates', label: t('nav.templates') },
    { id: 'catalog', label: t('opsLead.catalog') },
    { id: 'users', label: t('nav.users') },
    { id: 'notifications', label: t('opsLead.inactivityWarnings') },
  ];

  return (
    <div className="cl-stack">
      <div className="cl-tabs" role="tablist">
        {tabs.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={tab === entry.id}
            className={`cl-tab ${tab === entry.id ? 'cl-tab-active' : ''}`}
            onClick={() => setTab(entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {tab === 'jobs' && <JobsDispatchPanel />}
      {tab === 'customers' && <CustomersSitesPanel />}
      {tab === 'templates' && <TemplatesOverridesPanel />}
      {tab === 'catalog' && <CatalogPanel />}
      {tab === 'users' && <UsersInvitePanel />}
      {tab === 'notifications' && <NotificationsSyncPanel />}
    </div>
  );
}
