import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';
import { openExpoSqliteExecutor } from '../db/expoSqliteAdapter';
import { migrateDatabase } from '../db/migrations';
import type { SqliteExecutor } from '../db/sqlitePort';
import type { BackupSnapshotV1 } from '../domain/schemas';
import {
  postQuotaAlertNative,
  refreshPocketWidgetNative,
  syncPrePeakReminderNative,
} from '../native/androidBridge';
import type { RuleSyncResult } from '../parser/ruleSyncClient';
import {
  createBudgetLedger,
  type BucketFilter,
  type BudgetLedger,
  type InsightsSummary,
  type ManualTxInput,
  type PaginatedTransactions,
  type PendingAction,
  type SyncMetadataPatch,
  type UpdateTxPatch,
} from '../ledger/budgetLedger';
import type {
  AlertThreshold,
  AppSettings,
  HabitSummary,
  IdrAmount,
  LedgerTransaction,
  LocalDate,
  MutedPackage,
  PackageName,
  QuotaSnapshot,
  SignedIdrDelta,
  SyncMetadata,
  TransactionCategory,
  TransactionId,
  TransactionType,
} from '../domain/types';

const UI_ONLY_SETTING_KEYS: ReadonlySet<string> = new Set([
  'privacy_mask_enabled',
  'font_scale',
  'compact_mode',
  'alerts_enabled',
  'store_raw_payload',
  'auto_log_high_confidence',
  'peak_reminder_enabled',
]);

export interface UndoBannerState {
  readonly txId: TransactionId;
  readonly label: string;
  readonly previousBudgetDate: LocalDate;
  readonly previousAmount: IdrAmount;
  readonly previousType: TransactionType;
  readonly previousCategory: TransactionCategory;
}

export interface LedgerContextValue {
  readonly isReady: boolean;
  readonly initError: string | null;
  readonly snapshot: QuotaSnapshot | null;
  readonly settings: AppSettings | null;
  readonly syncMetadata: SyncMetadata | null;
  readonly pendingCaptures: readonly LedgerTransaction[];
  readonly todayTransactions: readonly LedgerTransaction[];
  readonly mutedPackages: readonly MutedPackage[];
  readonly savingsBalance: number;
  readonly insights: InsightsSummary | null;
  readonly habitSummary: HabitSummary | null;
  readonly insightsWindowDays: 7 | 30;
  readonly undoBanner: UndoBannerState | null;
  readonly lastAlert: AlertThreshold | null;
  refresh(): Promise<void>;
  setBaseQuota(amount: IdrAmount): Promise<void>;
  recordManualTransaction(input: ManualTxInput): Promise<void>;
  getTransactionById(id: TransactionId): Promise<LedgerTransaction | null>;
  updateTransaction(
    id: TransactionId,
    patch: UpdateTxPatch
  ): Promise<{ pastDayWarning: boolean }>;
  deleteTransaction(id: TransactionId): Promise<{ pastDayWarning: boolean }>;
  resolvePendingCapture(
    tx: LedgerTransaction,
    action: PendingAction,
    undoLabel?: string
  ): Promise<void>;
  triggerUndo(): Promise<void>;
  dismissUndo(): void;
  resolveAskRollover(
    sourceDate: LocalDate,
    choice: 'save' | 'accumulate'
  ): Promise<void>;
  mutePackage(pkg: PackageName): Promise<void>;
  unmutePackage(pkg: PackageName): Promise<void>;
  updateSettings(patch: Partial<AppSettings>): Promise<void>;
  adjustSavings(
    entryType: 'adjustment' | 'withdrawal',
    delta: SignedIdrDelta
  ): Promise<void>;
  loadInsights(days: 7 | 30): Promise<InsightsSummary | null>;
  getTransactionsByBucket(
    filter: BucketFilter,
    page: number,
    pageSize?: number
  ): Promise<PaginatedTransactions>;
  exportEncryptedBackup(
    passphrase: string
  ): Promise<{ readonly blob: Uint8Array; readonly snapshot: BackupSnapshotV1 }>;
  restoreEncryptedBackup(
    blob: Uint8Array,
    passphrase: string
  ): Promise<{
    readonly restored: BackupSnapshotV1;
    readonly preRestoreFallback: BackupSnapshotV1;
    readonly preRestoreEncryptedBlob: Uint8Array;
  }>;
  syncRemoteRules(manifestUrl: string): Promise<RuleSyncResult>;
  updateSyncMetadata(patch: SyncMetadataPatch): Promise<SyncMetadata | null>;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);

