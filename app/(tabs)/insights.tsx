import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SpendingPeakChart, type ChartBarDatum } from '../../src/components/SpendingPeakChart';
import { TransactionRow } from '../../src/components/TransactionRow';
import { parseLocalDate, parseLocalHour } from '../../src/domain/dates';
import {
  formatIdr,
  parseIdrAmount,
  parseSignedIdrDelta,
} from '../../src/domain/idr';
import type { LedgerTransaction } from '../../src/domain/types';
import type { BucketFilter } from '../../src/ledger/budgetLedger';
import { useLedger } from '../../src/ui/LedgerProvider';
import {
  computeEffectiveFontScale,
  MIN_TOUCH_TARGET,
  scaledFont,
} from '../../src/ui/accessibility';
import { COLORS, RADIUS, SPACING, TABULAR_NUMS } from '../../src/ui/theme';

type ChartMode = '7d' | '30d' | 'hours';

interface DrillDownState {
  readonly filter: BucketFilter;
  readonly label: string;
  readonly page: number;
  readonly totalCount: number;
  readonly items: readonly LedgerTransaction[];
}

export default function InsightsScreen() {
  const router = useRouter();
  const { fontScale: osScale } = useWindowDimensions();
  const {
    isReady,
    settings,
    insights,
    insightsWindowDays,
    savingsBalance,
    loadInsights,
    adjustSavings,
    getTransactionsByBucket,
  } = useLedger();

  const [mode, setMode] = useState<ChartMode>('7d');
  const [savingsInput, setSavingsInput] = useState('');
  const [savingsError, setSavingsError] = useState<string | null>(null);
  const [drillState, setDrillState] = useState<DrillDownState | null>(null);

  if (!isReady || !settings || !insights) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Memuat analitik...</Text>
      </View>
    );
  }

  const effectiveScale = computeEffectiveFontScale(osScale, settings.font_scale);

  async function tryAdjustSavings(
    entryType: 'adjustment' | 'withdrawal',
    amountNum: number,
    clearInput: boolean
  ) {
    try {
      const validPositive = parseIdrAmount(amountNum);
      if (entryType === 'withdrawal' && validPositive > savingsBalance) {
        setSavingsError('Saldo Safe Savings tidak cukup.');
        return;
      }
      setSavingsError(null);
      const signed = parseSignedIdrDelta(
        entryType === 'withdrawal' ? -validPositive : validPositive
      );
      await adjustSavings(entryType, signed);
      if (clearInput) {
        setSavingsInput('');
      }
    } catch {
      setSavingsError('Masukkan nominal IDR lebih dari Rp0.');
    }
  }

  async function switchMode(next: ChartMode) {
    setMode(next);
    if (next === '7d' || next === '30d') {
      await loadInsights(next === '30d' ? 30 : 7);
    }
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

  async function loadDrillPage(
    filter: BucketFilter,
    label: string,
    page: number
  ) {
    const res = await getTransactionsByBucket(filter, page, 25);
    setDrillState({
      filter,
      label,
      page: res.page,
      totalCount: res.totalCount,
      items: res.items,
    });
  }

  async function handleSelectBar(key: string) {
    if (mode === 'hours') {
      const hour = parseLocalHour(Number(key));
      await loadDrillPage(
        { kind: 'hour', hour, windowDays: insightsWindowDays },
        `Jam ${String(hour).padStart(2, '0')}:00`,
        1
      );
    } else {
      const date = parseLocalDate(key);
      await loadDrillPage({ kind: 'date', date }, `Tanggal ${date}`, 1);
    }
  }

  const customAmount = Number(savingsInput.replace(/\D/g, '')) || 0;
  const totalPages = drillState
    ? Math.max(1, Math.ceil(drillState.totalCount / 25))
    : 1;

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
              onPress={() => void tryAdjustSavings('withdrawal', 10_000, false)}
              style={styles.adjustBtn}
            >
              <Text style={styles.adjustBtnText}>Tarik -Rp10rb</Text>
            </Pressable>
            <Pressable
              onPress={() => void tryAdjustSavings('adjustment', 10_000, false)}
              style={styles.adjustBtn}
            >
              <Text style={styles.adjustBtnText}>Tambah +Rp10rb</Text>
            </Pressable>
          </View>
          <View style={styles.customRow}>
            <TextInput
              value={savingsInput}
              onChangeText={(text) => {
                setSavingsInput(text.replace(/\D/g, ''));
                setSavingsError(null);
              }}
              keyboardType="number-pad"
              placeholder="Nominal IDR"
              placeholderTextColor={COLORS.textMuted}
              style={[styles.customInput, TABULAR_NUMS]}
            />
            <Pressable
              onPress={() =>
                void tryAdjustSavings('withdrawal', customAmount, true)
              }
              style={styles.adjustBtn}
            >
              <Text style={styles.adjustBtnText}>Tarik</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                void tryAdjustSavings('adjustment', customAmount, true)
              }
              style={styles.adjustBtn}
            >
              <Text style={styles.adjustBtnText}>Tambah</Text>
            </Pressable>
          </View>
          {savingsError ? (
            <Text style={styles.errorText}>{savingsError}</Text>
          ) : null}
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
              ? `Puncak pengeluaran per jam (${insightsWindowDays}h)`
              : `Pengeluaran ${mode === '30d' ? '30' : '7'} hari terakhir`
          }
          bars={bars}
          onSelectBar={(key) => void handleSelectBar(key)}
          fontScale={effectiveScale}
        />
      </View>

      <Modal visible={drillState !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {drillState ? `${drillState.label} (${drillState.totalCount})` : ''}
              </Text>
              <Pressable
                onPress={() => setDrillState(null)}
                style={styles.closeBtn}
              >
                <Text style={styles.closeBtnText}>Tutup</Text>
              </Pressable>
            </View>
            <ScrollView>
              {drillState?.items.map((tx) => (
                <TransactionRow
                  key={tx.id}
                  transaction={tx}
                  effectiveFontScale={effectiveScale}
                  compactMode={settings.compact_mode}
                  onPress={(item) => {
                    setDrillState(null);
                    router.push({
                      pathname: '/add-transaction',
                      params: { id: item.id },
                    });
                  }}
                />
              ))}
            </ScrollView>
            {drillState && totalPages > 1 ? (
              <View style={styles.paginationRow}>
                <Pressable
                  disabled={drillState.page <= 1}
                  onPress={() =>
                    void loadDrillPage(
                      drillState.filter,
                      drillState.label,
                      drillState.page - 1
                    )
                  }
                  style={styles.adjustBtn}
                >
                  <Text style={styles.adjustBtnText}>Sebelumnya</Text>
                </Pressable>
                <Text style={styles.muted}>
                  {`${drillState.page} / ${totalPages}`}
                </Text>
                <Pressable
                  disabled={drillState.page >= totalPages}
                  onPress={() =>
                    void loadDrillPage(
                      drillState.filter,
                      drillState.label,
                      drillState.page + 1
                    )
                  }
                  style={styles.adjustBtn}
                >
                  <Text style={styles.adjustBtnText}>Berikutnya</Text>
                </Pressable>
              </View>
            ) : null}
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
  customRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  customInput: {
    flex: 1,
    minWidth: 120,
    minHeight: MIN_TOUCH_TARGET,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.bgCanvas,
  },
  errorText: {
    color: '#991B1B',
    fontSize: 12,
    fontWeight: '500',
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.sm,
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
