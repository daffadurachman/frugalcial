import React, { useContext, useState } from 'react';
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
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { CategoryLeakCard } from '../../src/components/CategoryLeakCard';
import {
  SpendingPeakChart,
  type ChartBarDatum,
} from '../../src/components/SpendingPeakChart';
import { SpendingPulseGrid } from '../../src/components/SpendingPulseGrid';
import { TransactionRow } from '../../src/components/TransactionRow';
import { parseLocalDate, parseLocalHour } from '../../src/domain/dates';
import {
  formatIdr,
  parseIdrAmount,
  parseSignedIdrDelta,
} from '../../src/domain/idr';
import type { LedgerTransaction, TransactionCategory } from '../../src/domain/types';
import type { BucketFilter } from '../../src/ledger/budgetLedger';
import { getCategoryMeta } from '../../src/ui/categories';
import { useLedger } from '../../src/ui/LedgerProvider';
import {
  computeEffectiveFontScale,
  MIN_TOUCH_TARGET,
  scaledFont,
} from '../../src/ui/accessibility';
import {
  COLORS,
  ELEVATION,
  FONTS,
  RADIUS,
  SPACING,
  TABULAR_NUMS,
} from '../../src/ui/theme';

type ChartMode = '7d' | '30d' | 'hours';

const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

