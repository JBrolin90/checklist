import React, { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { t, type JobPhotoDto, type SupportedLocale } from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import type { MobileApiClient } from '../services/api-client';
import { buildPhotoUrl } from '../services/types';

export interface PhotoGalleryStripProps {
  api: MobileApiClient;
  photos: readonly JobPhotoDto[];
  locale: SupportedLocale;
}

export function PhotoGalleryStrip({ api, photos, locale }: PhotoGalleryStripProps) {
  const [selected, setSelected] = useState<JobPhotoDto | null>(null);
  const token = api.getAccessToken();

  if (photos.length === 0) return null;

  const makeSource = (photo: JobPhotoDto) => ({
    uri: buildPhotoUrl(api.getBaseUrl(), photo),
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>
        {t(locale, 'customer.exceptionPhotos')} ({photos.length})
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {photos.map((photo) => (
          <Pressable
            key={photo.id}
            onPress={() => setSelected(photo)}
            accessibilityRole="button"
            style={styles.thumbCard}
          >
            <Image source={makeSource(photo)} style={styles.thumb} resizeMode="cover" />
            <Text style={styles.thumbTime}>
              {new Date(photo.createdAt).toLocaleTimeString()}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <Modal
        visible={selected !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelected(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.previewCard}>
            <View style={styles.previewHeader}>
              <Text style={styles.previewTitle}>
                {selected ? new Date(selected.createdAt).toLocaleString() : ''}
              </Text>
              <Pressable onPress={() => setSelected(null)} style={styles.closeBtn}>
                <Text style={styles.closeText}>{t(locale, 'common.close')}</Text>
              </Pressable>
            </View>
            {selected ? (
              <Image
                source={makeSource(selected)}
                style={styles.previewImage}
                resizeMode="contain"
              />
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing[2] },
  heading: {
    fontSize: typography.scale.sm.fontSize,
    fontWeight: typography.fontWeights.bold,
    color: colors.text.primary,
  },
  strip: { gap: spacing[2], paddingVertical: spacing[1] },
  thumbCard: {
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: radii.md,
    backgroundColor: colors.surface.surface,
    padding: spacing[1],
    alignItems: 'center',
    gap: 2,
  },
  thumb: {
    width: 84,
    height: 84,
    borderRadius: radii.sm,
    backgroundColor: colors.surface.surfaceSubtle,
  },
  thumbTime: {
    fontSize: typography.scale.xs.fontSize,
    color: colors.text.muted,
  },
  backdrop: {
    flex: 1,
    backgroundColor: colors.surface.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing[4],
  },
  previewCard: {
    width: '100%',
    maxHeight: '85%',
    backgroundColor: colors.surface.surface,
    borderRadius: radii.lg,
    padding: spacing[3],
    gap: spacing[3],
  },
  previewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing[2],
  },
  previewTitle: {
    flex: 1,
    fontSize: typography.scale.sm.fontSize,
    fontWeight: typography.fontWeights.semibold,
    color: colors.text.primary,
  },
  closeBtn: {
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radii.md,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
  closeText: {
    fontSize: typography.scale.xs.fontSize,
    fontWeight: typography.fontWeights.semibold,
    color: colors.text.primary,
  },
  previewImage: {
    width: '100%',
    height: 380,
    borderRadius: radii.md,
    backgroundColor: colors.surface.surfaceSubtle,
  },
});
