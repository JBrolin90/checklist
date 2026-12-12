import { useEffect, useState } from 'react';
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
export function resolveRoleView(
  role: UserRole | null | undefined,
  preferredRole?: UserRole | null,
  roles?: readonly UserRole[],
): RoleViewKey {
  if (!role) return 'auth';
  if (preferredRole && roles?.includes(preferredRole)) return preferredRole;
  return role;
}

function AppContent() {
  const { user, loading } = useAuth();
  const { t } = useLocale();
  const [activeRole, setActiveRole] = useState<UserRole | null>(null);

  useEffect(() => {
    if (!user) {
      setActiveRole(null);
    } else {
      const userRoles = user.roles?.length ? user.roles : [user.role];
      setActiveRole((prev) => (prev && userRoles.includes(prev) ? prev : user.role));
    }
  }, [user]);

  if (loading) {
    return (
      <AppShell>
        <p className="cl-muted">{t('common.loading')}</p>
      </AppShell>
    );
  }

  const viewKey = resolveRoleView(user?.role, activeRole, user?.roles);

  return (
    <AppShell activeRole={activeRole} onRoleChange={setActiveRole}>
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
