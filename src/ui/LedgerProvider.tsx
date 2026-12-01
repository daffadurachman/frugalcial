import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { openExpoSqliteExecutor } from '../db/expoSqliteAdapter';
import { migrateDatabase } from '../db/migrations';
import type { SqliteExecutor } from '../db/sqlitePort';
import {
  createBudgetLedger,
  type BudgetLedger,
  type InsightsSummary,
  type ManualTxInput,
  type PendingAction,
  type UpdateTxPatch,
} from '../ledger/budgetLedger';
import type {
  AlertThreshold,
  AppSettings,
  IdrAmount,
  LedgerTransaction,
  LocalDate,
  MutedPackage,
  PackageName,
  QuotaSnapshot,
  SignedIdrDelta,
  TransactionId,
} from '../domain/types';
import { createBackupService, type BackupService } from '../backup/backupService';

export interface UndoBannerState {
  readonly txId: TransactionId;
  readonly label: string;
  readonly previousBudgetDate: LocalDate;
}

export interface LedgerContextValue {
  readonly isReady: boolean;
  readonly initError: string | null;
  readonly ledger: BudgetLedger | null;
  readonly backupService: BackupService | null;
  readonly db: SqliteExecutor | null;
  readonly snapshot: QuotaSnapshot | null;
  readonly settings: AppSettings | null;
  readonly pendingCaptures: readonly LedgerTransaction[];
  readonly todayTransactions: readonly LedgerTransaction[];
  readonly mutedPackages: readonly MutedPackage[];
  readonly savingsBalance: number;
  readonly insights: InsightsSummary | null;
  readonly undoBanner: UndoBannerState | null;
  readonly lastAlert: AlertThreshold | null;
  refresh(): Promise<void>;
  setBaseQuota(amount: IdrAmount): Promise<void>;
  recordManualTransaction(input: ManualTxInput): Promise<void>;
  updateTransaction(id: TransactionId, patch: UpdateTxPatch): Promise<{ pastDayWarning: boolean }>;
  deleteTransaction(id: TransactionId): Promise<{ pastDayWarning: boolean }>;
  resolvePendingCapture(
    tx: LedgerTransaction,
    action: PendingAction,
    undoLabel?: string
  ): Promise<void>;
  triggerUndo(): Promise<void>;
  dismissUndo(): void;
  resolveAskRollover(sourceDate: LocalDate, choice: 'save' | 'accumulate'): Promise<void>;
  mutePackage(pkg: PackageName): Promise<void>;
  unmutePackage(pkg: PackageName): Promise<void>;
  updateSettings(patch: Partial<AppSettings>): Promise<void>;
  adjustSavings(entryType: 'adjustment' | 'withdrawal', delta: SignedIdrDelta): Promise<void>;
  loadInsights(days: 7 | 30): Promise<InsightsSummary | null>;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);

export interface LedgerProviderProps {
  readonly children: React.ReactNode;
  readonly testDb?: SqliteExecutor;
}

