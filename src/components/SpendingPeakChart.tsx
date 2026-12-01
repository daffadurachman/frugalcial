import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatIdr } from '../domain/idr';
import { MIN_TOUCH_TARGET, scaledFont } from '../ui/accessibility';
import { COLORS, RADIUS, SPACING, TABULAR_NUMS } from '../ui/theme';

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
}

export function SpendingPeakChart({
  title,
  bars,
  onSelectBar,
  fontScale,
}: SpendingPeakChartProps) {
  const maxVal = bars.reduce((acc, b) => Math.max(acc, b.value), 0);
  const peakBar = bars.find((b) => b.isPeak) ?? null;

  return (
    <View style={styles.card}>
      <Text
        style={[
          styles.title,
          { fontSize: scaledFont(16, fontScale) },
        ]}
      >
        {title}
      </Text>

      {peakBar ? (
        <Text
          style={[
            styles.peakSummary,
            TABULAR_NUMS,
            { fontSize: scaledFont(13, fontScale) },
          ]}
        >
          {`Puncak: ${peakBar.label} (${formatIdr(peakBar.value)})`}
        </Text>
      ) : (
        <Text
          style={[
            styles.emptyText,
            { fontSize: scaledFont(13, fontScale) },
          ]}
        >
          Grafik muncul setelah transaksi pengeluaran pertama tercatat.
        </Text>
      )}

      <View style={styles.list}>
        {bars.map((bar) => {
          const widthPct = maxVal > 0 ? Math.max(6, Math.round((bar.value / maxVal) * 100)) : 0;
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
                      backgroundColor: bar.isPeak ? COLORS.accent : '#9CA3AF',
                    },
                  ]}
                />
              </View>
              <Text
                style={[
                  styles.barValue,
                  TABULAR_NUMS,
                  { fontSize: scaledFont(12, fontScale) },
                ]}
              >
                {formatIdr(bar.value)}
              </Text>
            </Pressable>
          );
        })}
      </View>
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
    gap: SPACING.md,
  },
  title: {
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  peakSummary: {
    color: COLORS.accent,
    fontWeight: '600',
  },
  emptyText: {
    color: COLORS.textMuted,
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
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  barLabelPeak: {
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  barTrack: {
    flex: 1,
    height: 12,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.barTrack,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: RADIUS.sm,
  },
  barValue: {
    width: 96,
    textAlign: 'right',
    color: COLORS.textPrimary,
  },
});
