import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { t, type JobDto, type SupportedLocale } from '@checklist/shared';
import { colors } from '@checklist/ui-design';
import { AuthScreen } from './src/components/AuthScreen';
import { NativeHeader } from './src/components/NativeHeader';
import { useLocale } from './src/hooks/useLocale';
import { CustomerJobsScreen } from './src/screens/CustomerJobsScreen';
import { EmployeeHomeScreen } from './src/screens/EmployeeHomeScreen';
import { EmployeeJobScreen } from './src/screens/EmployeeJobScreen';
import { OpsLeadScreen } from './src/screens/OpsLeadScreen';
import { DEFAULT_API_BASE_URL, MobileApiClient } from './src/services/api-client';
import { secureStorage } from './src/services/secure-storage';
import { resolveRoleScreen, type AuthSessionUser } from './src/services/types';

function MobileAppShell() {
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [serverUrl, setServerUrl] = useState(DEFAULT_API_BASE_URL);
  const [activeEmployeeJob, setActiveEmployeeJob] = useState<JobDto | null>(null);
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

  const target = resolveRoleScreen(user.role);
  const headerTitle =
    target === 'employee'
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
        role={user.role}
        onBack={activeEmployeeJob ? () => setActiveEmployeeJob(null) : undefined}
        onLocaleChange={handleLocaleChange}
        onSignOut={() => void handleSignOut()}
      />
      {target === 'employee' ? (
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
        <OpsLeadScreen api={api} locale={locale} />
      )}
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
});
