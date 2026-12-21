import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform } from 'react-native';
import { openExpoSqliteExecutor } from '../db/expoSqliteAdapter';
import type { SqliteExecutor } from '../db/sqlitePort';
import { toLocalDate } from '../domain/dates';
import {
  buildValidatedTransactionAllocations,
  calculateSettlement,
  findParticipantUsage,
  parseBulkParticipantNames,
  validateSessionForSettlement,
} from '../splitBill/calculator';
import {
  createEmptyDraft,
  createLocalId,
  createSqliteSplitBillStore,
  createWebLocalStorageSplitBillStore,
  migrateSplitBillDatabase,
  SPLIT_BILL_DB_NAME,
  type SplitBillStore,
} from '../splitBill/storage';
import type {
  CompletedSplitBillSession,
  SettlementResult,
  SplitBillDraft,
  SplitBillTransaction,
  SplitBillTransactionInput,
} from '../splitBill/types';

export interface SplitBillActionResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly addedCount?: number;
  readonly skippedDuplicates?: readonly string[];
}

export interface CompleteSessionResult extends SplitBillActionResult {
  readonly session?: CompletedSplitBillSession;
}

export interface SplitBillContextValue {
  readonly isReady: boolean;
  readonly initError: string | null;
  readonly draft: SplitBillDraft;
  readonly history: readonly CompletedSplitBillSession[];
  updateSessionName(name: string): Promise<void>;
  addParticipant(name: string): Promise<SplitBillActionResult>;
  removeParticipant(participantId: string): Promise<SplitBillActionResult>;
  addTransaction(input: SplitBillTransactionInput): Promise<SplitBillActionResult>;
  updateTransaction(
    txId: string,
    input: SplitBillTransactionInput
  ): Promise<SplitBillActionResult>;
  deleteTransaction(txId: string): Promise<void>;
  previewSettlement():
    | { readonly ok: true; readonly result: SettlementResult }
    | { readonly ok: false; readonly error: string };
  completeAndSaveSession(now?: Date): Promise<CompleteSessionResult>;
  startNewSession(now?: Date): Promise<void>;
  deleteHistorySession(sessionId: string): Promise<void>;
}

const SplitBillContext = createContext<SplitBillContextValue | null>(null);

export interface SplitBillProviderProps {
  readonly children: React.ReactNode;
  readonly testDb?: SqliteExecutor;
}