/** Evaluates and latches daily 20%/0% threshold alerts from a quota snapshot without duplicating today's alert. */
export function evaluateQuotaAlertLatch(
  snapshot: QuotaSnapshot,
  settings: AppSettings
): {
  readonly triggeredAlert: AlertThreshold | null;
  readonly settingsPatch: Partial<AppSettings> | null;
} {
  let next20 = settings.last_alert_date_20;
  let next0 = settings.last_alert_date_0;
  let triggeredAlert: AlertThreshold | null = null;

  if (snapshot.remaining <= 0 && next0 !== snapshot.date) {
    next0 = snapshot.date;
    next20 = snapshot.date;
    triggeredAlert = settings.alerts_enabled ? 'depleted_0' : null;
  } else if (
    snapshot.remaining > 0 &&
    snapshot.rawRemainingPercent <= 20 &&
    next20 !== snapshot.date
  ) {
    next20 = snapshot.date;
    triggeredAlert = settings.alerts_enabled ? 'low_20' : null;
  }

  const patch: Partial<AppSettings> = {};
  if (next20 !== settings.last_alert_date_20) {
    (patch as { last_alert_date_20?: LocalDate | null }).last_alert_date_20 = next20;
  }
  if (next0 !== settings.last_alert_date_0) {
    (patch as { last_alert_date_0?: LocalDate | null }).last_alert_date_0 = next0;
  }

  return {
    triggeredAlert,
    settingsPatch: Object.keys(patch).length > 0 ? patch : null,
  };
}

export interface LedgerProviderProps {
  readonly children: React.ReactNode;
  readonly testDb?: SqliteExecutor;
}

