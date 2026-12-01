import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatIdr } from '../domain/idr';
import type { LedgerTransaction } from '../domain/types';
import { MIN_TOUCH_TARGET, scaledFont } from '../ui/accessibility';
import { COLORS, RADIUS, SPACING, TABULAR_NUMS } from '../ui/theme';

export interface TransactionRowProps {
  readonly transaction: LedgerTransaction;
  readonly effectiveFontScale: number;
  readonly compactMode: boolean;
  readonly onPress?: (tx: LedgerTransaction) => void;
}

export function TransactionRow({
  transaction,
  effectiveFontScale,
  compactMode,
  onPress,
}: TransactionRowProps) {
  const shouldWrap = effectiveFontScale >= 1.2;
  const verticalPad = compactMode ? SPACING.xs : SPACING.sm;
  const hourLabel = `${String(transaction.localHour).padStart(2, '0')}:00`;
  const amountPrefix = transaction.type === 'income' ? '+' : '';

  return (
    <Pressable
      testID="transaction-row"
      onPress={onPress ? () => onPress(transaction) : undefined}
      style={[styles.row, { minHeight: MIN_TOUCH_TARGET, paddingVertical: verticalPad }]}
    >
      {shouldWrap ? (
        <View testID="transaction-row-wrapped" style={styles.wrappedContainer}>
          <View style={styles.topLine}>
            <Text
              style={[
                styles.titleText,
                { fontSize: scaledFont(14, effectiveFontScale) },
              ]}
            >
              {transaction.note || transaction.category}
            </Text>
            <Text
              style={[
                styles.amountText,
                TABULAR_NUMS,
                transaction.type === 'income' && styles.incomeText,
                { fontSize: scaledFont(14, effectiveFontScale) },
              ]}
            >
              {`${amountPrefix}${formatIdr(transaction.amount)}`}
            </Text>
          </View>
          <Text
            style={[
              styles.metaText,
              { fontSize: scaledFont(12, effectiveFontScale) },
            ]}
          >
            {`${transaction.sourceApp} · ${transaction.category} · ${hourLabel}`}
          </Text>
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
              {transaction.note || transaction.category}
            </Text>
            <Text
              numberOfLines={1}
              style={[
                styles.metaText,
                { fontSize: scaledFont(12, effectiveFontScale) },
              ]}
            >
              {`${transaction.sourceApp} · ${hourLabel}`}
            </Text>
          </View>
          <Text
            style={[
              styles.amountText,
              TABULAR_NUMS,
              transaction.type === 'income' && styles.incomeText,
              { fontSize: scaledFont(14, effectiveFontScale) },
            ]}
          >
            {`${amountPrefix}${formatIdr(transaction.amount)}`}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    backgroundColor: COLORS.bgSurface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderHairline,
    paddingHorizontal: SPACING.lg,
    justifyContent: 'center',
  },
  singleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  leftGroup: {
    flex: 1,
    gap: 2,
  },
  wrappedContainer: {
    gap: SPACING.xs,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  titleText: {
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  metaText: {
    color: COLORS.textMuted,
  },
  amountText: {
    fontWeight: '600',
    color: COLORS.textPrimary,
    borderRadius: RADIUS.sm,
  },
  incomeText: {
    color: '#14532D',
  },
});