export function SplitBillProvider({ children, testDb }: SplitBillProviderProps) {
  const [isReady, setIsReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [draft, setDraft] = useState<SplitBillDraft>(() => createEmptyDraft());
  const [history, setHistory] = useState<readonly CompletedSplitBillSession[]>([]);

  const storeRef = useRef<SplitBillStore | null>(null);
  const draftRef = useRef<SplitBillDraft>(draft);
  const historyRef = useRef<readonly CompletedSplitBillSession[]>(history);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      try {
        let store: SplitBillStore;
        if (testDb) {
          await migrateSplitBillDatabase(testDb, false);
          store = createSqliteSplitBillStore(testDb);
        } else {
          try {
            const executor = await openExpoSqliteExecutor(SPLIT_BILL_DB_NAME);
            await migrateSplitBillDatabase(executor, Platform.OS !== 'web');
            store = createSqliteSplitBillStore(executor);
          } catch (err) {
            if (Platform.OS === 'web') {
              store = createWebLocalStorageSplitBillStore();
            } else {
              throw err;
            }
          }
        }

        const loaded = await store.loadState();
        if (cancelled) return;

        storeRef.current = store;
        draftRef.current = loaded.draft;
        historyRef.current = loaded.history;
        setDraft(loaded.draft);
        setHistory(loaded.history);
        setIsReady(true);
      } catch (err) {
        if (!cancelled) {
          setInitError(
            err instanceof Error
              ? err.message
              : 'Gagal menyiapkan penyimpanan Split Bill'
          );
        }
      }
    }

    void boot();
    return () => {
      cancelled = true;
    };
  }, [testDb]);

  const commitDraft = useCallback(async (next: SplitBillDraft) => {
    draftRef.current = next;
    setDraft(next);
    if (storeRef.current) {
      await storeRef.current.saveDraft(next);
    }
  }, []);

  const updateSessionName = useCallback(
    async (name: string) => {
      const next: SplitBillDraft = {
        ...draftRef.current,
        name: name.slice(0, 100),
        updatedAtMs: Date.now(),
      };
      await commitDraft(next);
    },
    [commitDraft]
  );

  const addParticipant = useCallback(
    async (rawName: string): Promise<SplitBillActionResult> => {
      const current = draftRef.current;
      const parsed = parseBulkParticipantNames(rawName, current.participants);
      if (parsed.error || parsed.validNames.length === 0) {
        return {
          ok: false,
          error: parsed.error ?? 'Nama peserta tidak valid.',
          skippedDuplicates: parsed.skippedDuplicates,
        };
      }

      const newParticipants = parsed.validNames.map((name) => ({
        id: createLocalId('sb_part'),
        name,
      }));

      const next: SplitBillDraft = {
        ...current,
        participants: [...current.participants, ...newParticipants],
        updatedAtMs: Date.now(),
      };
      await commitDraft(next);
      return {
        ok: true,
        addedCount: newParticipants.length,
        skippedDuplicates: parsed.skippedDuplicates,
      };
    },
    [commitDraft]
  );

  const removeParticipant = useCallback(
    async (participantId: string): Promise<SplitBillActionResult> => {
      const current = draftRef.current;
      const usedIn = findParticipantUsage(participantId, current.transactions);
      if (usedIn.length > 0) {
        const names = usedIn.map((t) => `"${t.name}"`).slice(0, 2).join(', ');
        return {
          ok: false,
          error: `Peserta ini masih dipakai di transaksi ${names}. Ubah atau hapus transaksi terkait terlebih dahulu.`,
        };
      }

      const next: SplitBillDraft = {
        ...current,
        participants: current.participants.filter((p) => p.id !== participantId),
        updatedAtMs: Date.now(),
      };
      await commitDraft(next);
      return { ok: true };
    },
    [commitDraft]
  );

  const addTransaction = useCallback(
    async (input: SplitBillTransactionInput): Promise<SplitBillActionResult> => {
      const current = draftRef.current;
      const check = buildValidatedTransactionAllocations(input, current.participants);
      if (!check.valid) {
        return { ok: false, error: check.error ?? 'Transaksi tidak valid.' };
      }

      const dedupedParticipantIds = Array.from(new Set(input.participantIds));
      const tx: SplitBillTransaction = {
        id: createLocalId('sb_tx'),
        name: input.name.trim(),
        amount: input.amount,
        payerId: input.payerId,
        participantIds: dedupedParticipantIds,
        splitMethod: input.splitMethod,
        allocations: check.allocations,
        imageUri: input.imageUri ?? null,
        createdAtMs: Date.now(),
      };

      const next: SplitBillDraft = {
        ...current,
        transactions: [...current.transactions, tx],
        updatedAtMs: Date.now(),
      };
      await commitDraft(next);
      return { ok: true };
    },
    [commitDraft]
  );

  const updateTransaction = useCallback(
    async (
      txId: string,
      input: SplitBillTransactionInput
    ): Promise<SplitBillActionResult> => {
      const current = draftRef.current;
      const existing = current.transactions.find((t) => t.id === txId);
      if (!existing) {
        return { ok: false, error: 'Transaksi tidak ditemukan.' };
      }

      const check = buildValidatedTransactionAllocations(input, current.participants);
      if (!check.valid) {
        return { ok: false, error: check.error ?? 'Transaksi tidak valid.' };
      }

      const dedupedParticipantIds = Array.from(new Set(input.participantIds));
      const updatedTx: SplitBillTransaction = {
        ...existing,
        name: input.name.trim(),
        amount: input.amount,
        payerId: input.payerId,
        participantIds: dedupedParticipantIds,
        splitMethod: input.splitMethod,
        allocations: check.allocations,
        imageUri: input.imageUri !== undefined ? input.imageUri : existing.imageUri ?? null,
      };

      const next: SplitBillDraft = {
        ...current,
        transactions: current.transactions.map((t) =>
          t.id === txId ? updatedTx : t
        ),
        updatedAtMs: Date.now(),
      };
      await commitDraft(next);
      return { ok: true };
    },
    [commitDraft]
  );

  const deleteTransaction = useCallback(
    async (txId: string) => {
      const current = draftRef.current;
      const next: SplitBillDraft = {
        ...current,
        transactions: current.transactions.filter((t) => t.id !== txId),
        updatedAtMs: Date.now(),
      };
      await commitDraft(next);
    },
    [commitDraft]
  );

  const previewSettlement = useCallback(() => {
    const current = draftRef.current;
    const error = validateSessionForSettlement(current);
    if (error) {
      return { ok: false as const, error };
    }
    return {
      ok: true as const,
      result: calculateSettlement(current),
    };
  }, []);

  const completeAndSaveSession = useCallback(
    async (now: Date = new Date()): Promise<CompleteSessionResult> => {
      const current = draftRef.current;
      const error = validateSessionForSettlement(current);
      if (error) {
        return { ok: false, error };
      }

      const settlement = calculateSettlement(current);
      const completed: CompletedSplitBillSession = {
        id: current.id,
        name: current.name.trim(),
        createdAtMs: current.createdAtMs,
        completedAtMs: now.getTime(),
        localDate: toLocalDate(now),
        participants: current.participants,
        transactions: current.transactions,
        settlement,
      };

      const nextDraft = createEmptyDraft(now);
      const nextHistory = [
        completed,
        ...historyRef.current.filter((h) => h.id !== completed.id),
      ];

      draftRef.current = nextDraft;
      historyRef.current = nextHistory;
      setDraft(nextDraft);
      setHistory(nextHistory);

      if (storeRef.current) {
        await storeRef.current.saveCompletedAndResetDraft(completed, nextDraft);
      }

      return { ok: true, session: completed };
    },
    []
  );

  const startNewSession = useCallback(
    async (now: Date = new Date()) => {
      const nextDraft = createEmptyDraft(now);
      await commitDraft(nextDraft);
    },
    [commitDraft]
  );

  const deleteHistorySession = useCallback(async (sessionId: string) => {
    const nextHistory = historyRef.current.filter((h) => h.id !== sessionId);
    historyRef.current = nextHistory;
    setHistory(nextHistory);
    if (storeRef.current) {
      await storeRef.current.deleteHistorySession(sessionId);
    }
  }, []);

  const value = useMemo<SplitBillContextValue>(
    () => ({
      isReady,
      initError,
      draft,
      history,
      updateSessionName,
      addParticipant,
      removeParticipant,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      previewSettlement,
      completeAndSaveSession,
      startNewSession,
      deleteHistorySession,
    }),
    [
      addParticipant,
      addTransaction,
      completeAndSaveSession,
      deleteHistorySession,
      deleteTransaction,
      draft,
      history,
      initError,
      isReady,
      previewSettlement,
      removeParticipant,
      startNewSession,
      updateSessionName,
      updateTransaction,
    ]
  );

  return (
    <SplitBillContext.Provider value={value}>
      {children}
    </SplitBillContext.Provider>
  );
}

export function useSplitBill(): SplitBillContextValue {
  const ctx = useContext(SplitBillContext);
  if (!ctx) {
    throw new Error('useSplitBill must be used inside SplitBillProvider');
  }
  return ctx;
}
