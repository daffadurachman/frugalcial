import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatIdr } from '../domain/idr';
import type { LedgerTransaction } from '../domain/types';
import { scaledFont } from '../ui/accessibility';
import { CategoryIcon, getCategoryMeta } from '../ui/categories';
import { COLORS, FONTS, RADIUS, SPACING, TABULAR_NUMS } from '../ui/theme';

export interface TransactionRowProps {
  readonly transaction: LedgerTransaction;
  readonly effectiveFontScale: number;
  readonly compactMode: boolean;
  readonly privacyMasked?: boolean;
  readonly onPress?: (tx: LedgerTransaction) => void;
}

export function TransactionRow({
  transaction,
  effectiveFontScale,
  compactMode,
  privacyMasked = false,
  onPress,
}: TransactionRowProps) {
  const shouldWrap = effectiveFontScale >= 1.2;
  const verticalPad = compactMode ? SPACING.sm : SPACING.md;
  const minRowHeight = compactMode ? 48 : 56;
  const hourLabel = `${String(transaction.localHour).padStart(2, '0')}:00`;
  const amountPrefix = transaction.type === 'income' ? '+' : '-';
  const formattedAmount = privacyMasked
    ? `${amountPrefix}Rp ••••••`
    : `${amountPrefix}${formatIdr(transaction.amount)}`;
  const categoryMeta = getCategoryMeta(transaction.category);
  const title = transaction.note || categoryMeta.label;
  const isAuto = transaction.source === 'notification';
  const sourceBadgeLabel = isAuto ? 'Otomatis' : 'Manual';
  const sourceDetail = isAuto ? `${transaction.sourceApp} · ${hourLabel}` : hourLabel;

  return (
    <Pressable
      testID="transaction-row"
      onPress={onPress ? () => onPress(transaction) : undefined}
      style={[
        styles.row,
        { minHeight: minRowHeight, paddingVertical: verticalPad },
      ]}
    >
      <View style={styles.iconCircle}>
        <CategoryIcon
          category={transaction.category}
          size={18}
          color={COLORS.pineDeep}
        />
      </View>

      {shouldWrap ? (
        <View testID="transaction-row-wrapped" style={styles.wrappedContainer}>
          <View style={styles.topLine}>
            <Text
              style={[
                styles.titleText,
                { fontSize: scaledFont(14, effectiveFontScale) },
              ]}
            >
              {title}
            </Text>
            <Text
              style={[
                styles.amountText,
                TABULAR_NUMS,
                transaction.type === 'income' && styles.incomeText,
                { fontSize: scaledFont(15, effectiveFontScale) },
              ]}
            >
              {formattedAmount}
            </Text>
          </View>
          <View style={styles.metaLine}>
            <View
              style={[
                styles.sourcePill,
                isAuto ? styles.sourcePillAuto : styles.sourcePillManual,
              ]}
            >
              <Text
                style={[
                  styles.sourcePillText,
                  isAuto && styles.sourcePillAutoText,
                  { fontSize: scaledFont(11, effectiveFontScale) },
                ]}
              >
                {sourceBadgeLabel}
              </Text>
            </View>
            <Text
              style={[
                styles.metaText,
                { fontSize: scaledFont(12, effectiveFontScale) },
              ]}
            >
              {`${categoryMeta.label} · ${sourceDetail}`}
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.singleLine}>
          <View style={styles.leftGroup}>
            <Text
              numberOfLines={1}
              style={[
                styles.titleText,
                { fontSize: scaledFont(14, effectiveFontScale) },
              ]}
            >
              {title}
            </Text>
            <View style={styles.metaLine}>
              <View
                style={[
                  styles.sourcePill,
                  isAuto ? styles.sourcePillAuto : styles.sourcePillManual,
                ]}
              >
                <Text
                  style={[
                    styles.sourcePillText,
                    isAuto && styles.sourcePillAutoText,
                    { fontSize: scaledFont(11, effectiveFontScale) },
                  ]}
                >
                  {sourceBadgeLabel}
                </Text>
              </View>
              <Text
                numberOfLines={1}
                style={[
                  styles.metaText,
                  { fontSize: scaledFont(12, effectiveFontScale) },
                ]}
              >
                {sourceDetail}
              </Text>
            </View>
          </View>
          <Text
            style={[
              styles.amountText,
              TABULAR_NUMS,
              transaction.type === 'income' && styles.incomeText,
              { fontSize: scaledFont(15, effectiveFontScale) },
            ]}
          >
            {formattedAmount}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    backgroundColor: COLORS.surfaceWhite,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSage,
    paddingHorizontal: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  singleLine: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  leftGroup: {
    flex: 1,
    gap: 4,
  },
  wrappedContainer: {
    flex: 1,
    gap: SPACING.xs,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  titleText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkPrimary,
    flexShrink: 1,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  sourcePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  sourcePillAuto: {
    backgroundColor: COLORS.matchaSoft,
  },
  sourcePillManual: {
    backgroundColor: COLORS.surfaceMuted,
  },
  sourcePillText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkSecondary,
  },
  sourcePillAutoText: {
    color: COLORS.stateNormalText,
  },
  metaText: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
    flexShrink: 1,
  },
  amountText: {
    fontFamily: FONTS.bodySemiBold,
    color: COLORS.inkPrimary,
  },
  incomeText: {
    color: COLORS.stateNormalText,
  },
});
