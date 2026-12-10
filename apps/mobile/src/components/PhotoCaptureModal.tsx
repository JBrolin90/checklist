import React, { useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t, type SupportedLocale } from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';

export interface PhotoCaptureModalProps {
  visible: boolean;
  locale: SupportedLocale;
  onClose: () => void;
  onCaptured: (photoUri: string) => Promise<void>;
}

export function PhotoCaptureModal({
  visible,
  locale,
  onClose,
  onCaptured,
}: PhotoCaptureModalProps) {
  const insets = useSafeAreaInsets();
  const { tokens } = usePlatformTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);
  const [capturing, setCapturing] = useState(false);

  const handleCapture = async () => {
    if (!cameraRef.current || capturing) return;
    setCapturing(true);
    try {
      const pic = await cameraRef.current.takePictureAsync({ quality: 0.85, skipProcessing: false });
      if (pic?.uri) {
        await onCaptured(pic.uri);
      }
      onClose();
    } finally {
      setCapturing(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, spacing[4]) }]}>
        <View style={styles.topBar}>
          <Text style={styles.title}>{t(locale, 'employee.addPhoto')}</Text>
          <Pressable
            onPress={onClose}
            style={[styles.closeBtn, { minHeight: tokens.minTouchTarget, minWidth: tokens.minTouchTarget }]}
          >
            <Text style={styles.closeText}>{t(locale, 'common.close')}</Text>
          </Pressable>
        </View>

        {!permission?.granted ? (
          <View style={styles.permissionBox}>
            <Text style={styles.permissionText}>{t(locale, 'employee.photoImmutableHint')}</Text>
            <Pressable
              onPress={() => void requestPermission()}
              style={[styles.captureBtn, { minHeight: tokens.minTouchTarget }]}
            >
              <Text style={styles.captureText}>{t(locale, 'common.confirm')}</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.cameraContainer}>
            <CameraView ref={cameraRef} style={styles.camera} facing="back" />
            <View style={styles.footer}>
              <Text style={styles.hint}>{t(locale, 'employee.photoImmutableHint')}</Text>
              <Pressable
                onPress={() => void handleCapture()}
                disabled={capturing}
                style={[styles.captureBtn, { minHeight: tokens.minTouchTarget }]}
              >
                {capturing ? (
                  <ActivityIndicator color={colors.text.inverse} />
                ) : (
                  <Text style={styles.captureText}>{t(locale, 'employee.addPhoto')}</Text>
                )}
              </Pressable>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.text.primary },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
  },
  title: { color: colors.text.inverse, fontSize: typography.scale.lg.fontSize, fontWeight: typography.fontWeights.bold },
  closeBtn: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing[3] },
  closeText: { color: colors.text.inverse, fontWeight: typography.fontWeights.semibold },
  permissionBox: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing[6], gap: spacing[4] },
  permissionText: { color: colors.text.inverse, textAlign: 'center', fontSize: typography.scale.md.fontSize },
  cameraContainer: { flex: 1 },
  camera: { flex: 1 },
  footer: { padding: spacing[4], gap: spacing[2], backgroundColor: colors.surface.overlay },
  hint: { color: colors.border.default, fontSize: typography.scale.xs.fontSize, textAlign: 'center' },
  captureBtn: {
    backgroundColor: colors.accent.primary,
    borderRadius: radii.md,
    paddingHorizontal: spacing[5],
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureText: { color: colors.text.inverse, fontWeight: typography.fontWeights.bold, fontSize: typography.scale.md.fontSize },
});
