import { useEffect, useState } from 'react';
import { api } from '../api/endpoints.js';
import { useLocale } from '../context/LocaleContext.js';
import { CustomersSitesPanel } from './ops/CustomersSitesPanel.js';
import { EmployeesPanel } from './ops/EmployeesPanel.js';
import { JobsDispatchPanel } from './ops/JobsDispatchPanel.js';
import { LibraryPanel } from './ops/library/LibraryPanel.js';
import { NotificationsSyncPanel } from './ops/NotificationsSyncPanel.js';
import { UsersInvitePanel } from './ops/UsersInvitePanel.js';

type OpsTab = 'jobs' | 'customers' | 'employees' | 'library' | 'users' | 'notifications';

export function OpsLeadView() {
  const { t } = useLocale();
  const [tab, setTab] = useState<OpsTab>('jobs');
  const [warningCount, setWarningCount] = useState(0);

  useEffect(() => {
    void api
      .listNotifications()
      .then((res) => setWarningCount(res.notifications.filter((n) => !n.readAt).length))
      .catch(() => setWarningCount(0));
  }, [tab]);

  const tabs: Array<{ id: OpsTab; label: string }> = [
    { id: 'jobs', label: t('nav.jobs') },
    { id: 'customers', label: t('nav.customers') },
    { id: 'employees', label: t('nav.employees') },
    { id: 'library', label: t('nav.library') },
    { id: 'users', label: t('nav.users') },
    {
      id: 'notifications',
      label: warningCount > 0 ? `${t('opsLead.inactivityWarnings')} (${warningCount})` : t('opsLead.inactivityWarnings'),
    },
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
      {tab === 'employees' && <EmployeesPanel />}
      {tab === 'library' && <LibraryPanel />}
      {tab === 'users' && <UsersInvitePanel />}
      {tab === 'notifications' && <NotificationsSyncPanel />}
    </div>
  );
}
