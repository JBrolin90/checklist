import type { UserRole } from '@checklist/shared';
import { AppShell } from './components/AppShell.js';
import { AuthScreen } from './components/AuthScreen.js';
import { AuthProvider, useAuth } from './context/AuthContext.js';
import { LocaleProvider, useLocale } from './context/LocaleContext.js';
import { CustomerView } from './views/CustomerView.js';
import { EmployeeView } from './views/EmployeeView.js';
import { OpsLeadView } from './views/OpsLeadView.js';
import { SysAdminView } from './views/SysAdminView.js';

export type RoleViewKey = 'auth' | 'employee' | 'customer' | 'ops_lead' | 'sys_admin';

/**
 * Pure role-to-view resolver for routing and unit testing.
 */
export function resolveRoleView(role: UserRole | null | undefined): RoleViewKey {
  if (!role) return 'auth';
  return role;
}

function AppContent() {
  const { user, loading } = useAuth();
  const { t } = useLocale();

  if (loading) {
    return (
      <AppShell>
        <p className="cl-muted">{t('common.loading')}</p>
      </AppShell>
    );
  }

  const viewKey = resolveRoleView(user?.role);

  return (
    <AppShell>
      {viewKey === 'auth' && <AuthScreen />}
      {viewKey === 'employee' && <EmployeeView />}
      {viewKey === 'customer' && <CustomerView />}
      {viewKey === 'ops_lead' && <OpsLeadView />}
      {viewKey === 'sys_admin' && <SysAdminView />}
    </AppShell>
  );
}

export function App() {
  return (
    <LocaleProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </LocaleProvider>
  );
}
