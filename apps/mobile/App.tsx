import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { t, userHasRole, type JobDto, type SupportedLocale } from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { AuthScreen } from './src/components/AuthScreen';
import { NativeHeader } from './src/components/NativeHeader';
import { UserProfileModal } from './src/components/UserProfileModal';
import { useLocale } from './src/hooks/useLocale';
import { CustomerJobsScreen } from './src/screens/CustomerJobsScreen';
import { EmployeeHomeScreen } from './src/screens/EmployeeHomeScreen';
import { EmployeeJobScreen } from './src/screens/EmployeeJobScreen';
import { OpsLeadScreen } from './src/screens/OpsLeadScreen';
import { SysAdminScreen } from './src/screens/SysAdminScreen';
import { DEFAULT_API_BASE_URL, MobileApiClient } from './src/services/api-client';
import { secureStorage } from './src/services/secure-storage';
import { resolveAvailableScreens, resolveRoleScreen, type AuthSessionUser, type RoleScreenTarget } from './src/services/types';

function MobileAppShell() {
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [serverUrl, setServerUrl] = useState(DEFAULT_API_BASE_URL);
  const [activeEmployeeJob, setActiveEmployeeJob] = useState<JobDto | null>(null);
  const [selectedScreen, setSelectedScreen] = useState<RoleScreenTarget | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const { locale, setLocale } = useLocale(user?.preferredLanguage);

  const api = useMemo(
    () =>
      new MobileApiClient({
        baseUrl: DEFAULT_API_BASE_URL,
        onTokensUpdated: async ({ accessToken, refreshToken }) => {
          await secureStorage.saveTokens(accessToken, refreshToken);
        },
        onAuthExpired: async () => {
          await secureStorage.clearTokens();
          setUser(null);
          setSelectedScreen(null);
          setActiveEmployeeJob(null);
        },
      }),
    [],
  );

  useEffect(() => {
    api.setLocale(locale);
  }, [api, locale]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const stored = await secureStorage.loadAll();
        if (stored.apiBaseUrl) {
          api.setBaseUrl(stored.apiBaseUrl);
          if (active) setServerUrl(stored.apiBaseUrl);
        }
        if (stored.accessToken && stored.refreshToken) {
          api.setTokens(stored.accessToken, stored.refreshToken);
          const meRes = await api.me();
          if (active) setUser(meRes.user);
        }
      } catch {
        await secureStorage.clearTokens();
      } finally {
        if (active) setBootstrapping(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [api]);

  const refreshMe = async () => {
    try {
      const meRes = await api.me();
      setUser(meRes.user);
    } catch {
      // Ignore transient refresh failure
    }
  };

  const handleLocaleChange = (next: SupportedLocale) => {
    void setLocale(next);
    if (user) {
      void api.updateMyLocale(next).catch(() => undefined);
    }
  };

  const handleSignOut = async () => {
    try {
      await api.logout();
    } catch {
      // Ignore network errors during sign-out
    }
    api.setTokens(null, null);
    await secureStorage.clearTokens();
    setActiveEmployeeJob(null);
    setSelectedScreen(null);
    setUser(null);
  };

  if (bootstrapping) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.accent.primary} />
      </View>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        locale={locale}
        initialServerUrl={serverUrl}
        onLocaleChange={handleLocaleChange}
        onLogin={async (username, password, url) => {
          api.setBaseUrl(url);
          setServerUrl(url);
          await secureStorage.setApiBaseUrl(url);
          const res = await api.login({ username, password });
          api.setTokens(res.accessToken, res.refreshToken);
          await secureStorage.saveTokens(res.accessToken, res.refreshToken);
          setUser(res.user);
        }}
        onActivate={async (username, otp, newPassword, url) => {
          api.setBaseUrl(url);
          setServerUrl(url);
          await secureStorage.setApiBaseUrl(url);
          const res = await api.activate({ username, otp, newPassword, preferredLanguage: locale });
          api.setTokens(res.accessToken, res.refreshToken);
          await secureStorage.saveTokens(res.accessToken, res.refreshToken);
          setUser(res.user);
        }}
      />
    );
  }

  const userRoles = user.roles?.length ? user.roles : [user.role];
  const availableScreens = resolveAvailableScreens(userRoles);
  const fallbackTarget = resolveRoleScreen(user.role);
  const target: RoleScreenTarget =
    selectedScreen && availableScreens.includes(selectedScreen) ? selectedScreen : fallbackTarget;
  const headerTitle =
    target === 'sys_admin'
      ? t(locale, 'nav.admin')
      : target === 'employee'
        ? activeEmployeeJob
          ? `Job #${activeEmployeeJob.id.slice(0, 8)}`
          : t(locale, 'nav.myJobs')
        : target === 'customer'
          ? t(locale, 'customer.liveProgress')
          : t(locale, 'opsLead.liveMonitor');

  return (
    <View style={styles.root}>
      <NativeHeader
        title={headerTitle}
        locale={locale}
        roles={userRoles}
        onRolePress={(r) => {
          const next = resolveRoleScreen(r);
          setSelectedScreen(next);
          if (next !== 'employee') setActiveEmployeeJob(null);
        }}
        onProfilePress={() => setProfileOpen(true)}
        onBack={activeEmployeeJob ? () => setActiveEmployeeJob(null) : undefined}
        onLocaleChange={handleLocaleChange}
        onSignOut={() => void handleSignOut()}
      />
      {availableScreens.length > 1 ? (
        <View style={styles.switcherBar}>
          <Text style={styles.switcherLabel}>{t(locale, 'nav.switchRole')}</Text>
          <View style={styles.switcherChips}>
            {availableScreens.map((screen) => {
              const active = screen === target;
              const label =
                screen === 'sys_admin'
                  ? t(locale, 'role.sys_admin')
                  : screen === 'employee'
                    ? t(locale, 'role.employee')
                    : screen === 'customer'
                      ? t(locale, 'role.customer')
                      : t(locale, 'role.ops_lead');
              return (
                <Pressable
                  key={screen}
                  onPress={() => {
                    setSelectedScreen(screen);
                    if (screen !== 'employee') setActiveEmployeeJob(null);
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={[styles.switcherChip, active ? styles.switcherChipActive : null]}
                >
                  <Text style={[styles.switcherChipText, active ? styles.switcherChipTextActive : null]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
      {target === 'sys_admin' ? (
        <SysAdminScreen
          api={api}
          locale={locale}
          currentUserId={user.id}
          onRolesUpdated={() => void refreshMe()}
        />
      ) : target === 'employee' ? (
        activeEmployeeJob ? (
          <EmployeeJobScreen
            api={api}
            locale={locale}
            initialJob={activeEmployeeJob}
            currentUserId={user.id}
          />
        ) : (
          <EmployeeHomeScreen api={api} locale={locale} onSelectJob={setActiveEmployeeJob} />
        )
      ) : target === 'customer' ? (
        <CustomerJobsScreen api={api} locale={locale} />
      ) : (
        <OpsLeadScreen
          api={api}
          locale={locale}
          currentUserId={user.id}
          allowSysAdmin={userHasRole(user, 'sys_admin')}
          onRolesUpdated={() => void refreshMe()}
        />
      )}
      <UserProfileModal
        visible={profileOpen}
        api={api}
        locale={locale}
        onClose={() => setProfileOpen(false)}
        onLocaleChange={handleLocaleChange}
        onSaved={() => void refreshMe()}
      />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <MobileAppShell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface.canvas },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.surface.canvas },
  switcherBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.subtle,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    gap: spacing[2],
  },
  switcherLabel: {
    fontSize: typography.scale.xs.fontSize,
    fontWeight: typography.fontWeights.semibold,
    color: colors.text.secondary,
  },
  switcherChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] },
  switcherChip: {
    borderWidth: 1,
    borderColor: colors.border.default,
    backgroundColor: colors.surface.surfaceSubtle,
    borderRadius: radii.full,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
  },
  switcherChipActive: {
    borderColor: colors.accent.primary,
    backgroundColor: colors.accent.primarySoft,
  },
  switcherChipText: {
    fontSize: typography.scale.xs.fontSize,
    fontWeight: typography.fontWeights.semibold,
    color: colors.text.primary,
  },
  switcherChipTextActive: { color: colors.accent.primary },
});
