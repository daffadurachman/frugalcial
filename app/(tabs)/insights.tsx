import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SpendingPeakChart, type ChartBarDatum } from '../../src/components/SpendingPeakChart';
import { TransactionRow } from '../../src/components/TransactionRow';
import { parseLocalDate, parseLocalHour } from '../../src/domain/dates';
import { formatIdr, parseSignedIdrDelta } from '../../src/domain/idr';
import type { LedgerTransaction } from '../../src/domain/types';
import { useLedger } from '../../src/ui/LedgerProvider';
import {
  computeEffectiveFontScale,
  MIN_TOUCH_TARGET,
  scaledFont,
} from '../../src/ui/accessibility';
import { COLORS, RADIUS, SPACING, TABULAR_NUMS } from '../../src/ui/theme';

type ChartMode = '7d' | '30d' | 'hours';

export default function InsightsScreen() {
  const { fontScale: osScale } = useWindowDimensions();
  const {
    isReady,
    ledger,
    settings,
    insights,
    savingsBalance,
    loadInsights,
    adjustSavings,
  } = useLedger();

  const [mode, setMode] = useState<ChartMode>('7d');
  const [drillItems, setDrillItems] = useState<readonly LedgerTransaction[] | null>(
    null
  );
  const [drillLabel, setDrillLabel] = useState('');

  if (!isReady || !settings || !insights) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Memuat analitik...</Text>
      </View>
    );
  }

  const effectiveScale = computeEffectiveFontScale(osScale, settings.font_scale);

  async function switchMode(next: ChartMode) {
    setMode(next);
    await loadInsights(next === '30d' ? 30 : 7);
  }

  const bars: ChartBarDatum[] =
    mode === 'hours'
      ? insights.hourlyBuckets.map((b) => ({
          key: String(b.hour),
          label: `${String(b.hour).padStart(2, '0')}:00`,
          value: b.total,
          isPeak: insights.peakHour?.hour === b.hour,
        }))
      : insights.dailyBuckets.map((b) => ({
          key: b.date,
          label: b.date.slice(5),
          value: b.total,
          isPeak: insights.peakDay?.date === b.date,
        }));

  async function handleSelectBar(key: string) {
    if (!ledger) return;
    if (mode === 'hours') {
      const hour = parseLocalHour(Number(key));
      const res = await ledger.getTransactionsByBucket(
        { kind: 'hour', hour, windowDays: 7 },
        1,
        25
      );
      setDrillLabel(`Jam ${String(hour).padStart(2, '0')}:00`);
      setDrillItems(res.items);
    } else {
      const date = parseLocalDate(key);
      const res = await ledger.getTransactionsByBucket({ kind: 'date', date }, 1, 25);
      setDrillLabel(`Tanggal ${date}`);
      setDrillItems(res.items);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.column}>
        <View style={styles.savingsCard}>
          <Text
            style={[
              styles.savingsLabel,
              { fontSize: scaledFont(13, effectiveScale) },
            ]}
          >
            Safe Savings
          </Text>
          <Text
            style={[
              styles.savingsAmount,
              TABULAR_NUMS,
              { fontSize: scaledFont(24, effectiveScale) },
            ]}
          >
            {formatIdr(savingsBalance)}
          </Text>
          <View style={styles.savingsActions}>
            <Pressable
              onPress={() =>
                void adjustSavings('withdrawal', parseSignedIdrDelta(-10_000))
              }
              style={styles.adjustBtn}
            >
              <Text style={styles.adjustBtnText}>Tarik -Rp10rb</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                void adjustSavings('adjustment', parseSignedIdrDelta(10_000))
              }
              style={styles.adjustBtn}
            >
              <Text style={styles.adjustBtnText}>Tambah +Rp10rb</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.tabsRow}>
          {(['7d', '30d', 'hours'] as const).map((tab) => (
            <Pressable
              key={tab}
              onPress={() => void switchMode(tab)}
              style={[styles.modeChip, mode === tab && styles.modeChipActive]}
            >
              <Text
                style={[
                  styles.modeChipText,
                  mode === tab && styles.modeChipTextActive,
                ]}
              >
                {tab === '7d' ? '7 hari' : tab === '30d' ? '30 hari' : 'Jam puncak'}
              </Text>
            </Pressable>
          ))}
        </View>

        <SpendingPeakChart
          title={
            mode === 'hours'
              ? 'Puncak pengeluaran per jam'
              : `Pengeluaran ${mode === '30d' ? '30' : '7'} hari terakhir`
          }
          bars={bars}
          onSelectBar={(key) => void handleSelectBar(key)}
          fontScale={effectiveScale}
        />
      </View>

      <Modal visible={drillItems !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{drillLabel}</Text>
              <Pressable
                onPress={() => setDrillItems(null)}
                style={styles.closeBtn}
              >
                <Text style={styles.closeBtnText}>Tutup</Text>
              </Pressable>
            </View>
            <ScrollView>
              {drillItems?.map((tx) => (
                <TransactionRow
                  key={tx.id}
                  transaction={tx}
                  effectiveFontScale={effectiveScale}
                  compactMode={settings.compact_mode}
                />
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.bgCanvas,
  },
  container: {
    padding: SPACING.lg,
    backgroundColor: COLORS.bgCanvas,
    alignItems: 'center',
  },
  column: {
    width: '100%',
    maxWidth: 760,
    gap: SPACING.lg,
  },
  savingsCard: {
    backgroundColor: COLORS.bgSurface,
    borderColor: COLORS.borderHairline,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    gap: SPACING.sm,
  },
  savingsLabel: {
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  savingsAmount: {
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  savingsActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    flexWrap: 'wrap',
    marginTop: SPACING.xs,
  },
  adjustBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    backgroundColor: COLORS.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adjustBtnText: {
    color: COLORS.textPrimary,
    fontWeight: '500',
    fontSize: 13,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  modeChip: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    backgroundColor: COLORS.bgSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeChipActive: {
    backgroundColor: COLORS.textPrimary,
    borderColor: COLORS.textPrimary,
  },
  modeChipText: {
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  modeChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  muted: {
    color: COLORS.textMuted,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: COLORS.bgSurface,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    padding: SPACING.lg,
    maxHeight: '70%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  modalTitle: {
    fontWeight: '600',
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  closeBtn: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  closeBtnText: {
    color: COLORS.accent,
    fontWeight: '600',
  },
});
