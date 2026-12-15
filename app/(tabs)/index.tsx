import React, { useContext, useEffect, useState } from 'react';
import {
  AppState,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Bell, SlidersHorizontal, Sparkles, Wallet, X } from 'lucide-react-native';
import { ConfirmationCard } from '../../src/components/ConfirmationCard';
import { DateStrip } from '../../src/components/DateStrip';
import { DaySummarySheet } from '../../src/components/DaySummarySheet';
import { QuickQuotaModal } from '../../src/components/QuickQuotaModal';
import { TokenProgressBar } from '../../src/components/TokenProgressBar';
import { TransactionRow } from '../../src/components/TransactionRow';
import { formatIdr } from '../../src/domain/idr';
import type {
  AlertThreshold,
  DayStripItem,
  LedgerTransaction,
  NotificationTransaction,
  QuotaSnapshot,
  TransactionCategory,
} from '../../src/domain/types';
import {
  loadAndroidBridgeState,
  MIN_PRE_PEAK_REMINDER_DAYS,
  type AndroidBridge,
} from '../../src/native/androidBridge';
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

const FULL_WEEKDAYS_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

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

const EMPTY_QUICK_PRESETS: readonly {
  readonly label: string;
  readonly amount: string;
  readonly category: TransactionCategory;
  readonly note: string;
}[] = [
  { label: 'Jajan Rp10rb', amount: '10000', category: 'jajan', note: 'Jajan' },
  { label: 'Kopi Rp20rb', amount: '20000', category: 'jajan', note: 'Kopi' },
  { label: 'Makan Rp25rb', amount: '25000', category: 'makan', note: 'Makan' },
] as const;

function formatIndonesianHeaderDate(localDate: string): string {
  const parts = localDate.split('-').map(Number);
  const year = parts[0] ?? 2026;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  const dt = new Date(year, month - 1, day);
  const weekday = FULL_WEEKDAYS_ID[dt.getDay()] ?? '';
  const monthLabel = SHORT_MONTHS_ID[month - 1] ?? '';
  return `${weekday}, ${day} ${monthLabel}`;
}

export interface HomeScreenProps {
  readonly androidBridgeOverride?: AndroidBridge;
  readonly nowOverride?: Date;
}

export type PrimaryHomeBannerKind =
  | 'clock_skew'
  | 'ask_rollover'
  | 'android_setup'
  | 'pre_peak'
  | 'rollover_celebration';

/** Selects at most 1 banner above the Hero Pocket Card so 360dp viewports stay above-the-fold. */
export function selectPrimaryHomeBanner(flags: {
  readonly hasClockSkew: boolean;
  readonly hasAskRollover: boolean;
  readonly showAndroidSetupCard: boolean;
  readonly inPrePeakWindow: boolean;
  readonly showRolloverCelebration: boolean;
}): PrimaryHomeBannerKind | null {
  if (flags.hasClockSkew) return 'clock_skew';
  if (flags.hasAskRollover) return 'ask_rollover';
  if (flags.showAndroidSetupCard) return 'android_setup';
  if (flags.inPrePeakWindow) return 'pre_peak';
  if (flags.showRolloverCelebration) return 'rollover_celebration';
  return null;
}

/** Derives persistent Home quota banner visibility from current quota band and alert preference. */
export function deriveQuotaBannerAlert(
  band: QuotaSnapshot['band'],
  alertsEnabled: boolean
): AlertThreshold | null {
  if (!alertsEnabled) return null;
  if (band === 'depleted') return 'depleted_0';
  if (band === 'critical') return 'low_20';
  return null;
}

