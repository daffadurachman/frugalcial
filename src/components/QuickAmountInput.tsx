import React from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { RotateCcw } from 'lucide-react-native';
import { formatIdr, MAX_IDR_AMOUNT } from '../domain/idr';
import type { QuotaSnapshot, TransactionType } from '../domain/types';
import { computeQuotaMetrics } from '../ledger/quotaMath';
import { MIN_TOUCH_TARGET, scaledFont } from '../ui/accessibility';
import {
  COLORS,
  FONTS,
  QUOTA_BAND_TOKENS,
  RADIUS,
  SPACING,
  TABULAR_NUMS,
} from '../ui/theme';

const QUICK_CHIPS = [
  { label: '+5rb', delta: 5_000 },
  { label: '+10rb', delta: 10_000 },
  { label: '+15rb', delta: 15_000 },
  { label: '+25rb', delta: 25_000 },
  { label: '+50rb', delta: 50_000 },
] as const;

export interface QuickAmountInputProps {
  readonly value: string;
  readonly onChangeValue: (nextDigits: string) => void;
  readonly fontScale: number;
  readonly quotaSnapshot?: QuotaSnapshot | null;
  readonly txType?: TransactionType;
  readonly bleedHorizontal?: boolean;
}

function formatDigitsWithDots(amount: number): string {
  const safe = Math.max(0, Math.trunc(Number.isFinite(amount) ? amount : 0));
  return String(safe).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function triggerChipHaptic() {
  if (Platform.OS === 'web') return;
  try {
    void Haptics.selectionAsync();
  } catch {
    // Ignore in environments without haptic hardware.
  }
}

export function QuickAmountInput({
  value,
  onChangeValue,
  fontScale,
  quotaSnapshot,
  txType = 'expense',
  bleedHorizontal = false,
}: QuickAmountInputProps) {
  const numericValue = Number(value.replace(/\D/g, '')) || 0;

  function handleChipPress(delta: number) {
    triggerChipHaptic();
    const next = Math.min(MAX_IDR_AMOUNT, numericValue + delta);
    onChangeValue(String(next));
  }

  const projected =
    txType === 'expense' && numericValue > 0 && quotaSnapshot
      ? computeQuotaMetrics(
          quotaSnapshot.baseAllocation,
          quotaSnapshot.carryoverAmount,
          quotaSnapshot.spent + numericValue
        )
      : null;
  const projectedTokens = projected ? QUOTA_BAND_TOKENS[projected.band] : null;

  return (
    <View style={styles.container}>
      <View style={styles.heroDisplay} accessibilityLabel="Nominal IDR">
        <Text
          style={[
            styles.heroPrefix,
            { fontSize: scaledFont(20, fontScale) },
          ]}
        >
          Rp
        </Text>
        <Text
          testID="hero-amount-value"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[
            styles.heroValue,
            TABULAR_NUMS,
            numericValue === 0 && styles.heroValueZero,
            { fontSize: scaledFont(36, fontScale) },
          ]}
        >
          {formatDigitsWithDots(numericValue)}
        </Text>
      </View>

      {projected && projectedTokens ? (
        <View
          testID="quota-impact-preview"
          style={[
            styles.impactPill,
            { backgroundColor: projectedTokens.badgeBg },
          ]}
        >
          <Text
            style={[
              styles.impactText,
              TABULAR_NUMS,
              {
                color: projectedTokens.badgeText,
                fontSize: scaledFont(12, fontScale),
              },
            ]}
          >
            {projected.overspentAmount > 0
              ? `Akan Overbudget ${formatIdr(projected.overspentAmount)}`
              : `Sisa kuota nanti: ${formatIdr(projected.remaining)} (${projected.displayPercent}%)`}
          </Text>
        </View>
      ) : (
        <View style={styles.impactSpacer} />
      )}

      <ScrollView
        testID="quick-chips-scroll"
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[
          styles.chipsScrollView,
          bleedHorizontal && styles.chipsScrollViewBleed,
        ]}
        contentContainerStyle={[
          styles.chipsScroll,
          bleedHorizontal && styles.chipsScrollBleed,
        ]}
      >
        {numericValue > 0 ? (
          <Pressable
            onPress={() => {
              triggerChipHaptic();
              onChangeValue('');
            }}
            style={styles.resetChip}
            accessibilityRole="button"
            accessibilityLabel="Ulang nominal"
          >
            <RotateCcw size={13} strokeWidth={2} color={COLORS.pineDeep} />
            <Text
              style={[
                styles.resetChipText,
                { fontSize: scaledFont(12, fontScale) },
              ]}
            >
              Ulang
            </Text>
          </Pressable>
        ) : null}

        {QUICK_CHIPS.map((chip) => (
          <Pressable
            key={chip.label}
            onPress={() => handleChipPress(chip.delta)}
            style={styles.chip}
            accessibilityRole="button"
          >
            <Text
              style={[
                styles.chipText,
                TABULAR_NUMS,
                { fontSize: scaledFont(13, fontScale) },
              ]}
            >
              {chip.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: SPACING.sm,
    width: '100%',
  },
  heroDisplay: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingVertical: SPACING.sm,
    width: '100%',
  },
  heroPrefix: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkSecondary,
  },
  heroValue: {
    fontFamily: FONTS.bodyBold,
    color: COLORS.pineDeep,
    letterSpacing: -0.9,
  },
  heroValueZero: {
    color: COLORS.inkSecondary,
    opacity: 0.55,
  },
  impactPill: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  impactText: {
    fontFamily: FONTS.headingSemiBold,
  },
  impactSpacer: {
    height: 26,
  },
  chipsScrollView: {
    width: '100%',
    alignSelf: 'stretch',
  },
  chipsScrollViewBleed: {
    width: 'auto',
    marginHorizontal: -SPACING.lg,
  },
  chipsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xs,
  },
  chipsScrollBleed: {
    paddingHorizontal: SPACING.lg,
  },
  resetChip: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  resetChipText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
  },
  chip: {
    minHeight: MIN_TOUCH_TARGET,
    minWidth: 62,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    backgroundColor: COLORS.surfaceWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontFamily: FONTS.bodySemiBold,
    color: COLORS.pineDeep,
  },
});
