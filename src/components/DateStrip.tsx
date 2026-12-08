import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { DayStripItem } from '../domain/types';
import { MIN_TOUCH_TARGET, scaledFont } from '../ui/accessibility';
import { COLORS, FONTS, RADIUS, SPACING, TABULAR_NUMS } from '../ui/theme';

const WEEKDAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;

export interface DateStripProps {
  readonly items: readonly DayStripItem[];
  readonly controlledDaysLast7: number;
  readonly trackedDaysLast7: number;
  readonly fontScale: number;
  readonly onSelectDate?: (item: DayStripItem) => void;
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
  onSelectDate,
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
          const canSelectPastDay =
            Boolean(onSelectDate) && !item.isToday && !item.isFuture;

          const inner = (
            <>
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
            </>
          );

          if (canSelectPastDay) {
            return (
              <Pressable
                key={item.date}
                testID={`date-pill-${item.date}`}
                onPress={() => onSelectDate?.(item)}
                style={[styles.pill]}
                accessibilityRole="button"
                accessibilityLabel={`Lihat ringkasan tanggal ${item.date}`}
              >
                {inner}
              </Pressable>
            );
          }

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
              {inner}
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
    minWidth: MIN_TOUCH_TARGET,
    minHeight: Math.max(62, MIN_TOUCH_TARGET),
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
    color: COLORS.inkSecondary,
  },
  weekdayToday: {
    color: COLORS.pineDeep,
  },
  dayNumText: {
    fontFamily: FONTS.bodySemiBold,
    color: COLORS.inkPrimary,
  },
  dayNumToday: {
    fontFamily: FONTS.bodyBold,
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
    color: COLORS.inkSecondary,
  },
});
