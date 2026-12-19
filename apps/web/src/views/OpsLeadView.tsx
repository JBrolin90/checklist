import { useEffect, useState } from 'react';
import { api } from '../api/endpoints.js';
import { useLocale } from '../context/LocaleContext.js';
import { CustomersPanel } from './ops/CustomersPanel.js';
import { EmployeesPanel } from './ops/EmployeesPanel.js';
import { JobsDispatchPanel } from './ops/JobsDispatchPanel.js';
import { LibraryPanel } from './ops/library/LibraryPanel.js';
import { NotificationsSyncPanel } from './ops/NotificationsSyncPanel.js';
import { PremisesPanel } from './ops/PremisesPanel.js';
import { UsersInvitePanel } from './ops/UsersInvitePanel.js';

type OpsTab = 'jobs' | 'customers' | 'premises' | 'employees' | 'library' | 'users' | 'notifications';

export function OpsLeadView() {
  const { t } = useLocale();
  const [tab, setTab] = useState<OpsTab>('jobs');
  const [selectedSiteId, setSelectedSiteId] = useState<string | undefined>(undefined);
  const [warningCount, setWarningCount] = useState(0);

  useEffect(() => {
    void api
      .listNotifications()
      .then((res) => setWarningCount(res.notifications.filter((n) => !n.readAt).length))
      .catch(() => setWarningCount(0));
  }, [tab]);

  const handleOpenPremise = (siteId: string) => {
    setSelectedSiteId(siteId);
    setTab('premises');
  };

  const tabs: Array<{ id: OpsTab; label: string }> = [
    { id: 'jobs', label: t('nav.jobs') },
    { id: 'customers', label: t('nav.customers') },
    { id: 'premises', label: t('nav.premises') },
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
      {tab === 'customers' && <CustomersPanel onOpenPremise={handleOpenPremise} />}
      {tab === 'premises' && <PremisesPanel initialCustomizeSiteId={selectedSiteId} />}
      {tab === 'employees' && <EmployeesPanel />}
      {tab === 'library' && <LibraryPanel />}
      {tab === 'users' && <UsersInvitePanel />}
      {tab === 'notifications' && <NotificationsSyncPanel />}
    </div>
  );
}
