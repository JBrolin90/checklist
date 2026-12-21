import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t, type SupportedLocale } from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import type { ApiNotification } from '../services/types';

export interface OpsNotificationsTabProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  notifications: ApiNotification[];
  onUpdated: () => void;
}

export function OpsNotificationsTab({
  api,
  locale,
  notifications,
  onUpdated,
}: OpsNotificationsTabProps) {
  const { cardStyle } = usePlatformTheme();
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleMarkRead = async (id: string) => {
    setBusyId(id);
    try {
      await api.ops.markNotificationRead(id);
      onUpdated();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={[styles.card, cardStyle]}>
      <Text style={styles.title}>{t(locale, 'opsLead.inactivityWarnings')}</Text>
      {notifications.length === 0 ? (
        <Text style={styles.muted}>{t(locale, 'common.empty')}</Text>
      ) : (
        notifications.map((n) => {
          const isRead = Boolean(n.readAt || n.isRead);
          return (
            <View key={n.id} style={[styles.row, !isRead && styles.rowUnread]}>
              <View style={styles.rowBody}>
                <Text style={styles.rowTitle}>{n.title ?? n.type ?? t(locale, 'opsLead.inactivityWarnings')}</Text>
                <Text style={styles.bodyText}>{n.body ?? n.message ?? ''}</Text>
                <Text style={styles.muted}>{new Date(n.createdAt).toLocaleString()}</Text>
              </View>
              {!isRead ? (
                <Pressable
                  onPress={() => void handleMarkRead(n.id)}
                  disabled={busyId === n.id}
                  style={styles.readBtn}
                >
                  <Text style={styles.readText}>{t(locale, 'common.confirm')}</Text>
                </Pressable>
              ) : null}
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing[4], gap: spacing[3] },
  title: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  muted: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted },
  row: { borderTopWidth: 1, borderTopColor: colors.border.subtle, paddingTop: spacing[2], flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2] },
  rowUnread: { backgroundColor: colors.status.warning.bg, padding: spacing[2], borderRadius: radii.md, borderTopWidth: 0 },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontSize: typography.scale.sm.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.primary },
  bodyText: { fontSize: typography.scale.xs.fontSize, color: colors.text.secondary },
  readBtn: { borderWidth: 1, borderColor: colors.border.default, borderRadius: radii.full, paddingHorizontal: spacing[2], paddingVertical: 4, backgroundColor: colors.surface.surface },
  readText: { fontSize: typography.scale.xs.fontSize, color: colors.accent.primary, fontWeight: typography.fontWeights.semibold },
});