function formatShortDateId(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  const monthLabel = SHORT_MONTHS_ID[month - 1] ?? '';
  return monthLabel ? `${day} ${monthLabel}` : isoDate.slice(5);
}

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
  const insets = useContext(SafeAreaInsetsContext) ?? {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };
  const {
    isReady,
    settings,
    insights,
    habitSummary,
    insightsWindowDays,
    savingsBalance,
    loadInsights,
    adjustSavings,
    updateSettings,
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
          label: formatShortDateId(b.date),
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
      await loadDrillPage(
        { kind: 'date', date },
        `Tanggal ${formatShortDateId(date)}`,
        1
      );
    }
  }

  async function handleSelectCategory(category: TransactionCategory) {
    await loadDrillPage(
      { kind: 'category', category, windowDays: insightsWindowDays },
      `Kategori ${getCategoryMeta(category).label}`,
      1
    );
  }

  const customAmount = Number(savingsInput.replace(/\D/g, '')) || 0;
  const totalPages = drillState
    ? Math.max(1, Math.ceil(drillState.totalCount / 25))
    : 1;

  return (
    <ScrollView
      testID="insights-scroll"
      contentContainerStyle={[
        styles.container,
        {
          paddingTop: Math.max(SPACING.lg, insets.top + SPACING.sm),
          paddingBottom: Math.max(112, 96 + insets.bottom),
        },
      ]}
    >
      <View style={styles.column}>
        <Text
          style={[styles.screenTitle, { fontSize: scaledFont(22, effectiveScale) }]}
        >
          Analitik
        </Text>

        <View style={styles.tabsRow}>
          {(['7d', '30d', 'hours'] as const).map((tab) => (
            <Pressable
              key={tab}
              onPress={() => void switchMode(tab)}
              style={[styles.modeChip, mode === tab && styles.modeChipActive]}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.modeChipText,
                  mode === tab && styles.modeChipTextActive,
                ]}
              >
                {tab === '7d' ? '7 Hari' : tab === '30d' ? '30 Hari' : 'Per Jam'}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.savingsCard}>
          <View style={styles.savingsHeader}>
            <Text
              style={[
                styles.savingsLabel,
                { fontSize: scaledFont(13, effectiveScale) },
              ]}
            >
              Safe Savings
            </Text>
            <View style={styles.savingsBadge}>
              <Text style={styles.savingsBadgeText}>Celengan Aman</Text>
            </View>
          </View>
          <Text
            style={[
              styles.savingsAmount,
              TABULAR_NUMS,
              { fontSize: scaledFont(28, effectiveScale) },
            ]}
          >
            {settings.privacy_mask_enabled
              ? 'Rp ••••••'
              : formatIdr(savingsBalance)}
          </Text>
          <View style={styles.savingsActions}>
            <Pressable
              onPress={() => void tryAdjustSavings('withdrawal', 10_000, false)}
              style={styles.darkPillBtn}
              accessibilityRole="button"
            >
              <Text style={styles.darkPillBtnText}>Tarik -Rp10rb</Text>
            </Pressable>
            <Pressable
              onPress={() => void tryAdjustSavings('adjustment', 10_000, false)}
              style={styles.lightPillBtn}
              accessibilityRole="button"
            >
              <Text style={styles.lightPillBtnText}>Tambah +Rp10rb</Text>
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
              placeholderTextColor={COLORS.inkOnDarkMuted}
              style={[styles.customInput, TABULAR_NUMS]}
            />
            <Pressable
              onPress={() =>
                void tryAdjustSavings('withdrawal', customAmount, true)
              }
              style={styles.darkPillBtn}
              accessibilityRole="button"
            >
              <Text style={styles.darkPillBtnText}>Tarik</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                void tryAdjustSavings('adjustment', customAmount, true)
              }
              style={styles.lightPillBtn}
              accessibilityRole="button"
            >
              <Text style={styles.lightPillBtnText}>Tambah</Text>
            </Pressable>
          </View>
          {savingsError ? (
            <Text style={styles.errorOnDark}>{savingsError}</Text>
          ) : null}
        </View>

        <SpendingPeakChart
          title={
            mode === 'hours'
              ? `Puncak pengeluaran per jam (${insightsWindowDays} hari)`
              : `Pengeluaran ${mode === '30d' ? '30' : '7'} hari terakhir`
          }
          bars={bars}
          onSelectBar={(key) => void handleSelectBar(key)}
          fontScale={effectiveScale}
          peakReminderEnabled={settings.peak_reminder_enabled}
          onTogglePeakReminder={(next) =>
            void updateSettings({ peak_reminder_enabled: next })
          }
          distinctExpenseDays={insights.distinctExpenseDays}
          privacyMasked={settings.privacy_mask_enabled}
        />

        <CategoryLeakCard
          buckets={insights.categoryBuckets}
          windowDays={insightsWindowDays}
          privacyMasked={settings.privacy_mask_enabled}
          fontScale={effectiveScale}
          onSelectCategory={(cat) => void handleSelectCategory(cat)}
        />

        {habitSummary ? (
          <SpendingPulseGrid
            days={habitSummary.pulse14Days}
            controlledDaysLast7={habitSummary.controlledDaysLast7}
            trackedDaysLast7={habitSummary.trackedDaysLast7}
            fontScale={effectiveScale}
          />
        ) : null}
      </View>

      <Modal
        visible={drillState !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setDrillState(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setDrillState(null)}
            accessibilityRole="button"
            accessibilityLabel="Tutup rincian analitik"
          />
          <View
            style={[
              styles.modalCard,
              { paddingBottom: Math.max(SPACING.xl, insets.bottom + SPACING.md) },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {drillState ? `${drillState.label} (${drillState.totalCount})` : ''}
              </Text>
              <Pressable
                onPress={() => setDrillState(null)}
                style={styles.closeBtn}
                accessibilityRole="button"
              >
                <Text style={styles.closeBtnText}>Tutup</Text>
              </Pressable>
            </View>
            <ScrollView>
              <View style={styles.txList}>
                {drillState?.items.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    transaction={tx}
                    effectiveFontScale={effectiveScale}
                    compactMode={settings.compact_mode}
                    privacyMasked={settings.privacy_mask_enabled}
                    onPress={(item) => {
                      setDrillState(null);
                      router.push({
                        pathname: '/add-transaction',
                        params: { id: item.id },
                      });
                    }}
                  />
                ))}
              </View>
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
                  style={styles.pageBtn}
                >
                  <Text style={styles.pageBtnText}>Sebelumnya</Text>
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
                  style={styles.pageBtn}
                >
                  <Text style={styles.pageBtnText}>Berikutnya</Text>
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
    backgroundColor: COLORS.sageCanvas,
  },
  container: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 112,
    backgroundColor: COLORS.sageCanvas,
    alignItems: 'center',
  },
  column: {
    width: '100%',
    maxWidth: 760,
    gap: SPACING.lg,
  },
  screenTitle: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
    letterSpacing: -0.3,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  modeChip: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    backgroundColor: COLORS.surfaceWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeChipActive: {
    backgroundColor: COLORS.pineDeep,
    borderColor: COLORS.pineDeep,
  },
  modeChipText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkSecondary,
    fontSize: 13,
  },
  modeChipTextActive: {
    color: COLORS.inkOnDark,
  },
  savingsCard: {
    backgroundColor: COLORS.pineDeep,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  savingsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  savingsLabel: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkOnDarkMuted,
  },
  savingsBadge: {
    backgroundColor: COLORS.matchaBright,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  savingsBadgeText: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 11,
    color: COLORS.pineDeep,
  },
  savingsAmount: {
    fontFamily: FONTS.bodyBold,
    color: COLORS.inkOnDark,
    letterSpacing: -0.5,
  },
  savingsActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  darkPillBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pineSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  darkPillBtnText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkOnDark,
    fontSize: 13,
  },
  lightPillBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightPillBtnText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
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
    borderColor: COLORS.insetDashedOnDark,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    color: COLORS.inkOnDark,
    backgroundColor: COLORS.pineSurface,
    fontFamily: FONTS.bodyMedium,
  },
  errorOnDark: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.stateDepletedBg,
    fontSize: 12,
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.sm,
  },
  pageBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageBtnText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
    fontSize: 13,
  },
  muted: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: COLORS.overlayScrim,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalCard: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: COLORS.surfaceWhite,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    maxHeight: '76%',
    ...ELEVATION.overlay,
  },
  txList: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    backgroundColor: COLORS.surfaceWhite,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  modalTitle: {
    fontFamily: FONTS.headingBold,
    fontSize: 16,
    color: COLORS.pineDeep,
  },
  closeBtn: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  closeBtnText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.stateNormalText,
  },
});
