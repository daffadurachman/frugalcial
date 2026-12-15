import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatIdr } from '../domain/idr';
import type { TransactionCategory } from '../domain/types';
import type { CategorySpendBucket } from '../ledger/budgetLedger';
import { MIN_TOUCH_TARGET, scaledFont } from '../ui/accessibility';
import { CategoryIcon, getCategoryMeta } from '../ui/categories';
import { COLORS, FONTS, RADIUS, SPACING, TABULAR_NUMS } from '../ui/theme';

export interface CategoryLeakCardProps {
  readonly buckets: readonly CategorySpendBucket[];
  readonly windowDays: 7 | 30;
  readonly privacyMasked: boolean;
  readonly fontScale: number;
  readonly onSelectCategory: (category: TransactionCategory) => void;
}

export function CategoryLeakCard({
  buckets,
  windowDays,
  privacyMasked,
  fontScale,
  onSelectCategory,
}: CategoryLeakCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={[styles.title, { fontSize: scaledFont(16, fontScale) }]}>
          {`Kategori Bocor Halus (${windowDays} Hari)`}
        </Text>
      </View>

      {buckets.length === 0 ? (
        <Text
          style={[styles.emptyText, { fontSize: scaledFont(13, fontScale) }]}
        >
          Komposisi kategori muncul setelah pengeluaran pertama tercatat.
        </Text>
      ) : (
        <View style={styles.list}>
          {buckets.map((bucket, idx) => {
            const meta = getCategoryMeta(bucket.category);
            const isTop = idx === 0;
            const fillWidth = Math.max(8, Math.min(100, bucket.percent));

            return (
              <Pressable
                key={bucket.category}
                testID={`category-leak-row-${bucket.category}`}
                onPress={() => onSelectCategory(bucket.category)}
                style={styles.row}
                accessibilityRole="button"
                accessibilityLabel={`Lihat rincian kategori ${meta.label}`}
              >
                <View style={[styles.iconCircle, isTop && styles.iconCircleTop]}>
                  <CategoryIcon
                    category={bucket.category}
                    size={16}
                    color={COLORS.pineDeep}
                  />
                </View>

                <View style={styles.middleCol}>
                  <View style={styles.topMetaRow}>
                    <View style={styles.labelGroup}>
                      <Text
                        style={[
                          styles.catLabel,
                          isTop && styles.catLabelTop,
                          { fontSize: scaledFont(13, fontScale) },
                        ]}
                      >
                        {meta.label}
                      </Text>
                      <View style={[styles.pctPill, isTop && styles.pctPillTop]}>
                        <Text
                          style={[
                            styles.pctText,
                            TABULAR_NUMS,
                            isTop && styles.pctTextTop,
                            { fontSize: scaledFont(11, fontScale) },
                          ]}
                        >
                          {`${bucket.percent}%`}
                        </Text>
                      </View>
                    </View>

                    <Text
                      style={[
                        styles.amountText,
                        TABULAR_NUMS,
                        isTop && styles.amountTextTop,
                        { fontSize: scaledFont(13, fontScale) },
                      ]}
                    >
                      {privacyMasked ? 'Rp ••••••' : formatIdr(bucket.total)}
                    </Text>
                  </View>

                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${fillWidth}%`,
                          backgroundColor: isTop
                            ? COLORS.pineDeep
                            : idx === 1
                            ? COLORS.secondary
                            : COLORS.accent,
                        },
                      ]}
                    />
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surfaceWhite,
    borderColor: COLORS.borderSage,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  title: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
  },
  emptyText: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
  },
  list: {
    gap: SPACING.sm,
  },
  row: {
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleTop: {
    backgroundColor: COLORS.matchaSoft,
  },
  middleCol: {
    flex: 1,
    gap: 6,
  },
  topMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  labelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    flexShrink: 1,
  },
  catLabel: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkPrimary,
  },
  catLabelTop: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
  },
  pctPill: {
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  pctPillTop: {
    backgroundColor: COLORS.matchaSoft,
  },
  pctText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkSecondary,
  },
  pctTextTop: {
    color: COLORS.stateNormalText,
  },
  amountText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkSecondary,
  },
  amountTextTop: {
    fontFamily: FONTS.bodyBold,
    color: COLORS.pineDeep,
  },
  barTrack: {
    height: 10,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.surfaceMuted,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: RADIUS.xs,
  },
});