export function LedgerProvider({ children, testDb }: LedgerProviderProps) {
  const [ledger, setLedger] = useState<BudgetLedger | null>(null);
  const ledgerRef = useRef<BudgetLedger | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<QuotaSnapshot | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [syncMetadata, setSyncMetadata] = useState<SyncMetadata | null>(null);
  const [pendingCaptures, setPendingCaptures] = useState<readonly LedgerTransaction[]>([]);
  const [todayTransactions, setTodayTransactions] = useState<readonly LedgerTransaction[]>([]);
  const [mutedPackages, setMutedPackages] = useState<readonly MutedPackage[]>([]);
  const [savingsBalance, setSavingsBalance] = useState(0);
  const [insights, setInsights] = useState<InsightsSummary | null>(null);
  const [habitSummary, setHabitSummary] = useState<HabitSummary | null>(null);
  const [insightsWindowDays, setInsightsWindowDays] = useState<7 | 30>(7);
  const insightsWindowRef = useRef<7 | 30>(7);
  const [undoBanner, setUndoBanner] = useState<UndoBannerState | null>(null);
  const [lastAlert, setLastAlert] = useState<AlertThreshold | null>(null);

  const hydrateFromLedger = useCallback(async (activeLedger: BudgetLedger) => {
    // Run rollover settlement before reading savings_ledger, settings, or insights.
    const snap = await activeLedger.getQuotaSnapshot();
    const [cfg, pending, todayTx, muted, savings, ins, habit, syncMeta] =
      await Promise.all([
        activeLedger.getSettings(),
        activeLedger.getPendingCaptures(),
        activeLedger.getTodayTransactions(),
        activeLedger.getMutedPackages(),
        activeLedger.getSavingsSummary(),
        activeLedger.getInsightsSummary(insightsWindowRef.current),
        activeLedger.getHabitSummary(),
        activeLedger.getSyncMetadata(),
      ]);
    setSnapshot(snap);
    setSettings(cfg);
    setPendingCaptures(pending);
    setTodayTransactions(todayTx);
    setMutedPackages(muted);
    setSavingsBalance(savings.totalBalance);
    setInsights(ins);
    setHabitSummary(habit);
    setSyncMetadata(syncMeta);
    void refreshPocketWidgetNative();
    void syncPrePeakReminderNative(
      cfg.peak_reminder_enabled && cfg.alerts_enabled,
      ins.canonicalPrePeakHour ?? ins.peakHour?.hour ?? null,
      ins.distinctExpenseDays
    );
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      try {
        const executor = testDb ?? (await openExpoSqliteExecutor());
        await migrateDatabase(executor, {
          enableWal: testDb === undefined && Platform.OS !== 'web',
          seedDefaultRules: true,
        });
        if (cancelled) return;
        const activeLedger = createBudgetLedger(executor);
        ledgerRef.current = activeLedger;
        setLedger(activeLedger);
        await hydrateFromLedger(activeLedger);
        if (!cancelled) {
          setIsReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          setInitError(
            err instanceof Error ? err.message : 'Database initialization failed'
          );
        }
      }
    }

    void boot();
    return () => {
      cancelled = true;
    };
  }, [hydrateFromLedger, testDb]);

  useEffect(() => {
    if (!ledger || !isReady) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void hydrateFromLedger(ledger);
      }
    });

    const handleVisibility = () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible'
      ) {
        void hydrateFromLedger(ledger);
      }
    };
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      sub.remove();
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [hydrateFromLedger, isReady, ledger]);

  useEffect(() => {
    if (!undoBanner) return;
    const timer = setTimeout(() => setUndoBanner(null), 5000);
    return () => clearTimeout(timer);
  }, [undoBanner]);

  const refresh = useCallback(async () => {
    if (!ledger) return;
    await hydrateFromLedger(ledger);
  }, [hydrateFromLedger, ledger]);

  const getTransactionById = useCallback(async (id: TransactionId) => {
    if (!ledgerRef.current) return null;
    return ledgerRef.current.getTransactionById(id);
  }, []);

  const value = useMemo<LedgerContextValue>(
    () => ({
      isReady,
      initError,
      snapshot,
      settings,
      syncMetadata,
      pendingCaptures,
      todayTransactions,
      mutedPackages,
      savingsBalance,
      insights,
      habitSummary,
      insightsWindowDays,
      undoBanner,
      lastAlert,
      refresh,
      async setBaseQuota(amount: IdrAmount) {
        if (!ledger) return;
        await ledger.setBaseQuota(amount);
        setLastAlert(null);
        await hydrateFromLedger(ledger);
      },
      async recordManualTransaction(input: ManualTxInput) {
        if (!ledger) return;
        const res = await ledger.recordManualTransaction(input);
        setLastAlert(res.triggeredAlert);
        if (res.triggeredAlert !== null) {
          void postQuotaAlertNative(res.triggeredAlert, res.snapshot.remaining);
        }
        await hydrateFromLedger(ledger);
      },
      getTransactionById,
      async updateTransaction(id: TransactionId, patch: UpdateTxPatch) {
        if (!ledger) return { pastDayWarning: false };
        const res = await ledger.updateTransaction(id, patch);
        if (res.pastDayWarning) {
          setLastAlert(null);
        } else {
          const currentSettings = await ledger.getSettings();
          const evaluation = evaluateQuotaAlertLatch(res.snapshot, currentSettings);
          if (evaluation.settingsPatch) {
            await ledger.updateSettings(evaluation.settingsPatch);
          }
          setLastAlert(evaluation.triggeredAlert);
          if (evaluation.triggeredAlert !== null) {
            void postQuotaAlertNative(
              evaluation.triggeredAlert,
              res.snapshot.remaining
            );
          }
        }
        await hydrateFromLedger(ledger);
        return { pastDayWarning: res.pastDayWarning };
      },
      async deleteTransaction(id: TransactionId) {
        if (!ledger) return { pastDayWarning: false };
        const res = await ledger.deleteTransaction(id);
        setLastAlert(null);
        await hydrateFromLedger(ledger);
        return { pastDayWarning: res.pastDayWarning };
      },
      async resolvePendingCapture(
        tx: LedgerTransaction,
        action: PendingAction,
        undoLabel?: string
      ) {
        if (!ledger) return;
        const res = await ledger.resolvePendingCapture(tx.id, action);
        setLastAlert(res.triggeredAlert);
        if (res.triggeredAlert !== null) {
          void postQuotaAlertNative(res.triggeredAlert, res.snapshot.remaining);
        }
        if (undoLabel && action.kind !== 'undo') {
          setUndoBanner({
            txId: tx.id,
            label: undoLabel,
            previousBudgetDate: tx.budgetDate,
            previousAmount: tx.amount,
            previousType: tx.type,
            previousCategory: tx.category,
          });
        }
        await hydrateFromLedger(ledger);
      },
      async triggerUndo() {
        if (!ledger || !undoBanner) return;
        await ledger.resolvePendingCapture(undoBanner.txId, {
          kind: 'undo',
          previousBudgetDate: undoBanner.previousBudgetDate,
          previousAmount: undoBanner.previousAmount,
          previousType: undoBanner.previousType,
          previousCategory: undoBanner.previousCategory,
        });
        setLastAlert(null);
        setUndoBanner(null);
        await hydrateFromLedger(ledger);
      },
      dismissUndo() {
        setUndoBanner(null);
      },
      async resolveAskRollover(
        sourceDate: LocalDate,
        choice: 'save' | 'accumulate'
      ) {
        if (!ledger) return;
        await ledger.resolveAskRollover(sourceDate, choice);
        if (choice === 'accumulate') {
          setLastAlert(null);
        }
        await hydrateFromLedger(ledger);
      },
      async mutePackage(pkg: PackageName) {
        if (!ledger) return;
        await ledger.mutePackage(pkg);
        await hydrateFromLedger(ledger);
      },
      async unmutePackage(pkg: PackageName) {
        if (!ledger) return;
        await ledger.unmutePackage(pkg);
        await hydrateFromLedger(ledger);
      },
      async updateSettings(patch: Partial<AppSettings>) {
        if (!ledger) return;
        const keys = Object.keys(patch);
        const isUiOnly =
          keys.length > 0 && keys.every((k) => UI_ONLY_SETTING_KEYS.has(k));
        const updated = await ledger.updateSettings(patch);
        if (isUiOnly) {
          setSettings(updated);
          if ('privacy_mask_enabled' in patch) {
            void refreshPocketWidgetNative();
          }
          if ('peak_reminder_enabled' in patch || 'alerts_enabled' in patch) {
            void syncPrePeakReminderNative(
              updated.peak_reminder_enabled && updated.alerts_enabled,
              insights?.canonicalPrePeakHour ?? insights?.peakHour?.hour ?? null,
              insights?.distinctExpenseDays ?? 0
            );
          }
          return;
        }
        await hydrateFromLedger(ledger);
      },
      async adjustSavings(
        entryType: 'adjustment' | 'withdrawal',
        delta: SignedIdrDelta
      ) {
        if (!ledger) return;
        await ledger.recordSavingsAdjustment(entryType, delta);
        await hydrateFromLedger(ledger);
      },
      async loadInsights(days: 7 | 30) {
        insightsWindowRef.current = days;
        setInsightsWindowDays(days);
        if (!ledger) return null;
        const summary = await ledger.getInsightsSummary(days);
        setInsights(summary);
        return summary;
      },
      async getTransactionsByBucket(
        filter: BucketFilter,
        page: number,
        pageSize?: number
      ) {
        if (!ledger) {
          return { items: [], totalCount: 0, page, pageSize: pageSize ?? 20 };
        }
        return ledger.getTransactionsByBucket(filter, page, pageSize);
      },
      async exportEncryptedBackup(passphrase: string) {
        if (!ledger) {
          throw new Error('Ledger is not initialized');
        }
        return ledger.exportEncryptedBackup(passphrase);
      },
      async restoreEncryptedBackup(blob: Uint8Array, passphrase: string) {
        if (!ledger) {
          throw new Error('Ledger is not initialized');
        }
        const res = await ledger.restoreEncryptedBackup(blob, passphrase);
        setLastAlert(null);
        setUndoBanner(null);
        await hydrateFromLedger(ledger);
        return res;
      },
      async syncRemoteRules(manifestUrl: string) {
        if (!ledger) {
          throw new Error('Ledger is not initialized');
        }
        const res = await ledger.syncRemoteRules(manifestUrl);
        await hydrateFromLedger(ledger);
        return res;
      },
      async updateSyncMetadata(patch: SyncMetadataPatch) {
        if (!ledger) return null;
        const updated = await ledger.updateSyncMetadata(patch);
        setSyncMetadata(updated);
        return updated;
      },
    }),
    [
      getTransactionById,
      hydrateFromLedger,
      habitSummary,
      initError,
      insights,
      insightsWindowDays,
      isReady,
      lastAlert,
      ledger,
      mutedPackages,
      pendingCaptures,
      refresh,
      savingsBalance,
      settings,
      snapshot,
      syncMetadata,
      todayTransactions,
      undoBanner,
    ]
  );

  return (
    <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>
  );
}

export function useLedger(): LedgerContextValue {
  const ctx = useContext(LedgerContext);
  if (!ctx) {
    throw new Error('useLedger must be used inside LedgerProvider');
  }
  return ctx;
}
