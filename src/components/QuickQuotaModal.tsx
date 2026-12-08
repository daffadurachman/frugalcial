import React, { useContext, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { formatIdr, parseIdrAmount } from '../domain/idr';
import type { IdrAmount } from '../domain/types';
import { MIN_TOUCH_TARGET, scaledFont } from '../ui/accessibility';
import {
  COLORS,
  ELEVATION,
  FONTS,
  RADIUS,
  SPACING,
  TABULAR_NUMS,
} from '../ui/theme';

const PRESET_QUOTAS = [
  { label: 'Rp50rb', value: 50_000 },
  { label: 'Rp100rb', value: 100_000 },
  { label: 'Rp150rb', value: 150_000 },
] as const;

export interface QuickQuotaModalProps {
  readonly visible: boolean;
  readonly initialAllocation: number;
  readonly fontScale: number;
  readonly onClose: () => void;
  readonly onSave: (amount: IdrAmount) => Promise<void>;
}

export function QuickQuotaModal({
  visible,
  initialAllocation,
  fontScale,
  onClose,
  onSave,
}: QuickQuotaModalProps) {
  const insets = useContext(SafeAreaInsetsContext) ?? {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };
  const [digits, setDigits] = useState(String(initialAllocation));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setDigits(String(initialAllocation));
      setErrorMsg(null);
    }
  }, [initialAllocation, visible]);

  const numericValue = Number(digits.replace(/\D/g, '')) || 0;
  const formattedDigits =
    digits === ''
      ? ''
      : digits === '0'
      ? '0'
      : String(numericValue).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  async function handleSave() {
    try {
      const valid = parseIdrAmount(numericValue);
      setErrorMsg(null);
      setSaving(true);
      await onSave(valid);
      onClose();
    } catch {
      setErrorMsg('Masukkan kuota harian lebih dari Rp0.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Tutup ubah kuota"
        />
        <View
          testID="quick-quota-modal"
          style={[
            styles.sheet,
            { paddingBottom: Math.max(SPACING.xl, insets.bottom + SPACING.md) },
          ]}
        >
          <Text style={[styles.title, { fontSize: scaledFont(18, fontScale) }]}>
            Ubah Kuota Harian
          </Text>
          <Text style={[styles.subtitle, { fontSize: scaledFont(13, fontScale) }]}>
            Carryover dan transaksi hari ini tetap aman.
          </Text>

          <View style={styles.presetsRow}>
            {PRESET_QUOTAS.map((preset) => {
              const active = numericValue === preset.value;
              return (
                <Pressable
                  key={preset.label}
                  onPress={() => {
                    setDigits(String(preset.value));
                    setErrorMsg(null);
                  }}
                  style={[styles.presetChip, active && styles.presetChipActive]}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.presetText,
                      active && styles.presetTextActive,
                      { fontSize: scaledFont(13, fontScale) },
                    ]}
                  >
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.inputWell}>
            <Text style={styles.inputPrefix}>Rp</Text>
            <TextInput
              value={formattedDigits}
              onChangeText={(t) => {
                setDigits(t.replace(/\D/g, ''));
                setErrorMsg(null);
              }}
              keyboardType="number-pad"
              placeholder="100.000"
              placeholderTextColor={COLORS.inkSecondary}
              style={[styles.input, TABULAR_NUMS]}
              accessibilityLabel="Input kuota harian cepat"
            />
          </View>

          <Text style={[styles.preview, TABULAR_NUMS]}>
            {`${formatIdr(numericValue)} / hari`}
          </Text>

          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

          <View style={styles.actionsRow}>
            <Pressable
              onPress={onClose}
              disabled={saving}
              style={styles.cancelBtn}
              accessibilityRole="button"
            >
              <Text style={styles.cancelText}>Batal</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleSave()}
              disabled={saving}
              style={[styles.saveBtn, saving && styles.btnDisabled]}
              accessibilityRole="button"
            >
              <Text style={styles.saveText}>Simpan Kuota</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlayScrim,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: COLORS.surfaceWhite,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
    ...ELEVATION.overlay,
  },
  title: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
  },
  subtitle: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  presetChip: {
    flex: 1,
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipActive: {
    backgroundColor: COLORS.matchaSoft,
    borderColor: COLORS.pineDeep,
  },
  presetText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkPrimary,
  },
  presetTextActive: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
  },
  inputWell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    minHeight: 52,
    backgroundColor: COLORS.sageCanvas,
  },
  inputPrefix: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 16,
    color: COLORS.inkSecondary,
  },
  input: {
    flex: 1,
    minHeight: 48,
    fontFamily: FONTS.bodyBold,
    fontSize: 20,
    color: COLORS.pineDeep,
  },
  preview: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkSecondary,
    fontSize: 13,
  },
  errorText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.stateDepletedText,
    fontSize: 13,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  cancelBtn: {
    flex: 1,
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    backgroundColor: COLORS.surfaceWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkPrimary,
    fontSize: 14,
  },
  saveBtn: {
    flex: 1.2,
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pineDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    opacity: 0.55,
  },
  saveText: {
    fontFamily: FONTS.headingBold,
    color: COLORS.inkOnDark,
    fontSize: 14,
  },
});
