import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatIdr, parseIdrAmount } from '../src/domain/idr';
import { useLedger } from '../src/ui/LedgerProvider';
import { MIN_TOUCH_TARGET } from '../src/ui/accessibility';
import { COLORS, RADIUS, SPACING, TABULAR_NUMS } from '../src/ui/theme';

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
      setErrorMsg('Enter a daily quota greater than Rp0.');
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
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.sheet}>
        <Text style={styles.heading}>Batas jajan harian</Text>
        <Text style={styles.subtitle}>
          Pilih nominal aman per hari. Sisa kuota tengah malam otomatis masuk Safe Savings.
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

        <TextInput
          value={digits}
          onChangeText={(t) => {
            setDigits(t.replace(/\D/g, ''));
            setErrorMsg(null);
          }}
          keyboardType="number-pad"
          placeholder="100000"
          style={[styles.input, TABULAR_NUMS]}
          accessibilityLabel="Kuota harian IDR"
        />
        <Text style={[styles.preview, TABULAR_NUMS]}>
          {`${formatIdr(numericValue)} / hari`}
        </Text>

        <Pressable
          onPress={() => setShowHelper((v) => !v)}
          style={styles.helperToggle}
        >
          <Text style={styles.helperToggleText}>
            {showHelper ? 'Tutup hitung bulanan' : 'Hitung dari anggaran bulanan ÷ 30'}
          </Text>
        </Pressable>

        {showHelper ? (
          <View style={styles.helperBox}>
            <Text style={styles.mutedText}>Anggaran makan/jajan 1 bulan (IDR):</Text>
            <TextInput
              value={monthlyInput}
              onChangeText={applyMonthlyHelper}
              keyboardType="number-pad"
              placeholder="3000000"
              style={[styles.input, TABULAR_NUMS]}
            />
          </View>
        ) : null}

        {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

        <Pressable
          onPress={handleSubmit}
          disabled={saving}
          style={styles.primaryBtn}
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
    backgroundColor: COLORS.bgCanvas,
  },
  container: {
    flexGrow: 1,
    padding: SPACING.xxl,
    backgroundColor: COLORS.bgCanvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: COLORS.bgSurface,
    borderColor: COLORS.borderHairline,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.xxl,
    gap: SPACING.md,
  },
  heading: {
    fontSize: 22,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  presetChip: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    backgroundColor: COLORS.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipActive: {
    backgroundColor: COLORS.accentSurface,
    borderColor: COLORS.accent,
  },
  presetText: {
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  presetTextActive: {
    color: COLORS.accent,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    minHeight: MIN_TOUCH_TARGET,
    fontSize: 18,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.bgCanvas,
  },
  preview: {
    color: COLORS.textSecondary,
    fontSize: 14,
  },
  helperToggle: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
  },
  helperToggleText: {
    color: COLORS.accent,
    fontSize: 13,
    fontWeight: '500',
  },
  helperBox: {
    gap: SPACING.sm,
  },
  mutedText: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  errorText: {
    color: '#991B1B',
    fontSize: 13,
  },
  primaryBtn: {
    minHeight: 48,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.sm,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 15,
  },
});
