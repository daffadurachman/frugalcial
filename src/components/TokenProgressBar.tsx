import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ArrowDown, ArrowUp, Eye, EyeOff } from 'lucide-react-native';
import { formatIdr } from '../domain/idr';
import type { QuotaSnapshot } from '../domain/types';
import { MIN_TOUCH_TARGET, scaledFont } from '../ui/accessibility';
import {
  COLORS,
  FONTS,
  QUOTA_BAND_TOKENS,
  RADIUS,
  SPACING,
  TABULAR_NUMS,
} from '../ui/theme';

export interface TokenProgressBarProps {
  readonly snapshot: QuotaSnapshot;
  readonly fontScale: number;
  readonly savingsBalance?: number;
  readonly privacyMasked?: boolean;
  readonly onTogglePrivacy?: () => void;
  readonly onPressExpense?: () => void;
  readonly onPressIncome?: () => void;
}

function formatIdrDigitsOnly(amount: number): string {
  const truncated = Math.max(0, Math.trunc(Number.isFinite(amount) ? amount : 0));
  return String(truncated).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function TokenProgressBar({
  snapshot,
  fontScale,
  savingsBalance,
  privacyMasked = false,
  onTogglePrivacy,
  onPressExpense,
  onPressIncome,
}: TokenProgressBarProps) {
  const tokens = QUOTA_BAND_TOKENS[snapshot.band];
  const fillWidthPct = Math.max(0, Math.min(100, snapshot.displayPercent));
  const overspentRatioPct =
    snapshot.overspentAmount > 0 && snapshot.effectiveAllocation > 0
      ? Math.min(
          100,
          Math.max(
            8,
            Math.round((snapshot.overspentAmount / snapshot.effectiveAllocation) * 100)
          )
        )
      : 0;

  return (
    <View style={styles.wrapper} accessibilityRole="summary">
      <View style={styles.peekingToken}>
        <View style={styles.peekingLeft}>
          <View style={[styles.statusBadge, { backgroundColor: tokens.badgeBg }]}>
            <Text
              style={[
                styles.statusBadgeText,
                { color: tokens.badgeText, fontSize: scaledFont(12, fontScale) },
              ]}
            >
              {tokens.label}
            </Text>
          </View>
          <Text
            testID="quota-percent"
            style={[
              styles.peekingPercent,
              TABULAR_NUMS,
              { fontSize: scaledFont(14, fontScale) },
            ]}
          >
            {`${snapshot.displayPercent}%`}
          </Text>
        </View>

        {savingsBalance !== undefined ? (
          <Text
            numberOfLines={1}
            style={[
              styles.savingsMini,
              TABULAR_NUMS,
              { fontSize: scaledFont(12, fontScale) },
            ]}
          >
            {privacyMasked
              ? 'Safe Savings ••••'
              : `Safe Savings ${formatIdr(savingsBalance)}`}
          </Text>
        ) : null}
      </View>

      <View style={styles.pocketCard}>
        <View style={styles.notchWrap} pointerEvents="none">
          <Svg width={68} height={10} viewBox="0 0 68 10">
            <Path d="M0 0 H68 L58 10 H10 Z" fill={COLORS.matchaBright} />
          </Svg>
        </View>

        <View style={styles.insetFrame}>
          <View style={styles.labelRow}>
            <Text
              style={[
                styles.captionLabel,
                { fontSize: scaledFont(12, fontScale) },
              ]}
            >
              Sisa Aman Hari Ini
            </Text>
            {onTogglePrivacy ? (
              <Pressable
                testID="privacy-toggle-btn"
                onPress={onTogglePrivacy}
                hitSlop={4}
                style={styles.privacyBtn}
                accessibilityRole="button"
                accessibilityLabel={
                  privacyMasked ? 'Tampilkan nominal kuota' : 'Samarkan nominal kuota'
                }
              >
                <View style={styles.privacyCircle}>
                  {privacyMasked ? (
                    <EyeOff size={16} strokeWidth={2} color={COLORS.pineDeep} />
                  ) : (
                    <Eye size={16} strokeWidth={2} color={COLORS.pineDeep} />
                  )}
                </View>
              </Pressable>
            ) : null}
          </View>

          {privacyMasked ? (
            <Text
              style={[
                styles.heroAmount,
                TABULAR_NUMS,
                { fontSize: scaledFont(34, fontScale) },
              ]}
            >
              Rp ••••••
            </Text>
          ) : (
            <View style={styles.heroAmountRow}>
              <Text
                style={[
                  styles.heroPrefix,
                  { fontSize: scaledFont(20, fontScale) },
                ]}
              >
                Rp
              </Text>
              <Text
                style={[
                  styles.heroAmount,
                  TABULAR_NUMS,
                  { fontSize: scaledFont(36, fontScale) },
                ]}
              >
                {formatIdrDigitsOnly(snapshot.remaining)}
              </Text>
            </View>
          )}

          <View style={styles.track} testID="quota-bar-track">
            {snapshot.overspentAmount === 0 ? (
              <View
                style={[
                  styles.fill,
                  { width: `${fillWidthPct}%`, backgroundColor: tokens.barColor },
                ]}
              />
            ) : (
              <View
                style={[
                  styles.fill,
                  {
                    width: `${overspentRatioPct}%`,
                    backgroundColor: tokens.barColor,
                  },
                ]}
              />
            )}
          </View>

          {snapshot.overspentAmount > 0 ? (
            <Text
              style={[
                styles.overspentText,
                TABULAR_NUMS,
                { fontSize: scaledFont(13, fontScale) },
              ]}
            >
              {privacyMasked
                ? `${snapshot.usedPercent}% terpakai — Overbudget ••••`
                : `${snapshot.usedPercent}% terpakai — Overbudget ${formatIdr(snapshot.overspentAmount)}`}
            </Text>
          ) : (
            <Text
              style={[
                styles.metaText,
                TABULAR_NUMS,
                { fontSize: scaledFont(13, fontScale) },
              ]}
            >
              {privacyMasked
                ? 'Nominal tersembunyi'
                : snapshot.carryoverAmount > 0
                ? `Kuota ${formatIdr(snapshot.baseAllocation)} + ${formatIdr(snapshot.carryoverAmount)} sisa kemarin`
                : `Terpakai ${formatIdr(snapshot.spent)} dari ${formatIdr(snapshot.effectiveAllocation)}`}
            </Text>
          )}
        </View>

        {onPressIncome || onPressExpense ? (
          <View style={styles.actionsRow}>
            {onPressIncome ? (
              <Pressable
                onPress={onPressIncome}
                style={styles.incomeBtn}
                accessibilityRole="button"
              >
                <ArrowDown size={16} strokeWidth={2.1} color={COLORS.inkOnDark} />
                <Text
                  style={[
                    styles.incomeBtnText,
                    { fontSize: scaledFont(13, fontScale) },
                  ]}
                >
                  Pemasukan
                </Text>
              </Pressable>
            ) : null}

            {onPressExpense ? (
              <Pressable
                onPress={onPressExpense}
                style={styles.expenseBtn}
                accessibilityRole="button"
              >
                <ArrowUp size={16} strokeWidth={2.1} color={COLORS.pineDeep} />
                <Text
                  style={[
                    styles.expenseBtnText,
                    { fontSize: scaledFont(13, fontScale) },
                  ]}
                >
                  Pengeluaran
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  peekingToken: {
    backgroundColor: COLORS.matchaBright,
    borderColor: COLORS.matchaEdge,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    marginHorizontal: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: 22,
    marginBottom: -14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  peekingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  statusBadgeText: {
    fontFamily: FONTS.headingSemiBold,
  },
  peekingPercent: {
    fontFamily: FONTS.bodyBold,
    color: COLORS.pineDeep,
  },
  savingsMini: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.pineDeep,
    flexShrink: 1,
    textAlign: 'right',
  },
  pocketCard: {
    backgroundColor: COLORS.pineDeep,
    borderRadius: RADIUS.xl,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.lg,
    paddingTop: 0,
    gap: SPACING.md,
    overflow: 'hidden',
  },
  notchWrap: {
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  insetFrame: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.insetDashedOnDark,
    borderRadius: 18,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  captionLabel: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkOnDarkMuted,
  },
  privacyBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    margin: -6,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacyCircle: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.matchaBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAmountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: SPACING.xs,
  },
  heroPrefix: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkOnDarkMuted,
  },
  heroAmount: {
    fontFamily: FONTS.bodyBold,
    color: COLORS.inkOnDark,
    letterSpacing: -0.7,
  },
  track: {
    height: 10,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pineSurface,
    overflow: 'hidden',
    marginTop: SPACING.xs,
  },
  fill: {
    height: '100%',
    borderRadius: RADIUS.pill,
  },
  metaText: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkOnDarkMuted,
  },
  overspentText: {
    fontFamily: FONTS.bodySemiBold,
    color: COLORS.stateDepletedBg,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  incomeBtn: {
    flex: 1,
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pineSurface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.md,
  },
  incomeBtnText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkOnDark,
  },
  expenseBtn: {
    flex: 1,
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceWhite,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.md,
  },
  expenseBtnText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
  },
});
