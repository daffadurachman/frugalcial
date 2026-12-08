import React from 'react';
import {
  Pressable,
  StyleSheet,
  Switch,
  type SwitchProps,
  Text,
  View,
} from 'react-native';
import { BellRing } from 'lucide-react-native';
import { formatIdr } from '../domain/idr';
import { MIN_PRE_PEAK_REMINDER_DAYS } from '../native/androidBridge';
import { MIN_TOUCH_TARGET, scaledFont } from '../ui/accessibility';
import { COLORS, FONTS, RADIUS, SPACING, TABULAR_NUMS } from '../ui/theme';

const WEB_ACTIVE_THUMB_PROP = {
  activeThumbColor: COLORS.pineDeep,
} as Partial<SwitchProps>;

export interface ChartBarDatum {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly isPeak: boolean;
}

export interface SpendingPeakChartProps {
  readonly title: string;
  readonly bars: readonly ChartBarDatum[];
  readonly onSelectBar: (key: string) => void;
  readonly fontScale: number;
  readonly peakReminderEnabled?: boolean;
  readonly onTogglePeakReminder?: (next: boolean) => void;
  readonly distinctExpenseDays?: number;
  readonly minReminderDays?: number;
  readonly privacyMasked?: boolean;
}

export function SpendingPeakChart({
  title,
  bars,
  onSelectBar,
  fontScale,
  peakReminderEnabled = false,
  onTogglePeakReminder,
  distinctExpenseDays = MIN_PRE_PEAK_REMINDER_DAYS,
  minReminderDays = MIN_PRE_PEAK_REMINDER_DAYS,
  privacyMasked = false,
}: SpendingPeakChartProps) {
  const maxVal = bars.reduce((acc, b) => Math.max(acc, b.value), 0);
  const peakBar = bars.find((b) => b.isPeak) ?? null;
  const needsMoreDays = distinctExpenseDays < minReminderDays;

  return (
    <View style={styles.card}>
      <Text style={[styles.title, { fontSize: scaledFont(16, fontScale) }]}>
        {title}
      </Text>

      {peakBar ? (
        <View style={styles.peakPill}>
          <Text
            style={[
              styles.peakSummary,
              TABULAR_NUMS,
              { fontSize: scaledFont(13, fontScale) },
            ]}
          >
            {`Puncak: ${peakBar.label} (${
              privacyMasked ? 'Rp ••••••' : formatIdr(peakBar.value)
            })`}
          </Text>
        </View>
      ) : (
        <Text
          style={[styles.emptyText, { fontSize: scaledFont(13, fontScale) }]}
        >
          Grafik muncul setelah transaksi pengeluaran pertama tercatat.
        </Text>
      )}

      <View style={styles.list}>
        {bars.map((bar) => {
          const widthPct =
            maxVal > 0 ? Math.max(8, Math.round((bar.value / maxVal) * 100)) : 0;
          return (
            <Pressable
              key={bar.key}
              onPress={() => onSelectBar(bar.key)}
              style={styles.barRow}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.barLabel,
                  bar.isPeak && styles.barLabelPeak,
                  { fontSize: scaledFont(13, fontScale) },
                ]}
              >
                {bar.label}
              </Text>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${widthPct}%`,
                      backgroundColor: bar.isPeak
                        ? COLORS.pineDeep
                        : COLORS.matchaPill,
                    },
                  ]}
                />
              </View>
              <Text
                style={[
                  styles.barValue,
                  TABULAR_NUMS,
                  bar.isPeak && styles.barValuePeak,
                  { fontSize: scaledFont(12, fontScale) },
                ]}
              >
                {privacyMasked ? 'Rp ••••••' : formatIdr(bar.value)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {peakBar && onTogglePeakReminder ? (
        <View style={styles.reminderStrip}>
          <View style={styles.reminderLeft}>
            <BellRing size={16} strokeWidth={2} color={COLORS.stateNormalText} />
            <View style={styles.reminderCopyCol}>
              <Text
                style={[
                  styles.reminderText,
                  { fontSize: scaledFont(13, fontScale) },
                ]}
              >
                Ingatkan 30 menit sebelum jam rawan boros
              </Text>
              {needsMoreDays ? (
                <Text
                  style={[
                    styles.reminderSubText,
                    TABULAR_NUMS,
                    { fontSize: scaledFont(11, fontScale) },
                  ]}
                >
                  {`Notifikasi aktif otomatis setelah ${minReminderDays} hari tercatat (${distinctExpenseDays}/${minReminderDays} hari)`}
                </Text>
              ) : null}
            </View>
          </View>
          <Switch
            testID="peak-reminder-switch"
            accessibilityLabel="Ingatkan 30 menit sebelum jam rawan boros"
            value={peakReminderEnabled}
            onValueChange={onTogglePeakReminder}
            trackColor={{
              false: COLORS.borderSage,
              true: COLORS.matchaBright,
            }}
            thumbColor={
              peakReminderEnabled ? COLORS.pineDeep : COLORS.surfaceWhite
            }
            {...WEB_ACTIVE_THUMB_PROP}
          />
        </View>
      ) : null}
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
  title: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
  },
  peakPill: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.matchaSoft,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  peakSummary: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.stateNormalText,
  },
  emptyText: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
  },
  list: {
    gap: SPACING.sm,
  },
  barRow: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  barLabel: {
    width: 56,
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkSecondary,
  },
  barLabelPeak: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
  },
  barTrack: {
    flex: 1,
    height: 12,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.surfaceMuted,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: RADIUS.xs,
  },
  barValue: {
    width: 92,
    textAlign: 'right',
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkSecondary,
  },
  barValuePeak: {
    fontFamily: FONTS.bodyBold,
    color: COLORS.pineDeep,
  },
  reminderStrip: {
    marginTop: SPACING.xs,
    backgroundColor: COLORS.matchaSoft,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  reminderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  reminderCopyCol: {
    flex: 1,
    gap: 2,
  },
  reminderText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.stateNormalText,
  },
  reminderSubText: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
  },
});
