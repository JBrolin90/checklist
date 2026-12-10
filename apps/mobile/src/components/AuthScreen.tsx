import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SUPPORTED_LOCALES, t, type SupportedLocale } from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import { ApiError } from '../services/api-client';

export interface AuthScreenProps {
  locale: SupportedLocale;
  initialServerUrl: string;
  onLocaleChange: (next: SupportedLocale) => void;
  onLogin: (username: string, password: string, serverUrl: string) => Promise<void>;
  onActivate: (
    username: string,
    otp: string,
    newPassword: string,
    serverUrl: string,
  ) => Promise<void>;
}

export function AuthScreen({
  locale,
  initialServerUrl,
  onLocaleChange,
  onLogin,
  onActivate,
}: AuthScreenProps) {
  const { tokens, cardStyle } = usePlatformTheme();
  const [mode, setMode] = useState<'login' | 'activate'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [serverUrl, setServerUrl] = useState(initialServerUrl);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await onLogin(username.trim(), password, serverUrl.trim());
      } else {
        await onActivate(username.trim(), otp.trim(), password, serverUrl.trim());
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setErrorMsg(
          mode === 'activate'
            ? t(locale, 'error.invalidOtp')
            : t(locale, 'error.invalidCredentials'),
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : t(locale, 'error.networkError'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingHorizontal: tokens.screenHorizontalPadding },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.langRow}>
          {SUPPORTED_LOCALES.map((loc) => (
            <Pressable
              key={loc}
              onPress={() => onLocaleChange(loc)}
              style={[
                styles.langBtn,
                { minHeight: tokens.minTouchTarget },
                loc === locale && styles.langBtnActive,
              ]}
            >
              <Text style={[styles.langBtnText, loc === locale && styles.langBtnTextActive]}>
                {loc.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={[styles.card, cardStyle]}>
          <Text style={[styles.heading, { fontFamily: tokens.fontFamily }]}>
            {mode === 'login' ? t(locale, 'auth.loginTitle') : t(locale, 'auth.activateTitle')}
          </Text>
          {mode === 'activate' ? (
            <Text style={styles.hint}>{t(locale, 'auth.otpHint')}</Text>
          ) : null}

          <Text style={styles.label}>{t(locale, 'auth.username')}</Text>
          <TextInput
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, { minHeight: tokens.minTouchTarget }]}
          />

          {mode === 'activate' ? (
            <>
              <Text style={styles.label}>{t(locale, 'auth.otp')}</Text>
              <TextInput
                value={otp}
                onChangeText={setOtp}
                autoCapitalize="characters"
                autoCorrect={false}
                placeholder="ABCD-2345"
                style={[styles.input, styles.otpInput, { minHeight: tokens.minTouchTarget }]}
              />
            </>
          ) : null}

          <Text style={styles.label}>
            {mode === 'login' ? t(locale, 'auth.password') : t(locale, 'auth.newPassword')}
          </Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            style={[styles.input, { minHeight: tokens.minTouchTarget }]}
          />

          <Text style={styles.label}>API Server URL</Text>
          <TextInput
            value={serverUrl}
            onChangeText={setServerUrl}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            style={[styles.input, { minHeight: tokens.minTouchTarget }]}
          />

          {errorMsg ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          <Pressable
            onPress={() => void handleSubmit()}
            disabled={submitting}
            style={[styles.primaryBtn, { minHeight: tokens.minTouchTarget }]}
          >
            {submitting ? (
              <ActivityIndicator color={colors.text.inverse} />
            ) : (
              <Text style={styles.primaryBtnText}>
                {mode === 'login' ? t(locale, 'auth.signIn') : t(locale, 'auth.activate')}
              </Text>
            )}
          </Pressable>

          <Pressable
            onPress={() => {
              setErrorMsg(null);
              setMode(mode === 'login' ? 'activate' : 'login');
            }}
            style={[styles.linkBtn, { minHeight: tokens.minTouchTarget }]}
          >
            <Text style={styles.linkText}>
              {mode === 'login' ? t(locale, 'auth.haveOtp') : t(locale, 'auth.backToLogin')}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface.canvas },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingVertical: spacing[6], gap: spacing[4] },
  langRow: { flexDirection: 'row', justifyContent: 'center', gap: spacing[2] },
  langBtn: {
    paddingHorizontal: spacing[4],
    justifyContent: 'center',
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border.default,
    backgroundColor: colors.surface.surface,
  },
  langBtnActive: { backgroundColor: colors.accent.primary, borderColor: colors.accent.primary },
  langBtnText: { color: colors.text.secondary, fontWeight: typography.fontWeights.semibold },
  langBtnTextActive: { color: colors.text.inverse },
  card: { padding: spacing[5], gap: spacing[3] },
  heading: { fontSize: typography.scale.xl.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  hint: { fontSize: typography.scale.sm.fontSize, color: colors.text.muted },
  label: { fontSize: typography.scale.sm.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.secondary },
  input: {
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radii.md,
    paddingHorizontal: spacing[3],
    fontSize: typography.scale.md.fontSize,
    color: colors.text.primary,
    backgroundColor: colors.surface.surface,
  },
  otpInput: { letterSpacing: 2, fontWeight: typography.fontWeights.bold },
  errorBox: {
    backgroundColor: colors.status.danger.bg,
    borderColor: colors.status.danger.border,
    borderWidth: 1,
    borderRadius: radii.sm,
    padding: spacing[3],
  },
  errorText: { color: colors.status.danger.fg, fontSize: typography.scale.sm.fontSize },
  primaryBtn: {
    backgroundColor: colors.accent.primary,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing[2],
  },
  primaryBtnText: { color: colors.text.inverse, fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.semibold },
  linkBtn: { justifyContent: 'center', alignItems: 'center' },
  linkText: { color: colors.text.link, fontSize: typography.scale.sm.fontSize, fontWeight: typography.fontWeights.semibold },
});
