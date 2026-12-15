import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Wallet } from 'lucide-react-native';
import { formatIdr, parseIdrAmount } from '../src/domain/idr';
import { useLedger } from '../src/ui/LedgerProvider';
import { MIN_TOUCH_TARGET } from '../src/ui/accessibility';
import { COLORS, FONTS, RADIUS, SPACING, TABULAR_NUMS } from '../src/ui/theme';

const PRESET_QUOTAS = [
  { label: 'Rp50rb', value: 50_000 },
  { label: 'Rp100rb', value: 100_000 },
  { label: 'Rp150rb', value: 150_000 },
] as const;

export interface OnboardingScreenProps {
  readonly onComplete?: () => void;
}

export default function OnboardingScreen({ onComplete }: OnboardingScreenProps) {
  const router = useRouter();
  const insets = useContext(SafeAreaInsetsContext) ?? {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };
  const { isReady, settings, setBaseQuota, updateSettings } = useLedger();
  const [digits, setDigits] = useState('100000');
  const initializedRef = useRef(false);
  const [monthlyInput, setMonthlyInput] = useState('');
  const [showHelper, setShowHelper] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isReady && settings && !initializedRef.current) {
      initializedRef.current = true;
      setDigits(String(settings.base_daily_allocation));
    }
  }, [isReady, settings]);

  const numericValue = Number(digits.replace(/\D/g, '')) || 0;
  const formattedDigits =
    digits === ''
      ? ''
      : digits === '0'
      ? '0'
      : String(numericValue).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const numericMonthly = Number(monthlyInput.replace(/\D/g, '')) || 0;
  const formattedMonthly =
    monthlyInput === ''
      ? ''
      : monthlyInput === '0'
      ? '0'
      : String(numericMonthly).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  function applyMonthlyHelper(text: string) {
    const clean = text.replace(/\D/g, '');
    setMonthlyInput(clean);
    const monthly = Number(clean);
    if (monthly > 0) {
      setDigits(String(Math.max(1000, Math.round(monthly / 30))));
    }
  }

  async function handleSubmit() {
    try {
      const valid = parseIdrAmount(numericValue);
      setErrorMsg(null);
      setSaving(true);
      if (!settings?.onboarding_completed) {
        await updateSettings({ rollover_mode: 'save' });
      }
      await setBaseQuota(valid);
      if (onComplete) {
        onComplete();
      } else {
        router.replace('/(tabs)');
      }
    } catch {
      setErrorMsg('Masukkan kuota harian lebih dari Rp0.');
    } finally {
      setSaving(false);
    }
  }

  if (!isReady) {
    return (
      <View style={styles.loading}>
        <Text style={styles.mutedText}>Menyiapkan penyimpanan lokal...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[
        styles.container,
        {
          paddingTop: Math.max(SPACING.xxl, insets.top + SPACING.lg),
          paddingBottom: Math.max(SPACING.xxl, insets.bottom + SPACING.lg),
        },
      ]}
    >
      <View style={styles.brandHeader}>
        <View style={styles.brandIconCircle}>
          <Wallet size={22} strokeWidth={2} color={COLORS.pineDeep} />
        </View>
        <Text style={styles.brandName}>Frugalcial</Text>
      </View>

      <View style={styles.sheet}>
        <Text style={styles.heading}>Batas jajan harian</Text>
        <Text style={styles.subtitle}>
          Pilih nominal aman per hari. Sisa kuota tengah malam otomatis masuk
          Safe Savings — 100% tersimpan lokal di perangkatmu.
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
            accessibilityLabel="Kuota harian IDR"
          />
        </View>

        <Text style={[styles.preview, TABULAR_NUMS]}>
          {`${formatIdr(numericValue)} / hari`}
        </Text>

        <Pressable
          onPress={() => setShowHelper((v) => !v)}
          style={styles.helperToggle}
          accessibilityRole="button"
        >
          <Text style={styles.helperToggleText}>
            {showHelper
              ? 'Tutup hitung bulanan'
              : 'Hitung dari anggaran bulanan ÷ 30'}
          </Text>
        </Pressable>

        {showHelper ? (
          <View style={styles.helperBox}>
            <Text style={styles.mutedText}>
              Anggaran makan/jajan 1 bulan (IDR):
            </Text>
            <View style={styles.inputWell}>
              <Text style={styles.inputPrefix}>Rp</Text>
              <TextInput
                value={formattedMonthly}
                onChangeText={applyMonthlyHelper}
                keyboardType="number-pad"
                placeholder="3.000.000"
                placeholderTextColor={COLORS.inkSecondary}
                style={[styles.input, TABULAR_NUMS]}
              />
            </View>
          </View>
        ) : null}

        {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

        <Pressable
          onPress={() => void handleSubmit()}
          disabled={saving}
          style={[styles.primaryBtn, saving && styles.primaryBtnDisabled]}
          accessibilityRole="button"
        >
          <Text style={styles.primaryBtnText}>Mulai Pantau Kuota</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.sageCanvas,
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: SPACING.lg,
    backgroundColor: COLORS.sageCanvas,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.lg,
  },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  brandIconCircle: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.matchaBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    fontFamily: FONTS.headingBold,
    fontSize: 22,
    color: COLORS.pineDeep,
    letterSpacing: -0.3,
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: COLORS.surfaceWhite,
    borderColor: COLORS.borderSage,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.xxl,
    gap: SPACING.md,
  },
  heading: {
    fontFamily: FONTS.headingBold,
    fontSize: 22,
    color: COLORS.pineDeep,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 14,
    color: COLORS.inkSecondary,
    lineHeight: 20,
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
    fontSize: 13,
  },
  presetTextActive: {
    color: COLORS.pineDeep,
    fontWeight: '700',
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
    fontSize: 14,
  },
  helperToggle: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
  },
  helperToggleText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.stateNormalText,
    fontSize: 13,
  },
  helperBox: {
    gap: SPACING.sm,
  },
  mutedText: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
    fontSize: 13,
  },
  errorText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.stateDepletedText,
    fontSize: 13,
  },
  primaryBtn: {
    minHeight: 52,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pineDeep,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.xs,
  },
  primaryBtnDisabled: {
    opacity: 0.55,
  },
  primaryBtnText: {
    fontFamily: FONTS.headingBold,
    color: COLORS.inkOnDark,
    fontSize: 15,
  },
});
