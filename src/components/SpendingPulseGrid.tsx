import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PulseDayDatum } from '../domain/types';
import { scaledFont } from '../ui/accessibility';
import {
  COLORS,
  FONTS,
  PULSE_RAMP,
  RADIUS,
  SPACING,
  TABULAR_NUMS,
} from '../ui/theme';

export interface SpendingPulseGridProps {
  readonly days: readonly PulseDayDatum[];
  readonly controlledDaysLast7: number;
  readonly trackedDaysLast7: number;
  readonly fontScale: number;
}

export function SpendingPulseGrid({
  days,
  controlledDaysLast7,
  trackedDaysLast7,
  fontScale,
}: SpendingPulseGridProps) {
  const rows: readonly (readonly PulseDayDatum[])[] = [
    days.slice(0, 7),
    days.slice(7, 14),
  ];

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={[styles.title, { fontSize: scaledFont(16, fontScale) }]}>
          Ritme Belanja 14 Hari
        </Text>
        {trackedDaysLast7 > 0 ? (
          <View style={styles.ratioPill}>
            <Text
              style={[
                styles.ratioText,
                TABULAR_NUMS,
                { fontSize: scaledFont(12, fontScale) },
              ]}
            >
              {`${controlledDaysLast7} dari ${trackedDaysLast7} hari terakhir sesuai kuota`}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.weeksWrap}>
        {rows.map((week, rowIdx) => (
          <View
            key={rowIdx}
            testID={`pulse-row-${rowIdx}`}
            style={styles.gridRow}
          >
            {week.map((day) => {
              const dayNum = day.date.slice(8);
              return (
                <View key={day.date} style={styles.cellWrap}>
                  <View
                    testID={`pulse-cell-${day.date}`}
                    style={[
                      styles.cellBar,
                      { backgroundColor: PULSE_RAMP[day.level] },
                    ]}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.cellLabel,
                      TABULAR_NUMS,
                      { fontSize: scaledFont(11, fontScale) },
                    ]}
                  >
                    {dayNum}
                  </Text>
                </View>
              );
            })}
          </View>
        ))}
      </View>

      <View style={styles.legendRow}>
        <Text style={styles.legendText}>Hemat</Text>
        <View style={styles.legendSwatches}>
          {PULSE_RAMP.map((color, idx) => (
            <View
              key={idx}
              style={[styles.swatch, { backgroundColor: color }]}
            />
          ))}
        </View>
        <Text style={styles.legendText}>Padat</Text>
      </View>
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
    gap: SPACING.sm,
  },
  title: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
  },
  ratioPill: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.matchaSoft,
    paddingHorizontal: SPACING.md,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  ratioText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.stateNormalText,
  },
  weeksWrap: {
    gap: SPACING.sm,
  },
  gridRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 6,
  },
  cellWrap: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  cellBar: {
    width: '100%',
    height: 30,
    borderRadius: 8,
  },
  cellLabel: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkSecondary,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: SPACING.sm,
  },
  legendSwatches: {
    flexDirection: 'row',
    gap: 4,
  },
  swatch: {
    width: 12,
    height: 12,
    borderRadius: 4,
  },
  legendText: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 11,
    color: COLORS.inkSecondary,
  },
});