export function LedgerProvider({ children, testDb }: LedgerProviderProps) {
  const [db, setDb] = useState<SqliteExecutor | null>(testDb ?? null);
  const [isReady, setIsReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<QuotaSnapshot | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [pendingCaptures, setPendingCaptures] = useState<readonly LedgerTransaction[]>([]);
  const [todayTransactions, setTodayTransactions] = useState<readonly LedgerTransaction[]>([]);
  const [mutedPackages, setMutedPackages] = useState<readonly MutedPackage[]>([]);
  const [savingsBalance, setSavingsBalance] = useState(0);
  const [insights, setInsights] = useState<InsightsSummary | null>(null);
  const [undoBanner, setUndoBanner] = useState<UndoBannerState | null>(null);
  const [lastAlert, setLastAlert] = useState<AlertThreshold | null>(null);

  const ledger = useMemo(
    () => (db ? createBudgetLedger(db) : null),
    [db]
  );

  const backupService = useMemo(
    () => (db ? createBackupService(db) : null),
    [db]
  );

  const hydrateFromLedger = useCallback(async (activeLedger: BudgetLedger) => {
    // Run rollover settlement before reading savings_ledger, settings, or insights.
    const snap = await activeLedger.getQuotaSnapshot();
    const [cfg, pending, todayTx, muted, savings, ins] = await Promise.all([
      activeLedger.getSettings(),
      activeLedger.getPendingCaptures(),
      activeLedger.getTodayTransactions(),
      activeLedger.getMutedPackages(),
      activeLedger.getSavingsSummary(),
      activeLedger.getInsightsSummary(7),
    ]);
    setSnapshot(snap);
    setSettings(cfg);
    setPendingCaptures(pending);
    setTodayTransactions(todayTx);
    setMutedPackages(muted);
    setSavingsBalance(savings.totalBalance);
    setInsights(ins);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      try {
        const executor = testDb ?? (await openExpoSqliteExecutor());
        await migrateDatabase(executor, {
          enableWal: testDb === undefined,
          seedDefaultRules: true,
        });
        if (cancelled) return;
        setDb(executor);
        const activeLedger = createBudgetLedger(executor);
        await hydrateFromLedger(activeLedger);
        if (!cancelled) {
          setIsReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          setInitError(err instanceof Error ? err.message : 'Database initialization failed');
        }
      }
    }

    void boot();
    return () => {
      cancelled = true;
    };
  }, [hydrateFromLedger, testDb]);

  useEffect(() => {
    if (!undoBanner) return;
    const timer = setTimeout(() => setUndoBanner(null), 5000);
    return () => clearTimeout(timer);
  }, [undoBanner]);

  const refresh = useCallback(async () => {
    if (!ledger) return;
    await hydrateFromLedger(ledger);
  }, [hydrateFromLedger, ledger]);

  const value = useMemo<LedgerContextValue>(
    () => ({
      isReady,
      initError,
      ledger,
      backupService,
      db,
      snapshot,
      settings,
      pendingCaptures,
      todayTransactions,
      mutedPackages,
      savingsBalance,
      insights,
      undoBanner,
      lastAlert,
      refresh,
      async setBaseQuota(amount: IdrAmount) {
        if (!ledger) return;
        await ledger.setBaseQuota(amount);
        await hydrateFromLedger(ledger);
      },
      async recordManualTransaction(input: ManualTxInput) {
        if (!ledger) return;
        const res = await ledger.recordManualTransaction(input);
        setLastAlert(res.triggeredAlert);
        await hydrateFromLedger(ledger);
      },
      async updateTransaction(id: TransactionId, patch: UpdateTxPatch) {
        if (!ledger) return { pastDayWarning: false };
        const res = await ledger.updateTransaction(id, patch);
        await hydrateFromLedger(ledger);
        return { pastDayWarning: res.pastDayWarning };
      },
      async deleteTransaction(id: TransactionId) {
        if (!ledger) return { pastDayWarning: false };
        const res = await ledger.deleteTransaction(id);
        await hydrateFromLedger(ledger);
        return { pastDayWarning: res.pastDayWarning };
      },
      async resolvePendingCapture(
        tx: LedgerTransaction,
        action: PendingAction,
        undoLabel?: string
      ) {
        if (!ledger) return;
        await ledger.resolvePendingCapture(tx.id, action);
        if (undoLabel && action.kind !== 'undo') {
          setUndoBanner({
            txId: tx.id,
            label: undoLabel,
            previousBudgetDate: tx.budgetDate,
          });
        }
        await hydrateFromLedger(ledger);
      },
      async triggerUndo() {
        if (!ledger || !undoBanner) return;
        await ledger.resolvePendingCapture(undoBanner.txId, {
          kind: 'undo',
          previousBudgetDate: undoBanner.previousBudgetDate,
        });
        setUndoBanner(null);
        await hydrateFromLedger(ledger);
      },
      dismissUndo() {
        setUndoBanner(null);
      },
      async resolveAskRollover(sourceDate: LocalDate, choice: 'save' | 'accumulate') {
        if (!ledger) return;
        await ledger.resolveAskRollover(sourceDate, choice);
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
        await ledger.updateSettings(patch);
        await hydrateFromLedger(ledger);
      },
      async adjustSavings(entryType: 'adjustment' | 'withdrawal', delta: SignedIdrDelta) {
        if (!ledger) return;
        await ledger.recordSavingsAdjustment(entryType, delta);
        await hydrateFromLedger(ledger);
      },
      async loadInsights(days: 7 | 30) {
        if (!ledger) return null;
        const summary = await ledger.getInsightsSummary(days);
        setInsights(summary);
        return summary;
      },
    }),
    [
      backupService,
      db,
      hydrateFromLedger,
      initError,
      insights,
      isReady,
      lastAlert,
      ledger,
      mutedPackages,
      pendingCaptures,
      refresh,
      savingsBalance,
      settings,
      snapshot,
      todayTransactions,
      undoBanner,
    ]
  );

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}

export function useLedger(): LedgerContextValue {
  const ctx = useContext(LedgerContext);
  if (!ctx) {
    throw new Error('useLedger must be used inside LedgerProvider');
  }
  return ctx;
}
