import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatIdr } from '../domain/idr';
import type { QuotaSnapshot } from '../domain/types';
import { scaledFont } from '../ui/accessibility';
import { COLORS, QUOTA_BAND_TOKENS, RADIUS, SPACING, TABULAR_NUMS } from '../ui/theme';

export interface TokenProgressBarProps {
  readonly snapshot: QuotaSnapshot;
  readonly fontScale: number;
}

export function TokenProgressBar({ snapshot, fontScale }: TokenProgressBarProps) {
  const tokens = QUOTA_BAND_TOKENS[snapshot.band];
  const fillWidthPct = Math.max(0, Math.min(100, snapshot.displayPercent));
  const overspentRatioPct =
    snapshot.overspentAmount > 0 && snapshot.effectiveAllocation > 0
      ? Math.min(100, Math.round((snapshot.overspentAmount / snapshot.effectiveAllocation) * 100))
      : 0;

  return (
    <View style={styles.card} accessibilityRole="summary">
      <View style={styles.headerRow}>
        <Text
          style={[
            styles.percentText,
            TABULAR_NUMS,
            { fontSize: scaledFont(28, fontScale) },
          ]}
        >
          {`${snapshot.displayPercent}%`}
        </Text>
        <View style={[styles.badge, { backgroundColor: tokens.badgeBg }]}>
          <Text
            style={[
              styles.badgeText,
              { color: tokens.badgeText, fontSize: scaledFont(12, fontScale) },
            ]}
          >
            {tokens.label}
          </Text>
        </View>
      </View>

      <Text
        style={[
          styles.remainingAmount,
          TABULAR_NUMS,
          { fontSize: scaledFont(20, fontScale) },
        ]}
      >
        {formatIdr(snapshot.remaining)}
      </Text>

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
              { width: `${overspentRatioPct}%`, backgroundColor: tokens.barColor },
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
          {`${snapshot.usedPercent}% terpakai — Over by ${formatIdr(snapshot.overspentAmount)}`}
        </Text>
      ) : (
        <Text
          style={[
            styles.metaText,
            TABULAR_NUMS,
            { fontSize: scaledFont(13, fontScale) },
          ]}
        >
          {snapshot.carryoverAmount > 0
            ? `Kuota ${formatIdr(snapshot.baseAllocation)} + ${formatIdr(snapshot.carryoverAmount)} sisa kemarin`
            : `Terpakai ${formatIdr(snapshot.spent)} dari ${formatIdr(snapshot.effectiveAllocation)}`}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.bgSurface,
    borderColor: COLORS.borderHairline,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    gap: SPACING.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  percentText: {
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  badge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.sm,
  },
  badgeText: {
    fontWeight: '600',
  },
  remainingAmount: {
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  track: {
    height: 12,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.barTrack,
    overflow: 'hidden',
    marginTop: SPACING.xs,
  },
  fill: {
    height: '100%',
    borderRadius: RADIUS.sm,
  },
  metaText: {
    color: COLORS.textSecondary,
  },
  overspentText: {
    color: '#7F1D1D',
    fontWeight: '600',
  },
});
