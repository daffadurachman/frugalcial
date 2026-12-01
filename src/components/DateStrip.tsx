import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { DayStripItem } from '../domain/types';
import { scaledFont } from '../ui/accessibility';
import { COLORS, FONTS, RADIUS, SPACING, TABULAR_NUMS } from '../ui/theme';

const WEEKDAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;

export interface DateStripProps {
  readonly items: readonly DayStripItem[];
  readonly controlledDaysLast7: number;
  readonly trackedDaysLast7: number;
  readonly fontScale: number;
}

function getLocalDayParts(localDate: string): { weekday: string; dayNum: string } {
  const parts = localDate.split('-').map(Number);
  const year = parts[0] ?? 2026;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  const dt = new Date(year, month - 1, day);
  return {
    weekday: WEEKDAYS_ID[dt.getDay()] ?? '',
    dayNum: String(day),
  };
}

export function DateStrip({
  items,
  controlledDaysLast7,
  trackedDaysLast7,
  fontScale,
}: DateStripProps) {
  return (
    <View style={styles.container}>
      <View style={styles.stripRow}>
        {items.map((item) => {
          const { weekday, dayNum } = getLocalDayParts(item.date);
          const dotColor =
            item.status === 'controlled'
              ? COLORS.stateNormalText
              : item.status === 'overbudget'
              ? COLORS.stateDepletedBar
              : 'transparent';

          return (
            <View
              key={item.date}
              testID={`date-pill-${item.date}`}
              style={[
                styles.pill,
                item.isToday && styles.pillToday,
                item.isFuture && styles.pillFuture,
              ]}
            >
              <Text
                style={[
                  styles.weekdayText,
                  item.isToday && styles.weekdayToday,
                  { fontSize: scaledFont(11, fontScale) },
                ]}
              >
                {weekday}
              </Text>
              <Text
                style={[
                  styles.dayNumText,
                  TABULAR_NUMS,
                  item.isToday && styles.dayNumToday,
                  { fontSize: scaledFont(14, fontScale) },
                ]}
              >
                {dayNum}
              </Text>
              <View style={[styles.dot, { backgroundColor: dotColor }]} />
            </View>
          );
        })}
      </View>

      {trackedDaysLast7 > 0 ? (
        <View style={styles.ratioRow}>
          <View style={styles.ratioDot} />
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
  );
}

const styles = StyleSheet.create({
  container: {
    gap: SPACING.sm,
  },
  stripRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  pill: {
    flex: 1,
    minHeight: 62,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceWhite,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.sm,
    gap: 2,
  },
  pillToday: {
    backgroundColor: COLORS.matchaPill,
    borderColor: COLORS.matchaEdge,
  },
  pillFuture: {
    opacity: 0.58,
  },
  weekdayText: {
    fontFamily: FONTS.headingSemiBold,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  weekdayToday: {
    color: COLORS.pineDeep,
  },
  dayNumText: {
    fontFamily: FONTS.bodySemiBold,
    fontWeight: '600',
    color: COLORS.inkPrimary,
  },
  dayNumToday: {
    fontFamily: FONTS.bodyBold,
    fontWeight: '700',
    color: COLORS.pineDeep,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: RADIUS.pill,
    marginTop: 2,
  },
  ratioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xs,
  },
  ratioDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.matchaBright,
    borderWidth: 1,
    borderColor: COLORS.stateNormalText,
  },
  ratioText: {
    fontFamily: FONTS.bodyMedium,
    fontWeight: '500',
    color: COLORS.inkSecondary,
  },
});
