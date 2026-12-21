import React, { useContext } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { formatIdr } from '../../domain/idr';
import { MIN_TOUCH_TARGET, scaledFont } from '../../ui/accessibility';
import { COLORS, ELEVATION, FONTS, RADIUS, SPACING, TABULAR_NUMS } from '../../ui/theme';

export interface SplitBillImageViewerModalProps {
  readonly visible: boolean;
  readonly imageUri: string | null;
  readonly transactionName: string;
  readonly transactionAmount: number;
  readonly fontScale: number;
  readonly onClose: () => void;
}

export function SplitBillImageViewerModal({
  visible,
  imageUri,
  transactionName,
  transactionAmount,
  fontScale,
  onClose,
}: SplitBillImageViewerModalProps) {
  const insets = useContext(SafeAreaInsetsContext) ?? {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };

  return (
    <Modal
      visible={visible && Boolean(imageUri)}
      animationType={Platform.OS === 'web' ? 'fade' : 'slide'}
      transparent
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.backdrop,
          {
            paddingTop: Math.max(SPACING.lg, insets.top + SPACING.sm),
            paddingBottom: Math.max(SPACING.lg, insets.bottom + SPACING.sm),
          },
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Tutup tampilan foto transaksi"
        />

        <View testID="sb-image-viewer-modal" style={styles.card}>
          <View style={styles.headerRow}>
            <View style={styles.titleCol}>
              <Text
                style={[styles.title, { fontSize: scaledFont(16, fontScale) }]}
                numberOfLines={1}
              >
                {transactionName}
              </Text>
              <Text
                style={[
                  styles.subtitle,
                  TABULAR_NUMS,
                  { fontSize: scaledFont(13, fontScale) },
                ]}
              >
                {formatIdr(transactionAmount)}
              </Text>
            </View>
            <Pressable
              testID="sb-image-viewer-close"
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Tutup foto"
            >
              <X size={20} color={COLORS.inkSecondary} />
            </Pressable>
          </View>

          {imageUri ? (
            <Image
              testID="sb-image-viewer-img"
              source={{ uri: imageUri }}
              style={styles.fullImage}
              resizeMode="contain"
              accessibilityLabel={`Foto bukti transaksi ${transactionName}`}
            />
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlayScrim,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
  },
  card: {
    width: '100%',
    maxWidth: 620,
    maxHeight: '88%',
    backgroundColor: COLORS.surfaceWhite,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...ELEVATION.overlay,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  titleCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: FONTS.headingBold,
    color: COLORS.inkPrimary,
  },
  subtitle: {
    fontFamily: FONTS.bodySemiBold,
    color: COLORS.stateNormalText,
  },
  closeBtn: {
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullImage: {
    width: '100%',
    height: 380,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.sageCanvas,
  },
});