export default function HomeScreen({
  androidBridgeOverride,
  nowOverride,
}: HomeScreenProps) {
  const router = useRouter();
  const { width, fontScale: osFontScale } = useWindowDimensions();
  const insets = useContext(SafeAreaInsetsContext) ?? {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };
  const {
    isReady,
    initError,
    snapshot,
    settings,
    insights,
    habitSummary,
    savingsBalance,
    pendingCaptures,
    todayTransactions,
    undoBanner,
    setBaseQuota,
    resolvePendingCapture,
    triggerUndo,
    resolveAskRollover,
    mutePackage,
    updateSettings,
    getTransactionsByBucket,
  } = useLedger();

  const [expandPending, setExpandPending] = useState(false);
  const [celebrationDismissed, setCelebrationDismissed] = useState(false);
  const [quickQuotaOpen, setQuickQuotaOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState<{
    readonly item: DayStripItem;
    readonly transactions: readonly LedgerTransaction[];
  } | null>(null);
  const [androidBridge, setAndroidBridge] = useState<AndroidBridge | null>(
    androidBridgeOverride ?? null
  );

  useEffect(() => {
    if (isReady && settings && !settings.onboarding_completed) {
      router.replace('/onboarding');
    }
  }, [isReady, router, settings]);

  useEffect(() => {
    if (androidBridgeOverride) {
      setAndroidBridge(androidBridgeOverride);
      return;
    }

    const syncBridge = async () => {
      const bridge = await loadAndroidBridgeState();
      if (
        bridge.isSupported &&
        bridge.isAccessEnabled &&
        !bridge.isListenerConnected
      ) {
        await bridge.requestRebindListener();
      }
      setAndroidBridge(bridge);
    };

    void syncBridge();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void syncBridge();
      }
    });
    return () => sub.remove();
  }, [androidBridgeOverride]);

  async function requestAndroidPostNotificationsIfNeeded() {
    if (Platform.OS !== 'android') return;
    const perm = PermissionsAndroid?.PERMISSIONS?.POST_NOTIFICATIONS;
    if (!perm || typeof PermissionsAndroid.request !== 'function') return;
    try {
      await PermissionsAndroid.request(perm);
    } catch {
      // Older Android API < 33 ignores or grants notification posting by default.
    }
  }

  async function handleSelectPastDay(item: DayStripItem) {
    if (item.isToday || item.isFuture) return;
    const res = await getTransactionsByBucket(
      { kind: 'date', date: item.date },
      1,
      50
    );
    setSelectedDay({ item, transactions: res.items });
  }

  if (initError) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{initError}</Text>
      </View>
    );
  }

  if (!isReady || !snapshot || !settings) {
    return (
      <View style={styles.center}>
        <Text style={styles.mutedText}>Memuat kuota harian...</Text>
      </View>
    );
  }

  const effectiveScale = computeEffectiveFontScale(
    osFontScale,
    settings.font_scale
  );
  const isWide = width >= 768;
  const cardGap = settings.compact_mode ? SPACING.md : SPACING.lg;

  const visiblePending = expandPending
    ? pendingCaptures
    : pendingCaptures.slice(0, 2);
  const hiddenPendingCount = Math.max(0, pendingCaptures.length - 2);

  const listenerHealthy = Boolean(
    androidBridge?.isAccessEnabled &&
      androidBridge?.isListenerConnected &&
      androidBridge?.isIgnoringBatteryOptimizations
  );
  const showAndroidSetupCard =
    Boolean(androidBridge?.isSupported) && !listenerHealthy;

  const showRolloverCelebration =
    !celebrationDismissed &&
    Boolean(habitSummary?.recentSavedRollover) &&
    snapshot.rolloverResolution.kind !== 'awaiting_ask';

  const now = nowOverride ?? new Date();
  const peakHour =
    insights?.canonicalPrePeakHour ?? insights?.peakHour?.hour ?? null;
  const distinctExpenseDays = insights?.distinctExpenseDays ?? 0;
  const inPrePeakWindow =
    settings.peak_reminder_enabled &&
    settings.alerts_enabled &&
    distinctExpenseDays >= MIN_PRE_PEAK_REMINDER_DAYS &&
    peakHour !== null &&
    ((now.getHours() === (peakHour + 23) % 24 && now.getMinutes() >= 30) ||
      now.getHours() === peakHour);
  const peakHourFormatted =
    peakHour !== null ? `${String(peakHour).padStart(2, '0')}:00` : '';

  const primaryTopBanner = selectPrimaryHomeBanner({
    hasClockSkew: snapshot.rolloverResolution.kind === 'clock_skew',
    hasAskRollover: snapshot.rolloverResolution.kind === 'awaiting_ask',
    showAndroidSetupCard,
    inPrePeakWindow,
    showRolloverCelebration,
  });

  const activeQuotaBanner = deriveQuotaBannerAlert(
    snapshot.band,
    settings.alerts_enabled
  );

  const heroAndAlertsBlock = (
    <View style={[styles.stackColumn, { gap: cardGap }]}>
      {habitSummary ? (
        <DateStrip
          items={habitSummary.fiveDayStrip}
          controlledDaysLast7={habitSummary.controlledDaysLast7}
          trackedDaysLast7={habitSummary.trackedDaysLast7}
          fontScale={effectiveScale}
          onSelectDate={(item) => void handleSelectPastDay(item)}
        />
      ) : null}

      {primaryTopBanner === 'clock_skew' &&
      snapshot.rolloverResolution.kind === 'clock_skew' ? (
        <View style={styles.infoBanner}>
          <Text style={styles.infoText}>
            {`Jam perangkat mundur sebelum ${snapshot.rolloverResolution.latestDate}. Rollover dilewati agar data tetap aman.`}
          </Text>
        </View>
      ) : null}

      {primaryTopBanner === 'ask_rollover' &&
      snapshot.rolloverResolution.kind === 'awaiting_ask' ? (
        <View style={styles.askBanner}>
          <Text
            style={[
              styles.askText,
              TABULAR_NUMS,
              { fontSize: scaledFont(14, effectiveScale) },
            ]}
          >
            {`Sisa kemarin ${
              settings.privacy_mask_enabled
                ? 'Rp ••••••'
                : formatIdr(snapshot.rolloverResolution.leftover)
            } (${snapshot.rolloverResolution.sourceDate}).`}
          </Text>
          <View style={styles.askButtons}>
            <Pressable
              onPress={() => {
                if (snapshot.rolloverResolution.kind === 'awaiting_ask') {
                  void resolveAskRollover(
                    snapshot.rolloverResolution.sourceDate,
                    'save'
                  );
                }
              }}
              style={styles.askPrimaryBtn}
              accessibilityRole="button"
            >
              <Text style={styles.askPrimaryText}>Simpan ke Safe Savings</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                if (snapshot.rolloverResolution.kind === 'awaiting_ask') {
                  void resolveAskRollover(
                    snapshot.rolloverResolution.sourceDate,
                    'accumulate'
                  );
                }
              }}
              style={styles.askSecondaryBtn}
              accessibilityRole="button"
            >
              <Text style={styles.askSecondaryText}>Tambah ke Hari Ini</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {primaryTopBanner === 'android_setup' && androidBridge ? (
        <View
          style={[
            styles.setupCard,
            androidBridge.isAccessEnabled && styles.setupCardCaution,
          ]}
        >
          <Text style={styles.setupTitle}>
            {androidBridge.isAccessEnabled
              ? 'Penangkapan notifikasi perlu disambungkan ulang'
              : 'Aktifkan tangkap notifikasi bank otomatis'}
          </Text>
          {!androidBridge.isAccessEnabled ? (
            <>
              <Text style={styles.setupBody}>
                Android 13+ mengunci izin APK GitHub Releases:
                {'\n'}1. Buka App Info → ketuk ⋮ → Allow restricted settings.
                {'\n'}2. Aktifkan Notification Access untuk Frugalcial.
              </Text>
              <View style={styles.setupActions}>
                <Pressable
                  onPress={() =>
                    void androidBridge.openAppDetailsRestrictedSettings()
                  }
                  style={styles.askSecondaryBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.askSecondaryText}>1. App Info</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    void requestAndroidPostNotificationsIfNeeded();
                    void androidBridge.openNotificationAccessSettings();
                  }}
                  style={styles.askPrimaryBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.askPrimaryText}>2. Notification Access</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Text style={styles.setupBody}>
                Listener terputus atau dibatasi penghemat baterai perangkat.
              </Text>
              <View style={styles.setupActions}>
                <Pressable
                  onPress={() => void androidBridge.requestRebindListener()}
                  style={styles.askSecondaryBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.askSecondaryText}>Sambung Ulang</Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    void androidBridge.openBatteryOptimizationSettings()
                  }
                  style={styles.askPrimaryBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.askPrimaryText}>
                    Nonaktifkan Batas Baterai
                  </Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      ) : null}

      {primaryTopBanner === 'pre_peak' ? (
        <View style={styles.celebrationBanner}>
          <View style={styles.celebrationIcon}>
            <Bell size={16} strokeWidth={2} color={COLORS.stateNormalText} />
          </View>
          <View style={styles.celebrationBody}>
            <Text
              style={[
                styles.celebrationText,
                TABULAR_NUMS,
                { fontSize: scaledFont(13, effectiveScale) },
              ]}
            >
              {`Sebentar lagi jam rawan boros (${peakHourFormatted}). Sisa kuota hari ini masih ${
                settings.privacy_mask_enabled
                  ? 'Rp ••••••'
                  : formatIdr(snapshot.remaining)
              }.`}
            </Text>
          </View>
        </View>
      ) : null}

      {primaryTopBanner === 'rollover_celebration' &&
      habitSummary?.recentSavedRollover ? (
        <View style={styles.celebrationBanner}>
          <View style={styles.celebrationIcon}>
            <Sparkles size={16} strokeWidth={2} color={COLORS.stateNormalText} />
          </View>
          <View style={styles.celebrationBody}>
            <Text
              style={[
                styles.celebrationText,
                TABULAR_NUMS,
                { fontSize: scaledFont(13, effectiveScale) },
              ]}
            >
              {settings.privacy_mask_enabled
                ? 'Kemarin hemat •••• — masuk Safe Savings!'
                : `Kemarin hemat ${formatIdr(
                    habitSummary.recentSavedRollover.amount
                  )} — masuk Safe Savings! Total: ${formatIdr(savingsBalance)}`}
            </Text>
          </View>
          <Pressable
            testID="dismiss-celebration-btn"
            onPress={() => setCelebrationDismissed(true)}
            hitSlop={6}
            style={styles.dismissBtn}
            accessibilityRole="button"
            accessibilityLabel="Tutup pesan tabungan"
          >
            <X size={16} strokeWidth={2} color={COLORS.stateNormalText} />
          </Pressable>
        </View>
      ) : null}

      <TokenProgressBar
        snapshot={snapshot}
        fontScale={effectiveScale}
        savingsBalance={savingsBalance}
        privacyMasked={settings.privacy_mask_enabled}
        onTogglePrivacy={() =>
          void updateSettings({
            privacy_mask_enabled: !settings.privacy_mask_enabled,
          })
        }
        onPressExpense={() =>
          router.push({
            pathname: '/add-transaction',
            params: { type: 'expense' },
          })
        }
        onPressIncome={() =>
          router.push({
            pathname: '/add-transaction',
            params: { type: 'income' },
          })
        }
      />

      {activeQuotaBanner === 'low_20' ? (
        <View testID="quota-caution-banner" style={styles.cautionBanner}>
          <Text style={styles.cautionBannerText}>
            {`Kuota menipis (≤ 20%): sisa ${
              settings.privacy_mask_enabled
                ? 'Rp ••••••'
                : formatIdr(snapshot.remaining)
            } untuk hari ini.`}
          </Text>
        </View>
      ) : null}

      {activeQuotaBanner === 'depleted_0' ? (
        <View testID="quota-depleted-banner" style={styles.depletedBanner}>
          <Text style={styles.depletedBannerText}>
            Kuota harian habis. Pengeluaran berikutnya masuk status Overbudget.
          </Text>
        </View>
      ) : null}

      {visiblePending.length > 0 ? (
        <View style={styles.section}>
          <Text
            style={[
              styles.sectionHeading,
              { fontSize: scaledFont(14, effectiveScale) },
            ]}
          >
            Perlu konfirmasi 1 ketuk
          </Text>
          {visiblePending.map((tx) => {
            if (tx.source !== 'notification') return null;
            return (
              <ConfirmationCard
                key={tx.id}
                transaction={tx}
                todayDate={snapshot.date}
                viewportWidth={width}
                effectiveFontScale={effectiveScale}
                onConfirm={(item: NotificationTransaction, targetDateMode) =>
                  void resolvePendingCapture(
                    item,
                    {
                      kind: 'confirm',
                      targetDateMode: targetDateMode ?? 'today_quota',
                    },
                    `${item.sourceApp} dikonfirmasi`
                  )
                }
                onIgnore={(item: NotificationTransaction) =>
                  void resolvePendingCapture(
                    item,
                    { kind: 'ignore' },
                    `${item.sourceApp} diabaikan`
                  )
                }
                onEditConfirm={(
                  item,
                  amount,
                  txType,
                  targetDateMode,
                  category
                ) =>
                  void resolvePendingCapture(
                    item,
                    {
                      kind: 'edit_and_confirm',
                      amount,
                      type: txType,
                      category,
                      targetDateMode: targetDateMode ?? 'today_quota',
                    },
                    `${item.sourceApp} diperbarui`
                  )
                }
                onMutePackage={(pkg) => void mutePackage(pkg)}
              />
            );
          })}
          {!expandPending && hiddenPendingCount > 0 ? (
            <Pressable
              onPress={() => setExpandPending(true)}
              style={styles.expanderBtn}
              accessibilityRole="button"
            >
              <Text style={styles.expanderText}>
                {`+${hiddenPendingCount} menunggu`}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  const activityBlock = (
    <View style={styles.section}>
      <View style={styles.sectionHeaderRow}>
        <Text
          style={[
            styles.sectionHeading,
            { fontSize: scaledFont(14, effectiveScale) },
          ]}
        >
          Aktivitas Hari Ini
        </Text>
        {todayTransactions.length > 0 ? (
          <Text style={[styles.countText, TABULAR_NUMS]}>
            {`${todayTransactions.length} transaksi`}
          </Text>
        ) : null}
      </View>

      {todayTransactions.length === 0 ? (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIconCircle}>
            <Wallet size={22} strokeWidth={1.9} color={COLORS.pineDeep} />
          </View>
          <Text
            style={[
              styles.emptyTitle,
              { fontSize: scaledFont(15, effectiveScale) },
            ]}
          >
            Kuota hari ini masih utuh 100%
          </Text>
          <Text
            style={[
              styles.emptyBody,
              { fontSize: scaledFont(13, effectiveScale) },
            ]}
          >
            Catat jajan tunai pertamamu atau biarkan notifikasi bank masuk
            otomatis.
          </Text>
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/add-transaction',
                params: { type: 'expense' },
              })
            }
            style={styles.emptyPrimaryBtn}
            accessibilityRole="button"
          >
            <Text style={styles.emptyPrimaryText}>+ Catat Pengeluaran</Text>
          </Pressable>
          <View style={styles.emptyPresetsRow}>
            {EMPTY_QUICK_PRESETS.map((preset) => (
              <Pressable
                key={preset.label}
                onPress={() =>
                  router.push({
                    pathname: '/add-transaction',
                    params: {
                      type: 'expense',
                      presetAmount: preset.amount,
                      presetCategory: preset.category,
                      presetNote: preset.note,
                    },
                  })
                }
                style={styles.emptyPresetChip}
                accessibilityRole="button"
              >
                <Text style={styles.emptyPresetText}>{preset.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : (
        <View style={styles.txList}>
          {todayTransactions.map((tx) => (
            <TransactionRow
              key={tx.id}
              transaction={tx}
              effectiveFontScale={effectiveScale}
              compactMode={settings.compact_mode}
              privacyMasked={settings.privacy_mask_enabled}
              onPress={(item) =>
                router.push({
                  pathname: '/add-transaction',
                  params: { id: item.id },
                })
              }
            />
          ))}
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.page}>
      <ScrollView
        testID="home-scroll"
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(SPACING.lg, insets.top + SPACING.sm),
            paddingBottom: Math.max(112, 96 + insets.bottom),
          },
        ]}
      >
        <View style={[styles.column, isWide && styles.columnWide, { gap: cardGap }]}>
          <View style={styles.headerRow}>
            <View style={styles.headerBrand}>
              <Text
                style={[
                  styles.title,
                  { fontSize: scaledFont(20, effectiveScale) },
                ]}
              >
                {isWide ? 'Kuota Hari Ini' : 'Frugalcial'}
              </Text>
              <Text
                style={[
                  styles.dateSub,
                  { fontSize: scaledFont(12, effectiveScale) },
                ]}
              >
                {formatIndonesianHeaderDate(snapshot.date)}
              </Text>
            </View>

            <View style={styles.headerActions}>
              {androidBridge?.isSupported ? (
                <Pressable
                  onPress={() => router.replace('/(tabs)/settings')}
                  hitSlop={4}
                  style={styles.iconCircleBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Status tangkap notifikasi Android"
                >
                  <Bell size={18} strokeWidth={1.9} color={COLORS.pineDeep} />
                  <View
                    style={[
                      styles.healthDot,
                      {
                        backgroundColor: listenerHealthy
                          ? COLORS.stateNormalText
                          : COLORS.stateCautionBar,
                      },
                    ]}
                  />
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => setQuickQuotaOpen(true)}
                hitSlop={4}
                style={styles.iconCircleBtn}
                accessibilityRole="button"
                accessibilityLabel="Atur Kuota"
              >
                <SlidersHorizontal
                  size={18}
                  strokeWidth={1.9}
                  color={COLORS.pineDeep}
                />
              </Pressable>
            </View>
          </View>

          {isWide ? (
            <View style={styles.desktopGrid}>
              <View style={styles.desktopLeft}>{heroAndAlertsBlock}</View>
              <View style={styles.desktopRight}>{activityBlock}</View>
            </View>
          ) : (
            <>
              {heroAndAlertsBlock}
              {activityBlock}
            </>
          )}
        </View>
      </ScrollView>

      <QuickQuotaModal
        visible={quickQuotaOpen}
        initialAllocation={snapshot.baseAllocation}
        fontScale={effectiveScale}
        onClose={() => setQuickQuotaOpen(false)}
        onSave={async (amount) => {
          await setBaseQuota(amount);
        }}
      />

      <DaySummarySheet
        visible={selectedDay !== null}
        dayItem={selectedDay?.item ?? null}
        dateLabel={
          selectedDay ? formatIndonesianHeaderDate(selectedDay.item.date) : ''
        }
        transactions={selectedDay?.transactions ?? []}
        privacyMasked={settings.privacy_mask_enabled}
        compactMode={settings.compact_mode}
        fontScale={effectiveScale}
        onClose={() => setSelectedDay(null)}
        onSelectTransaction={(tx) =>
          router.push({
            pathname: '/add-transaction',
            params: { id: tx.id },
          })
        }
      />

      {undoBanner ? (
        <View
          testID="undo-snackbar"
          style={[
            styles.undoBar,
            isWide && styles.undoBarWide,
            {
              bottom: isWide
                ? SPACING.xl
                : Math.max(92, insets.bottom + 80),
            },
          ]}
        >
          <Text numberOfLines={1} style={styles.undoLabel}>
            {undoBanner.label}
          </Text>
          <Pressable
            onPress={() => void triggerUndo()}
            style={styles.undoBtn}
            accessibilityRole="button"
          >
            <Text style={styles.undoBtnText}>Urungkan</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: COLORS.sageCanvas,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.sageCanvas,
    padding: SPACING.xxl,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 112,
    alignItems: 'center',
  },
  column: {
    width: '100%',
    maxWidth: 560,
  },
  columnWide: {
    maxWidth: 960,
  },
  stackColumn: {
    width: '100%',
  },
  desktopGrid: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.xxl,
  },
  desktopLeft: {
    flex: 1.05,
  },
  desktopRight: {
    flex: 0.95,
  },
  headerRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  headerBrand: {
    gap: 2,
  },
  title: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
    letterSpacing: -0.3,
  },
  dateSub: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkSecondary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconCircleBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceWhite,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  healthDot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    borderColor: COLORS.surfaceWhite,
  },
  celebrationBanner: {
    backgroundColor: COLORS.matchaSoft,
    borderColor: COLORS.matchaEdge,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  celebrationIcon: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  celebrationBody: {
    flex: 1,
  },
  celebrationText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.stateNormalText,
    lineHeight: 19,
  },
  dismissBtn: {
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cautionBanner: {
    backgroundColor: COLORS.stateCriticalBg,
    borderColor: COLORS.stateCriticalBar,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  cautionBannerText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.stateCriticalText,
    fontSize: 13,
  },
  depletedBanner: {
    backgroundColor: COLORS.stateDepletedBg,
    borderColor: COLORS.stateDepletedBar,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  depletedBannerText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.stateDepletedText,
    fontSize: 13,
  },
  infoBanner: {
    backgroundColor: COLORS.surfaceMuted,
    borderColor: COLORS.borderSage,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  infoText: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
    fontSize: 13,
  },
  askBanner: {
    backgroundColor: COLORS.matchaSoft,
    borderColor: COLORS.borderSage,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  askText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
  },
  askButtons: {
    flexDirection: 'row',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  askPrimaryBtn: {
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pineDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askPrimaryText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkOnDark,
    fontSize: 13,
  },
  askSecondaryBtn: {
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    backgroundColor: COLORS.surfaceWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askSecondaryText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
    fontSize: 13,
  },
  setupCard: {
    backgroundColor: COLORS.matchaSoft,
    borderColor: COLORS.borderSage,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  setupCardCaution: {
    backgroundColor: COLORS.stateCautionBg,
    borderColor: COLORS.stateCautionBar,
  },
  setupTitle: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
    fontSize: 14,
  },
  setupBody: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  setupActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    flexWrap: 'wrap',
    marginTop: SPACING.xs,
  },
  section: {
    gap: SPACING.sm,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xs,
  },
  sectionHeading: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
  },
  countText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12,
    color: COLORS.inkSecondary,
  },
  expanderBtn: {
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceWhite,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
  },
  expanderText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
    fontSize: 13,
  },
  emptyCard: {
    backgroundColor: COLORS.surfaceWhite,
    borderColor: COLORS.borderSage,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.matchaSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  emptyTitle: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
    textAlign: 'center',
  },
  emptyBody: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  emptyPrimaryBtn: {
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    paddingHorizontal: SPACING.xl,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pineDeep,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.xs,
  },
  emptyPrimaryText: {
    fontFamily: FONTS.headingBold,
    color: COLORS.inkOnDark,
    fontSize: 14,
  },
  emptyPresetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  emptyPresetChip: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyPresetText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.pineDeep,
    fontSize: 12,
  },
  txList: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    backgroundColor: COLORS.surfaceWhite,
    overflow: 'hidden',
  },
  mutedText: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
  },
  errorText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.stateDepletedText,
  },
  undoBar: {
    position: 'absolute',
    left: SPACING.lg,
    right: SPACING.lg,
    bottom: 92,
    backgroundColor: COLORS.pineDeep,
    borderRadius: RADIUS.pill,
    paddingLeft: SPACING.lg,
    paddingRight: SPACING.sm,
    paddingVertical: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    ...ELEVATION.floating,
  },
  undoBarWide: {
    left: '50%',
    right: undefined,
    width: 520,
    marginLeft: -260,
  },
  undoLabel: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkOnDark,
    fontSize: 13,
  },
  undoBtn: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  undoBtnText: {
    fontFamily: FONTS.headingBold,
    color: COLORS.matchaBright,
    fontSize: 13,
  },
});
