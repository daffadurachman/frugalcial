import React, { useEffect, useState } from 'react';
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
import { Plus } from 'lucide-react-native';
import { ConfirmationCard } from '../../src/components/ConfirmationCard';
import { TokenProgressBar } from '../../src/components/TokenProgressBar';
import { TransactionRow } from '../../src/components/TransactionRow';
import { formatIdr } from '../../src/domain/idr';
import type { NotificationTransaction } from '../../src/domain/types';
import {
  loadAndroidBridgeState,
  type AndroidBridge,
} from '../../src/native/androidBridge';
import { useLedger } from '../../src/ui/LedgerProvider';
import {
  computeEffectiveFontScale,
  MIN_TOUCH_TARGET,
  scaledFont,
} from '../../src/ui/accessibility';
import { COLORS, RADIUS, SPACING, TABULAR_NUMS } from '../../src/ui/theme';

export interface HomeScreenProps {
  readonly androidBridgeOverride?: AndroidBridge;
}

export default function HomeScreen({ androidBridgeOverride }: HomeScreenProps) {
  const router = useRouter();
  const { width, fontScale: osFontScale } = useWindowDimensions();
  const {
    isReady,
    initError,
    snapshot,
    settings,
    pendingCaptures,
    todayTransactions,
    undoBanner,
    lastAlert,
    resolvePendingCapture,
    triggerUndo,
    resolveAskRollover,
    mutePackage,
  } = useLedger();

  const [expandPending, setExpandPending] = useState(false);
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
      if (bridge.isSupported && bridge.isAccessEnabled && !bridge.isListenerConnected) {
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

  const visiblePending = expandPending
    ? pendingCaptures
    : pendingCaptures.slice(0, 2);
  const hiddenPendingCount = Math.max(0, pendingCaptures.length - 2);

  const showAndroidSetupCard =
    androidBridge?.isSupported &&
    (!androidBridge.isAccessEnabled ||
      !androidBridge.isListenerConnected ||
      !androidBridge.isIgnoringBatteryOptimizations);

  return (
    <View style={styles.page}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.column}>
          <View style={styles.headerRow}>
            <Text
              style={[
                styles.title,
                { fontSize: scaledFont(20, effectiveScale) },
              ]}
            >
              Frugalcial
            </Text>
            <Pressable
              onPress={() => router.push('/onboarding')}
              style={styles.quotaEditLink}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.linkText,
                  { fontSize: scaledFont(13, effectiveScale) },
                ]}
              >
                Atur Kuota
              </Text>
            </Pressable>
          </View>

          <TokenProgressBar snapshot={snapshot} fontScale={effectiveScale} />

          {lastAlert === 'low_20' ? (
            <View style={styles.alertBanner}>
              <Text style={styles.alertText}>
                {`20% kuota harian tersisa: ${formatIdr(snapshot.remaining)}`}
              </Text>
            </View>
          ) : null}

          {lastAlert === 'depleted_0' ? (
            <View style={styles.alertBanner}>
              <Text style={styles.alertText}>
                Kuota harian habis. Pengeluaran berikutnya melewati batas hari ini.
              </Text>
            </View>
          ) : null}

          {snapshot.rolloverResolution.kind === 'clock_skew' ? (
            <View style={styles.infoBanner}>
              <Text style={styles.infoText}>
                {`Jam perangkat mundur sebelum ${snapshot.rolloverResolution.latestDate}. Rollover dilewati agar data aman.`}
              </Text>
            </View>
          ) : null}

          {snapshot.rolloverResolution.kind === 'awaiting_ask' ? (
            <View style={styles.askBanner}>
              <Text
                style={[
                  styles.askText,
                  TABULAR_NUMS,
                  { fontSize: scaledFont(13, effectiveScale) },
                ]}
              >
                {`Sisa kemarin ${formatIdr(snapshot.rolloverResolution.leftover)} (${snapshot.rolloverResolution.sourceDate}).`}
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
                >
                  <Text style={styles.askSecondaryText}>Tambah ke hari ini</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {showAndroidSetupCard && androidBridge ? (
            <View style={styles.setupCard}>
              <Text style={styles.setupTitle}>
                Aktifkan tangkap notifikasi bank otomatis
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
                    >
                      <Text style={styles.askSecondaryText}>1. App Info</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        void requestAndroidPostNotificationsIfNeeded();
                        void androidBridge.openNotificationAccessSettings();
                      }}
                      style={styles.askPrimaryBtn}
                    >
                      <Text style={styles.askPrimaryText}>2. Notification Access</Text>
                    </Pressable>
                  </View>
                </>
              ) : (
                <>
                  <Text style={styles.setupBody}>
                    Listener terputus atau dibatasi hemat baterai OEM.
                  </Text>
                  <View style={styles.setupActions}>
                    <Pressable
                      onPress={() => void androidBridge.requestRebindListener()}
                      style={styles.askSecondaryBtn}
                    >
                      <Text style={styles.askSecondaryText}>Sambung Ulang</Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        void androidBridge.openBatteryOptimizationSettings()
                      }
                      style={styles.askPrimaryBtn}
                    >
                      <Text style={styles.askPrimaryText}>Nonaktifkan Batas Baterai</Text>
                    </Pressable>
                  </View>
                </>
              )}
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
                Perlu konfirmasi 1-tap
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
                    onEditConfirm={(item, amount, txType, targetDateMode) =>
                      void resolvePendingCapture(
                        item,
                        {
                          kind: 'edit_and_confirm',
                          amount,
                          type: txType,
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
                >
                  <Text style={styles.linkText}>
                    {`+${hiddenPendingCount} pending`}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <View style={styles.section}>
            <Text
              style={[
                styles.sectionHeading,
                { fontSize: scaledFont(14, effectiveScale) },
              ]}
            >
              Transaksi hari ini
            </Text>
            {todayTransactions.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text
                  style={[
                    styles.mutedText,
                    { fontSize: scaledFont(13, effectiveScale) },
                  ]}
                >
                  100% quota available. Spending will appear here automatically or when logged.
                </Text>
              </View>
            ) : (
              <View style={styles.txList}>
                {todayTransactions.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    transaction={tx}
                    effectiveFontScale={effectiveScale}
                    compactMode={settings.compact_mode}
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
        </View>
      </ScrollView>

      {undoBanner ? (
        <View style={styles.undoBar}>
          <Text style={styles.undoLabel}>{undoBanner.label}</Text>
          <Pressable onPress={() => void triggerUndo()} style={styles.undoBtn}>
            <Text style={styles.undoBtnText}>Undo</Text>
          </Pressable>
        </View>
      ) : null}

      <Pressable
        onPress={() => router.push('/add-transaction')}
        style={styles.fab}
        accessibilityRole="button"
        accessibilityLabel="Catat transaksi manual"
      >
        <Plus size={20} strokeWidth={2} color="#FFFFFF" />
        <Text style={styles.fabLabel}>Catat</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: COLORS.bgCanvas,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.bgCanvas,
    padding: SPACING.xxl,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: 100,
    alignItems: 'center',
  },
  column: {
    width: '100%',
    maxWidth: 760,
    gap: SPACING.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  quotaEditLink: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  linkText: {
    color: COLORS.accent,
    fontWeight: '600',
  },
  alertBanner: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  alertText: {
    color: '#7F1D1D',
    fontWeight: '500',
    fontSize: 13,
  },
  infoBanner: {
    backgroundColor: COLORS.bgSubtle,
    borderColor: COLORS.borderHairline,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  infoText: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  askBanner: {
    backgroundColor: COLORS.bgSurface,
    borderColor: COLORS.borderHairline,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  askText: {
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  askButtons: {
    flexDirection: 'row',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  askPrimaryBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askPrimaryText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
  },
  askSecondaryBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    backgroundColor: COLORS.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askSecondaryText: {
    color: COLORS.textPrimary,
    fontWeight: '500',
    fontSize: 13,
  },
  setupCard: {
    backgroundColor: COLORS.bgSurface,
    borderColor: COLORS.borderHairline,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  setupTitle: {
    fontWeight: '600',
    color: COLORS.textPrimary,
    fontSize: 14,
  },
  setupBody: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  setupActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  section: {
    gap: SPACING.sm,
  },
  sectionHeading: {
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  expanderBtn: {
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
  },
  emptyCard: {
    backgroundColor: COLORS.bgSurface,
    borderColor: COLORS.borderHairline,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
  },
  txList: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    overflow: 'hidden',
  },
  mutedText: {
    color: COLORS.textMuted,
  },
  errorText: {
    color: '#991B1B',
  },
  undoBar: {
    position: 'absolute',
    left: SPACING.lg,
    right: SPACING.lg,
    bottom: 84,
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  undoLabel: {
    color: '#FFFFFF',
    fontSize: 13,
  },
  undoBtn: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  undoBtnText: {
    color: '#93C5FD',
    fontWeight: '600',
    fontSize: 14,
  },
  fab: {
    position: 'absolute',
    right: SPACING.xl,
    bottom: SPACING.xl,
    minHeight: 48,
    paddingHorizontal: SPACING.lg,
    borderRadius: 24,
    backgroundColor: COLORS.textPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  fabLabel: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
});
