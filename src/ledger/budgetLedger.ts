import type { SqliteExecutor } from '../db/sqlitePort';
import { SCHEMA_VERSION } from '../db/schema';
import { createBackupService } from '../backup/backupService';
import type { CryptoBackend } from '../backup/cryptoBackend';
import type { FetchLike } from '../backup/driveClient';
import {
  syncRulesFromRemote,
  type RuleSyncResult,
} from '../parser/ruleSyncClient';
import {
  addDaysLocalDate,
  parseLocalDate,
  parseLocalHour,
  toLocalDate,
  toLocalHour,
} from '../domain/dates';
import { parseIdrAmount, parseSignedIdrDelta } from '../domain/idr';
import {
  AppSettingsSchema,
  type BackupSnapshotV1,
  parseAppSettingsKV,
  SavingsEntryTypeSchema,
  serializeAppSettingsKV,
  TransactionCategorySchema,
  TransactionTypeSchema,
} from '../domain/schemas';
import {
  asPackageName,
  asTransactionId,
  type AlertThreshold,
  type AppSettings,
  type DayStripItem,
  type HabitSummary,
  type IdrAmount,
  type LedgerTransaction,
  type LocalDate,
  type LocalHour,
  type MutedPackage,
  type PackageName,
  type PulseDayDatum,
  type QuotaSnapshot,
  type RolloverResolution,
  type SavingsLedgerEntry,
  type SignedIdrDelta,
  type SyncMetadata,
  type TransactionCategory,
  type TransactionId,
  type TransactionStatus,
  type TransactionType,
} from '../domain/types';
import { computeQuotaMetrics } from './quotaMath';

export interface ManualTxInput {
  readonly amount: IdrAmount;
  readonly type: TransactionType;
  readonly category: TransactionCategory;
  readonly note?: string | null;
}

export interface CapturedTxInput {
  readonly amount: IdrAmount;
  readonly type: TransactionType;
  readonly sourceApp: string;
  readonly sourcePackage: PackageName;
  readonly rawPayload: string | null;
  readonly category: TransactionCategory;
  readonly note?: string | null;
  readonly confirmed: boolean;
}

export interface UpdateTxPatch {
  readonly amount?: IdrAmount;
  readonly type?: TransactionType;
  readonly category?: TransactionCategory;
  readonly note?: string | null;
}

export type PendingAction =
  | {
      readonly kind: 'confirm';
      readonly targetDateMode?: 'today_quota' | 'original_date';
    }
  | { readonly kind: 'ignore' }
  | {
      readonly kind: 'edit_and_confirm';
      readonly amount: IdrAmount;
      readonly type?: TransactionType;
      readonly category?: TransactionCategory;
      readonly targetDateMode?: 'today_quota' | 'original_date';
    }
  | {
      readonly kind: 'undo';
      readonly previousBudgetDate?: LocalDate;
      readonly previousAmount?: IdrAmount;
      readonly previousType?: TransactionType;
      readonly previousCategory?: TransactionCategory;
    };

export interface DailySpendBucket {
  readonly date: LocalDate;
  readonly total: number;
  readonly count: number;
}

export interface HourlySpendBucket {
  readonly hour: LocalHour;
  readonly total: number;
  readonly count: number;
}

export interface CategorySpendBucket {
  readonly category: TransactionCategory;
  readonly total: number;
  readonly count: number;
  readonly percent: number;
}

export interface InsightsSummary {
  readonly windowDays: 7 | 30;
  readonly totalSpent: number;
  readonly dailyBuckets: readonly DailySpendBucket[];
  readonly hourlyBuckets: readonly HourlySpendBucket[];
  readonly categoryBuckets: readonly CategorySpendBucket[];
  readonly distinctExpenseDays: number;
  readonly canonicalPrePeakHour: LocalHour | null;
  readonly peakDay: DailySpendBucket | null;
  readonly peakHour: HourlySpendBucket | null;
}

export type BucketFilter =
  | { readonly kind: 'date'; readonly date: LocalDate }
  | { readonly kind: 'hour'; readonly hour: LocalHour; readonly windowDays: 7 | 30 }
  | {
      readonly kind: 'category';
      readonly category: TransactionCategory;
      readonly windowDays: 7 | 30;
    };

export interface PaginatedTransactions {
  readonly items: readonly LedgerTransaction[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface SyncMetadataPatch {
  readonly provider?: 'local_only' | 'google_drive' | null;
  readonly last_synced_at?: string | null;
  readonly remote_file_id?: string | null;
}

export interface BudgetLedger {
  getQuotaSnapshot(now?: Date): Promise<QuotaSnapshot>;
  setBaseQuota(amount: IdrAmount, now?: Date): Promise<QuotaSnapshot>;
  recordManualTransaction(
    input: ManualTxInput,
    now?: Date
  ): Promise<{
    readonly snapshot: QuotaSnapshot;
    readonly triggeredAlert: AlertThreshold | null;
    readonly transaction: LedgerTransaction;
  }>;
  insertCapturedNotification(
    capture: CapturedTxInput,
    now?: Date
  ): Promise<{
    readonly inserted: boolean;
    readonly transaction: LedgerTransaction | null;
    readonly triggeredAlert: AlertThreshold | null;
  }>;
  getPendingCaptures(): Promise<LedgerTransaction[]>;
  getTransactionById(id: TransactionId): Promise<LedgerTransaction | null>;
  resolvePendingCapture(
    id: TransactionId,
    action: PendingAction,
    now?: Date
  ): Promise<{
    readonly snapshot: QuotaSnapshot;
    readonly triggeredAlert: AlertThreshold | null;
  }>;
  updateTransaction(
    id: TransactionId,
    patch: UpdateTxPatch,
    now?: Date
  ): Promise<{ readonly snapshot: QuotaSnapshot; readonly pastDayWarning: boolean }>;
  deleteTransaction(
    id: TransactionId,
    now?: Date
  ): Promise<{ readonly snapshot: QuotaSnapshot; readonly pastDayWarning: boolean }>;
  resolveAskRollover(
    sourceDate: LocalDate,
    choice: 'save' | 'accumulate',
    now?: Date
  ): Promise<QuotaSnapshot>;
  getTodayTransactions(now?: Date): Promise<LedgerTransaction[]>;
  mutePackage(packageName: PackageName, now?: Date): Promise<void>;
  unmutePackage(packageName: PackageName): Promise<void>;
  getMutedPackages(): Promise<MutedPackage[]>;
  getSavingsSummary(): Promise<{
    readonly totalBalance: number;
    readonly entries: SavingsLedgerEntry[];
  }>;
  recordSavingsAdjustment(
    entryType: 'adjustment' | 'withdrawal',
    amount: SignedIdrDelta,
    now?: Date
  ): Promise<number>;
  getInsightsSummary(days: 7 | 30, now?: Date): Promise<InsightsSummary>;
  getHabitSummary(now?: Date): Promise<HabitSummary>;
  getTransactionsByBucket(
    filter: BucketFilter,
    page: number,
    pageSize?: number,
    now?: Date
  ): Promise<PaginatedTransactions>;
  getSettings(): Promise<AppSettings>;
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>;
  getSyncMetadata(): Promise<SyncMetadata>;
  updateSyncMetadata(patch: SyncMetadataPatch): Promise<SyncMetadata>;
  exportEncryptedBackup(
    passphrase: string,
    now?: Date
  ): Promise<{ readonly blob: Uint8Array; readonly snapshot: BackupSnapshotV1 }>;
  restoreEncryptedBackup(
    blob: Uint8Array,
    passphrase: string,
    now?: Date
  ): Promise<{
    readonly restored: BackupSnapshotV1;
    readonly preRestoreFallback: BackupSnapshotV1;
    readonly preRestoreEncryptedBlob: Uint8Array;
  }>;
  syncRemoteRules(
    manifestUrl: string,
    fetchFn?: FetchLike
  ): Promise<RuleSyncResult>;
}

interface DailyBudgetRow {
  readonly date: string;
  readonly base_allocation: number;
  readonly carryover_amount: number;
  readonly rollover_mode: 'save' | 'accumulate' | 'ask';
  readonly rollover_resolved: number;
}

interface TransactionRow {
  readonly id: string;
  readonly amount: number;
  readonly type: string;
  readonly source_app: string;
  readonly source_package: string | null;
  readonly raw_payload: string | null;
  readonly category: string;
  readonly note: string | null;
  readonly confirmed: number;
  readonly budget_date: string;
  readonly local_hour: number;
  readonly created_at_ms: number;
}

function generateId(): string {
  const webCrypto = globalThis.crypto;
  if (webCrypto && typeof webCrypto.randomUUID === 'function') {
    return webCrypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (webCrypto && typeof webCrypto.getRandomValues === 'function') {
    webCrypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function mapTransactionRow(row: TransactionRow): LedgerTransaction {
  const status: TransactionStatus =
    row.confirmed === 1 ? 'confirmed' : row.confirmed === 0 ? 'pending' : 'ignored';
  const type = TransactionTypeSchema.parse(row.type);
  const category = TransactionCategorySchema.safeParse(row.category).success
    ? (row.category as TransactionCategory)
    : 'lainnya';

  const base = {
    id: asTransactionId(row.id),
    amount: parseIdrAmount(row.amount),
    type,
    rawPayload: row.raw_payload,
    category,
    note: row.note,
    status,
    budgetDate: parseLocalDate(row.budget_date),
    localHour: parseLocalHour(row.local_hour),
    createdAtMs: row.created_at_ms,
  };

  if (row.source_package === null) {
    return {
      ...base,
      source: 'manual',
      sourceApp: 'MANUAL',
      sourcePackage: null,
    };
  }

  return {
    ...base,
    source: 'notification',
    sourceApp: row.source_app,
    sourcePackage: asPackageName(row.source_package),
  };
}

/** Creates the single deep BudgetLedger seam mediating all app reads and writes. */
export function createBudgetLedger(
  db: SqliteExecutor,
  cryptoBackend?: CryptoBackend
): BudgetLedger {
  const backupService = createBackupService(db, cryptoBackend);

  async function readSettingsTx(tx: SqliteExecutor): Promise<AppSettings> {
    const rows = await tx.getAll<{ key: string; value: string }>(
      'SELECT key, value FROM app_settings'
    );
    const kv: Record<string, string> = {};
    for (const row of rows) {
      kv[row.key] = row.value;
    }
    return parseAppSettingsKV(kv);
  }

  async function writeSettingsTx(
    tx: SqliteExecutor,
    settings: AppSettings
  ): Promise<void> {
    const entries = Object.entries(serializeAppSettingsKV(settings));
    for (const [key, value] of entries) {
      await tx.run(
        `INSERT INTO app_settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [key, value]
      );
    }
  }

  async function computeDateSpendTx(
    tx: SqliteExecutor,
    date: LocalDate
  ): Promise<number> {
    const row = await tx.getFirst<{ total: number }>(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM transactions
       WHERE budget_date = ? AND type = 'expense' AND confirmed = 1`,
      [date]
    );
    return row?.total ?? 0;
  }

  async function upsertBudgetRowTx(
    tx: SqliteExecutor,
    date: LocalDate,
    settings: AppSettings
  ): Promise<DailyBudgetRow> {
    await tx.run(
      `INSERT OR IGNORE INTO daily_budgets
         (date, base_allocation, carryover_amount, rollover_mode, rollover_resolved)
       VALUES (?, ?, 0, ?, 0)`,
      [date, settings.base_daily_allocation, settings.rollover_mode]
    );
    const row = await tx.getFirst<DailyBudgetRow>(
      `SELECT date, base_allocation, carryover_amount, rollover_mode, rollover_resolved
       FROM daily_budgets WHERE date = ?`,
      [date]
    );
    if (!row) {
      throw new Error(`Failed to upsert daily_budgets row for ${date}`);
    }
    return row;
  }

  async function ensureTodayAndRolloverTx(
    tx: SqliteExecutor,
    today: LocalDate,
    nowMs: number,
    settings: AppSettings
  ): Promise<{ budget: DailyBudgetRow; resolution: RolloverResolution }> {
    const futureRow = await tx.getFirst<{ date: string }>(
      'SELECT date FROM daily_budgets WHERE date > ? ORDER BY date DESC LIMIT 1',
      [today]
    );

    if (futureRow) {
      const fallback =
        (await tx.getFirst<DailyBudgetRow>(
          `SELECT date, base_allocation, carryover_amount, rollover_mode, rollover_resolved
           FROM daily_budgets WHERE date = ?`,
          [today]
        )) ??
        ({
          date: today,
          base_allocation: settings.base_daily_allocation,
          carryover_amount: 0,
          rollover_mode: settings.rollover_mode,
          rollover_resolved: 0,
        } satisfies DailyBudgetRow);

      return {
        budget: fallback,
        resolution: {
          kind: 'clock_skew',
          latestDate: parseLocalDate(futureRow.date),
        },
      };
    }

    let todayRow = await upsertBudgetRowTx(tx, today, settings);

    const latestUnresolved = await tx.getFirst<DailyBudgetRow>(
      `SELECT date, base_allocation, carryover_amount, rollover_mode, rollover_resolved
       FROM daily_budgets
       WHERE date < ? AND rollover_resolved = 0
       ORDER BY date DESC LIMIT 1`,
      [today]
    );

    if (!latestUnresolved) {
      return { budget: todayRow, resolution: { kind: 'none' } };
    }

    const prevDate = parseLocalDate(latestUnresolved.date);
    const prevSpent = await computeDateSpendTx(tx, prevDate);
    const leftover = Math.max(
      0,
      latestUnresolved.base_allocation +
        latestUnresolved.carryover_amount -
        prevSpent
    );

    // Older skipped days never generate artificial savings or carryover (ASM-04).
    await tx.run(
      'UPDATE daily_budgets SET rollover_resolved = 1 WHERE date < ?',
      [prevDate]
    );

    if (leftover === 0) {
      await tx.run(
        'UPDATE daily_budgets SET rollover_resolved = 1 WHERE date = ?',
        [prevDate]
      );
      return { budget: todayRow, resolution: { kind: 'none' } };
    }

    if (settings.rollover_mode === 'ask') {
      return {
        budget: todayRow,
        resolution: {
          kind: 'awaiting_ask',
          sourceDate: prevDate,
          leftover,
        },
      };
    }

    if (settings.rollover_mode === 'save') {
      await tx.run(
        `INSERT OR IGNORE INTO savings_ledger
           (id, source_date, entry_type, amount, created_at_ms)
         VALUES (?, ?, 'rollover', ?, ?)`,
        [generateId(), prevDate, leftover, nowMs]
      );
      await tx.run(
        'UPDATE daily_budgets SET rollover_resolved = 1 WHERE date = ?',
        [prevDate]
      );
      return {
        budget: todayRow,
        resolution: {
          kind: 'settled',
          sourceDate: prevDate,
          mode: 'save',
          leftover,
        },
      };
    }

    await tx.run(
      `UPDATE daily_budgets
       SET carryover_amount = carryover_amount + ?, rollover_mode = 'accumulate'
       WHERE date = ?`,
      [leftover, today]
    );
    await tx.run(
      'UPDATE daily_budgets SET rollover_resolved = 1 WHERE date = ?',
      [prevDate]
    );
    todayRow = await upsertBudgetRowTx(tx, today, settings);
    return {
      budget: todayRow,
      resolution: {
        kind: 'settled',
        sourceDate: prevDate,
        mode: 'accumulate',
        leftover,
      },
    };
  }

  async function buildSnapshotTx(
    tx: SqliteExecutor,
    today: LocalDate,
    budget: DailyBudgetRow,
    resolution: RolloverResolution
  ): Promise<QuotaSnapshot> {
    const spent = await computeDateSpendTx(tx, today);
    const metrics = computeQuotaMetrics(
      parseIdrAmount(budget.base_allocation),
      budget.carryover_amount,
      spent
    );
    return {
      date: today,
      ...metrics,
      rolloverMode: budget.rollover_mode,
      rolloverResolution: resolution,
    };
  }

  async function evaluateAlertLatchTx(
    tx: SqliteExecutor,
    today: LocalDate,
    snapshot: QuotaSnapshot,
    settings: AppSettings
  ): Promise<AlertThreshold | null> {
    let next20 = settings.last_alert_date_20;
    let next0 = settings.last_alert_date_0;
    let triggered: AlertThreshold | null = null;

    if (snapshot.remaining <= 0 && next0 !== today) {
      next0 = today;
      next20 = today;
      triggered = settings.alerts_enabled ? 'depleted_0' : null;
    } else if (
      snapshot.remaining > 0 &&
      snapshot.rawRemainingPercent <= 20 &&
      next20 !== today
    ) {
      next20 = today;
      triggered = settings.alerts_enabled ? 'low_20' : null;
    }

    if (
      next20 !== settings.last_alert_date_20 ||
      next0 !== settings.last_alert_date_0
    ) {
      await writeSettingsTx(tx, {
        ...settings,
        last_alert_date_20: next20,
        last_alert_date_0: next0,
      });
    }

    return triggered;
  }

  async function rearmAlertLatchesTx(
    tx: SqliteExecutor,
    today: LocalDate,
    snapshot: QuotaSnapshot,
    settings: AppSettings
  ): Promise<void> {
    let next20 = settings.last_alert_date_20;
    let next0 = settings.last_alert_date_0;

    if (snapshot.remaining > 0 && next0 === today) {
      next0 = null;
    }
    if (snapshot.rawRemainingPercent > 20 && next20 === today) {
      next20 = null;
    }

    if (
      next20 !== settings.last_alert_date_20 ||
      next0 !== settings.last_alert_date_0
    ) {
      await writeSettingsTx(tx, {
        ...settings,
        last_alert_date_20: next20,
        last_alert_date_0: next0,
      });
    }
  }

  return {
    async getQuotaSnapshot(now: Date = new Date()): Promise<QuotaSnapshot> {
      const today = toLocalDate(now);
      return db.withTransaction(async (tx) => {
        const settings = await readSettingsTx(tx);
        const { budget, resolution } = await ensureTodayAndRolloverTx(
          tx,
          today,
          now.getTime(),
          settings
        );
        return buildSnapshotTx(tx, today, budget, resolution);
      });
    },

    async setBaseQuota(
      amount: IdrAmount,
      now: Date = new Date()
    ): Promise<QuotaSnapshot> {
      const validAmount = parseIdrAmount(amount);
      const today = toLocalDate(now);
      return db.withTransaction(async (tx) => {
        const settings = await readSettingsTx(tx);
        const nextSettings: AppSettings = {
          ...settings,
          base_daily_allocation: validAmount,
          onboarding_completed: true,
        };
        await writeSettingsTx(tx, nextSettings);

        const { budget, resolution } = await ensureTodayAndRolloverTx(
          tx,
          today,
          now.getTime(),
          nextSettings
        );
        await tx.run(
          `INSERT INTO daily_budgets
             (date, base_allocation, carryover_amount, rollover_mode, rollover_resolved)
           VALUES (?, ?, 0, ?, 0)
           ON CONFLICT(date) DO UPDATE SET base_allocation = excluded.base_allocation`,
          [today, validAmount, nextSettings.rollover_mode]
        );
        const updatedBudget: DailyBudgetRow = {
          ...budget,
          base_allocation: validAmount,
        };
        const snapshot = await buildSnapshotTx(
          tx,
          today,
          updatedBudget,
          resolution
        );
        await rearmAlertLatchesTx(tx, today, snapshot, nextSettings);
        return snapshot;
      });
    },

    async recordManualTransaction(
      input: ManualTxInput,
      now: Date = new Date()
    ) {
      const validAmount = parseIdrAmount(input.amount);
      const validType = TransactionTypeSchema.parse(input.type);
      const validCategory = TransactionCategorySchema.parse(input.category);
      const today = toLocalDate(now);
      const localHour = toLocalHour(now);
      const createdAtMs = now.getTime();
      const id = asTransactionId(generateId());
      const trimmedNote = input.note?.trim() ? input.note.trim() : null;

      return db.withTransaction(async (tx) => {
        const settings = await readSettingsTx(tx);
        const { budget, resolution } = await ensureTodayAndRolloverTx(
          tx,
          today,
          createdAtMs,
          settings
        );

        await tx.run(
          `INSERT INTO transactions
             (id, amount, type, source_app, source_package, raw_payload, category, note, confirmed, budget_date, local_hour, created_at_ms)
           VALUES (?, ?, ?, 'MANUAL', NULL, NULL, ?, ?, 1, ?, ?, ?)`,
          [
            id,
            validAmount,
            validType,
            validCategory,
            trimmedNote,
            today,
            localHour,
            createdAtMs,
          ]
        );

        const row = await tx.getFirst<TransactionRow>(
          'SELECT * FROM transactions WHERE id = ?',
          [id]
        );
        if (!row) {
          throw new Error('Failed to load inserted manual transaction');
        }
        const snapshot = await buildSnapshotTx(tx, today, budget, resolution);
        const triggeredAlert =
          validType === 'expense'
            ? await evaluateAlertLatchTx(tx, today, snapshot, settings)
            : null;

        return {
          snapshot,
          triggeredAlert,
          transaction: mapTransactionRow(row),
        };
      });
    },

    async getTransactionById(
      id: TransactionId
    ): Promise<LedgerTransaction | null> {
      const row = await db.getFirst<TransactionRow>(
        'SELECT * FROM transactions WHERE id = ?',
        [id]
      );
      return row ? mapTransactionRow(row) : null;
    },

    async updateTransaction(
      id: TransactionId,
      patch: UpdateTxPatch,
      now: Date = new Date()
    ) {
      const today = toLocalDate(now);
      return db.withTransaction(async (tx) => {
        const existing = await tx.getFirst<TransactionRow>(
          'SELECT * FROM transactions WHERE id = ?',
          [id]
        );
        if (!existing) {
          throw new Error(`Transaction not found: ${id}`);
        }

        const nextAmount =
          patch.amount !== undefined
            ? parseIdrAmount(patch.amount)
            : existing.amount;
        const nextType =
          patch.type !== undefined
            ? TransactionTypeSchema.parse(patch.type)
            : existing.type;
        const nextCategory =
          patch.category !== undefined
            ? TransactionCategorySchema.parse(patch.category)
            : existing.category;
        const nextNote =
          patch.note !== undefined
            ? patch.note?.trim() || null
            : existing.note;

        await tx.run(
          `UPDATE transactions
           SET amount = ?, type = ?, category = ?, note = ?
           WHERE id = ?`,
          [nextAmount, nextType, nextCategory, nextNote, id]
        );

        const settings = await readSettingsTx(tx);
        const { budget, resolution } = await ensureTodayAndRolloverTx(
          tx,
          today,
          now.getTime(),
          settings
        );
        const snapshot = await buildSnapshotTx(tx, today, budget, resolution);
        const pastDayWarning = existing.budget_date !== today;

        if (!pastDayWarning) {
          await rearmAlertLatchesTx(tx, today, snapshot, settings);
        }

        return { snapshot, pastDayWarning };
      });
    },

    async deleteTransaction(id: TransactionId, now: Date = new Date()) {
      const today = toLocalDate(now);
      return db.withTransaction(async (tx) => {
        const existing = await tx.getFirst<TransactionRow>(
          'SELECT * FROM transactions WHERE id = ?',
          [id]
        );
        if (!existing) {
          throw new Error(`Transaction not found: ${id}`);
        }

        await tx.run('DELETE FROM transactions WHERE id = ?', [id]);

        const settings = await readSettingsTx(tx);
        const { budget, resolution } = await ensureTodayAndRolloverTx(
          tx,
          today,
          now.getTime(),
          settings
        );
        const snapshot = await buildSnapshotTx(tx, today, budget, resolution);
        const pastDayWarning = existing.budget_date !== today;

        if (!pastDayWarning) {
          await rearmAlertLatchesTx(tx, today, snapshot, settings);
        }

        return { snapshot, pastDayWarning };
      });
    },

    async resolveAskRollover(
      sourceDate: LocalDate,
      choice: 'save' | 'accumulate',
      now: Date = new Date()
    ): Promise<QuotaSnapshot> {
      const today = toLocalDate(now);
      const validSourceDate = parseLocalDate(sourceDate);

      return db.withTransaction(async (tx) => {
        const settings = await readSettingsTx(tx);
        let todayRow = await upsertBudgetRowTx(tx, today, settings);
        const sourceRow = await tx.getFirst<DailyBudgetRow>(
          `SELECT date, base_allocation, carryover_amount, rollover_mode, rollover_resolved
           FROM daily_budgets WHERE date = ?`,
          [validSourceDate]
        );

        if (!sourceRow || sourceRow.rollover_resolved === 1) {
          return buildSnapshotTx(tx, today, todayRow, { kind: 'none' });
        }

        const prevSpent = await computeDateSpendTx(tx, validSourceDate);
        const leftover = Math.max(
          0,
          sourceRow.base_allocation + sourceRow.carryover_amount - prevSpent
        );

        await tx.run(
          'UPDATE daily_budgets SET rollover_resolved = 1 WHERE date <= ?',
          [validSourceDate]
        );

        if (leftover === 0) {
          return buildSnapshotTx(tx, today, todayRow, { kind: 'none' });
        }

        if (choice === 'save') {
          await tx.run(
            `INSERT OR IGNORE INTO savings_ledger
               (id, source_date, entry_type, amount, created_at_ms)
             VALUES (?, ?, 'rollover', ?, ?)`,
            [generateId(), validSourceDate, leftover, now.getTime()]
          );
          return buildSnapshotTx(tx, today, todayRow, {
            kind: 'settled',
            sourceDate: validSourceDate,
            mode: 'save',
            leftover,
          });
        }

        await tx.run(
          `UPDATE daily_budgets
           SET carryover_amount = carryover_amount + ?
           WHERE date = ?`,
          [leftover, today]
        );
        todayRow = await upsertBudgetRowTx(tx, today, settings);
        const snapshot = await buildSnapshotTx(tx, today, todayRow, {
          kind: 'settled',
          sourceDate: validSourceDate,
          mode: 'accumulate',
          leftover,
        });
        await rearmAlertLatchesTx(tx, today, snapshot, settings);
        return snapshot;
      });
    },

    async getTodayTransactions(
      now: Date = new Date()
    ): Promise<LedgerTransaction[]> {
      const today = toLocalDate(now);
      const rows = await db.getAll<TransactionRow>(
        `SELECT * FROM transactions
         WHERE budget_date = ? AND confirmed = 1
         ORDER BY created_at_ms DESC`,
        [today]
      );
      return rows.map(mapTransactionRow);
    },

    async getSettings(): Promise<AppSettings> {
      return readSettingsTx(db);
    },

    async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
      return db.withTransaction(async (tx) => {
        const current = await readSettingsTx(tx);
        const candidate = {
          ...current,
          ...patch,
          base_daily_allocation:
            patch.base_daily_allocation !== undefined
              ? parseIdrAmount(patch.base_daily_allocation)
              : current.base_daily_allocation,
        };
        const merged = AppSettingsSchema.parse(candidate) as AppSettings;
        await writeSettingsTx(tx, merged);
        return readSettingsTx(tx);
      });
    },

    async insertCapturedNotification(
      capture: CapturedTxInput,
      now: Date = new Date()
    ) {
      const validAmount = parseIdrAmount(capture.amount);
      const validType = TransactionTypeSchema.parse(capture.type);
      const validCategory = TransactionCategorySchema.parse(capture.category);
      const today = toLocalDate(now);
      const localHour = toLocalHour(now);
      const createdAtMs = now.getTime();
      const id = asTransactionId(generateId());
      const trimmedNote = capture.note?.trim() ? capture.note.trim() : null;

      return db.withTransaction(async (tx) => {
        const muted = await tx.getFirst<{ package_name: string }>(
          'SELECT package_name FROM muted_packages WHERE package_name = ?',
          [capture.sourcePackage]
        );
        if (muted) {
          return { inserted: false, transaction: null, triggeredAlert: null };
        }

        const duplicate = await tx.getFirst<{ id: string }>(
          `SELECT id FROM transactions
           WHERE source_package = ? AND amount = ? AND ABS(created_at_ms - ?) <= 60000
           LIMIT 1`,
          [capture.sourcePackage, validAmount, createdAtMs]
        );
        if (duplicate) {
          return { inserted: false, transaction: null, triggeredAlert: null };
        }

        const settings = await readSettingsTx(tx);
        // Lazily create today's daily_budgets row without running full rollover from background capture.
        const todayBudget = await upsertBudgetRowTx(tx, today, settings);
        const storedPayload = settings.store_raw_payload
          ? capture.rawPayload
          : null;
        const confirmedInt = capture.confirmed ? 1 : 0;

        await tx.run(
          `INSERT INTO transactions
             (id, amount, type, source_app, source_package, raw_payload, category, note, confirmed, budget_date, local_hour, created_at_ms)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            validAmount,
            validType,
            capture.sourceApp,
            capture.sourcePackage,
            storedPayload,
            validCategory,
            trimmedNote,
            confirmedInt,
            today,
            localHour,
            createdAtMs,
          ]
        );

        const row = await tx.getFirst<TransactionRow>(
          'SELECT * FROM transactions WHERE id = ?',
          [id]
        );
        if (!row) {
          throw new Error('Failed to load inserted captured notification');
        }

        let triggeredAlert: AlertThreshold | null = null;
        if (confirmedInt === 1 && validType === 'expense') {
          const snapshot = await buildSnapshotTx(tx, today, todayBudget, {
            kind: 'none',
          });
          triggeredAlert = await evaluateAlertLatchTx(
            tx,
            today,
            snapshot,
            settings
          );
        }

        return {
          inserted: true,
          transaction: mapTransactionRow(row),
          triggeredAlert,
        };
      });
    },

    async getPendingCaptures(): Promise<LedgerTransaction[]> {
      const rows = await db.getAll<TransactionRow>(
        `SELECT * FROM transactions
         WHERE confirmed = 0
         ORDER BY created_at_ms DESC`
      );
      return rows.map(mapTransactionRow);
    },

    async resolvePendingCapture(
      id: TransactionId,
      action: PendingAction,
      now: Date = new Date()
    ): Promise<{
      readonly snapshot: QuotaSnapshot;
      readonly triggeredAlert: AlertThreshold | null;
    }> {
      const today = toLocalDate(now);
      return db.withTransaction(async (tx) => {
        const existing = await tx.getFirst<TransactionRow>(
          'SELECT * FROM transactions WHERE id = ?',
          [id]
        );
        if (!existing) {
          throw new Error(`Pending transaction not found: ${id}`);
        }

        const settings = await readSettingsTx(tx);
        const { budget, resolution } = await ensureTodayAndRolloverTx(
          tx,
          today,
          now.getTime(),
          settings
        );

        if (action.kind === 'confirm') {
          const targetDate =
            action.targetDateMode === 'today_quota'
              ? today
              : existing.budget_date;
          await tx.run(
            'UPDATE transactions SET confirmed = 1, budget_date = ? WHERE id = ?',
            [targetDate, id]
          );
          const snapshot = await buildSnapshotTx(tx, today, budget, resolution);
          const triggeredAlert =
            targetDate === today && existing.type === 'expense'
              ? await evaluateAlertLatchTx(tx, today, snapshot, settings)
              : null;
          return { snapshot, triggeredAlert };
        }

        if (action.kind === 'ignore') {
          await tx.run(
            'UPDATE transactions SET confirmed = -1 WHERE id = ?',
            [id]
          );
          const snapshot = await buildSnapshotTx(tx, today, budget, resolution);
          await rearmAlertLatchesTx(tx, today, snapshot, settings);
          return { snapshot, triggeredAlert: null };
        }

        if (action.kind === 'edit_and_confirm') {
          const validAmount = parseIdrAmount(action.amount);
          const nextType = action.type
            ? TransactionTypeSchema.parse(action.type)
            : existing.type;
          const nextCategory = action.category
            ? TransactionCategorySchema.parse(action.category)
            : existing.category;
          const targetDate =
            action.targetDateMode === 'today_quota'
              ? today
              : existing.budget_date;

          await tx.run(
            `UPDATE transactions
             SET amount = ?, type = ?, category = ?, confirmed = 1, budget_date = ?
             WHERE id = ?`,
            [validAmount, nextType, nextCategory, targetDate, id]
          );
          const snapshot = await buildSnapshotTx(tx, today, budget, resolution);
          let triggeredAlert: AlertThreshold | null = null;
          if (targetDate === today && nextType === 'expense') {
            triggeredAlert = await evaluateAlertLatchTx(
              tx,
              today,
              snapshot,
              settings
            );
          } else {
            await rearmAlertLatchesTx(tx, today, snapshot, settings);
          }
          return { snapshot, triggeredAlert };
        }

        const restoredDate = action.previousBudgetDate ?? existing.budget_date;
        const restoredAmount =
          action.previousAmount !== undefined
            ? parseIdrAmount(action.previousAmount)
            : existing.amount;
        const restoredType =
          action.previousType !== undefined
            ? TransactionTypeSchema.parse(action.previousType)
            : existing.type;
        const restoredCategory =
          action.previousCategory !== undefined
            ? TransactionCategorySchema.parse(action.previousCategory)
            : existing.category;
        await tx.run(
          `UPDATE transactions
           SET confirmed = 0, budget_date = ?, amount = ?, type = ?, category = ?
           WHERE id = ?`,
          [
            restoredDate,
            restoredAmount,
            restoredType,
            restoredCategory,
            id,
          ]
        );
        const snapshot = await buildSnapshotTx(tx, today, budget, resolution);
        await rearmAlertLatchesTx(tx, today, snapshot, settings);
        return { snapshot, triggeredAlert: null };
      });
    },

    async mutePackage(
      packageName: PackageName,
      now: Date = new Date()
    ): Promise<void> {
      const normalized = asPackageName(packageName);
      await db.run(
        `INSERT OR IGNORE INTO muted_packages (package_name, muted_at)
         VALUES (?, ?)`,
        [normalized, now.toISOString()]
      );
    },

    async unmutePackage(packageName: PackageName): Promise<void> {
      const normalized = asPackageName(packageName);
      await db.run('DELETE FROM muted_packages WHERE package_name = ?', [
        normalized,
      ]);
    },

    async getMutedPackages(): Promise<MutedPackage[]> {
      const rows = await db.getAll<{ package_name: string; muted_at: string }>(
        'SELECT package_name, muted_at FROM muted_packages ORDER BY muted_at DESC'
      );
      return rows.map((r) => ({
        package_name: asPackageName(r.package_name),
        muted_at: r.muted_at,
      }));
    },

    async getSavingsSummary() {
      const rows = await db.getAll<{
        id: string;
        source_date: string;
        entry_type: string;
        amount: number;
        created_at_ms: number;
      }>(
        'SELECT id, source_date, entry_type, amount, created_at_ms FROM savings_ledger ORDER BY created_at_ms DESC'
      );

      let totalBalance = 0;
      const entries: SavingsLedgerEntry[] = rows.map((r) => {
        totalBalance += r.amount;
        return {
          id: r.id,
          source_date: parseLocalDate(r.source_date),
          entry_type: SavingsEntryTypeSchema.parse(r.entry_type),
          amount: r.amount,
          created_at_ms: r.created_at_ms,
        };
      });

      return { totalBalance, entries };
    },

    async recordSavingsAdjustment(
      entryType: 'adjustment' | 'withdrawal',
      amount: SignedIdrDelta,
      now: Date = new Date()
    ): Promise<number> {
      const validDelta = parseSignedIdrDelta(amount);
      const validType =
        entryType === 'withdrawal' ? 'withdrawal' : 'adjustment';
      const normalizedAmount =
        validType === 'withdrawal' && validDelta > 0 ? -validDelta : validDelta;
      const today = toLocalDate(now);

      return db.withTransaction(async (tx) => {
        await tx.run(
          `INSERT INTO savings_ledger (id, source_date, entry_type, amount, created_at_ms)
           VALUES (?, ?, ?, ?, ?)`,
          [generateId(), today, validType, normalizedAmount, now.getTime()]
        );
        const totalRow = await tx.getFirst<{ total: number }>(
          'SELECT COALESCE(SUM(amount), 0) AS total FROM savings_ledger'
        );
        return totalRow?.total ?? 0;
      });
    },

    async getInsightsSummary(
      days: 7 | 30,
      now: Date = new Date()
    ): Promise<InsightsSummary> {
      const today = toLocalDate(now);
      const startDate = addDaysLocalDate(today, -(days - 1));
      const start30 = addDaysLocalDate(today, -29);

      const [dayRows, hourRows, categoryRows, distinctDaysRow, canonicalHourRow] =
        await Promise.all([
          db.getAll<{
            date: string;
            total: number;
            count: number;
          }>(
            `SELECT budget_date AS date, COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count
             FROM transactions
             WHERE budget_date >= ? AND budget_date <= ? AND confirmed = 1 AND type = 'expense'
             GROUP BY budget_date
             ORDER BY budget_date ASC`,
            [startDate, today]
          ),
          db.getAll<{
            hour: number;
            total: number;
            count: number;
          }>(
            `SELECT local_hour AS hour, COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count
             FROM transactions
             WHERE confirmed = 1 AND type = 'expense' AND budget_date >= ? AND budget_date <= ?
             GROUP BY local_hour
             ORDER BY local_hour ASC`,
            [startDate, today]
          ),
          db.getAll<{
            category: string;
            total: number;
            count: number;
          }>(
            `SELECT category, COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count
             FROM transactions
             WHERE budget_date >= ? AND budget_date <= ? AND confirmed = 1 AND type = 'expense'
             GROUP BY category`,
            [startDate, today]
          ),
          db.getFirst<{ cnt: number }>(
            `SELECT COUNT(DISTINCT budget_date) AS cnt
             FROM transactions
             WHERE confirmed = 1 AND type = 'expense'`
          ),
          db.getFirst<{ hour: number; total: number }>(
            `SELECT local_hour AS hour, COALESCE(SUM(amount), 0) AS total
             FROM transactions
             WHERE confirmed = 1 AND type = 'expense' AND budget_date >= ? AND budget_date <= ?
             GROUP BY local_hour
             ORDER BY total DESC, local_hour ASC
             LIMIT 1`,
            [start30, today]
          ),
        ]);

      const dailyBuckets: DailySpendBucket[] = dayRows.map((r) => ({
        date: parseLocalDate(r.date),
        total: r.total,
        count: r.count,
      }));

      const hourlyBuckets: HourlySpendBucket[] = hourRows.map((r) => ({
        hour: parseLocalHour(r.hour),
        total: r.total,
        count: r.count,
      }));

      let totalSpent = 0;
      let peakDay: DailySpendBucket | null = null;
      for (const bucket of dailyBuckets) {
        totalSpent += bucket.total;
        if (!peakDay || bucket.total > peakDay.total) {
          peakDay = bucket;
        }
      }

      let peakHour: HourlySpendBucket | null = null;
      for (const bucket of hourlyBuckets) {
        if (!peakHour || bucket.total > peakHour.total) {
          peakHour = bucket;
        }
      }

      const mergedCategory = new Map<
        TransactionCategory,
        { total: number; count: number }
      >();
      for (const r of categoryRows) {
        if (r.total <= 0) continue;
        const cat = TransactionCategorySchema.safeParse(r.category).success
          ? (r.category as TransactionCategory)
          : 'lainnya';
        const prev = mergedCategory.get(cat) ?? { total: 0, count: 0 };
        mergedCategory.set(cat, {
          total: prev.total + r.total,
          count: prev.count + r.count,
        });
      }
      const categoryBuckets: CategorySpendBucket[] = Array.from(
        mergedCategory.entries()
      )
        .sort((a, b) => b[1].total - a[1].total)
        .map(([category, agg]) => ({
          category,
          total: agg.total,
          count: agg.count,
          percent:
            totalSpent > 0 ? Math.round((agg.total / totalSpent) * 100) : 0,
        }));

      return {
        windowDays: days,
        totalSpent,
        dailyBuckets,
        hourlyBuckets,
        categoryBuckets,
        distinctExpenseDays: distinctDaysRow?.cnt ?? 0,
        canonicalPrePeakHour:
          canonicalHourRow && canonicalHourRow.total > 0
            ? parseLocalHour(canonicalHourRow.hour)
            : null,
        peakDay,
        peakHour,
      };
    },

    async getHabitSummary(now: Date = new Date()): Promise<HabitSummary> {
      const today = toLocalDate(now);
      const start14 = addDaysLocalDate(today, -13);
      const yesterday = addDaysLocalDate(today, -1);
      const todayStartMs = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        0,
        0,
        0,
        0
      ).getTime();

      const [budgetRows, spendRows, recentRollover] = await Promise.all([
        db.getAll<{
          date: string;
          base_allocation: number;
          carryover_amount: number;
        }>(
          `SELECT date, base_allocation, carryover_amount
           FROM daily_budgets
           WHERE date >= ? AND date <= ?`,
          [start14, today]
        ),
        db.getAll<{ date: string; total: number }>(
          `SELECT budget_date AS date, COALESCE(SUM(amount), 0) AS total
           FROM transactions
           WHERE budget_date >= ? AND budget_date <= ? AND confirmed = 1 AND type = 'expense'
           GROUP BY budget_date`,
          [start14, today]
        ),
        db.getFirst<{ source_date: string; amount: number }>(
          `SELECT source_date, amount
           FROM savings_ledger
           WHERE entry_type = 'rollover' AND amount > 0
             AND (source_date = ? OR created_at_ms >= ?)
           ORDER BY created_at_ms DESC
           LIMIT 1`,
          [yesterday, todayStartMs]
        ),
      ]);

      const budgetMap = new Map<string, number>();
      for (const row of budgetRows) {
        budgetMap.set(row.date, row.base_allocation + row.carryover_amount);
      }
      const spendMap = new Map<string, number>();
      let maxSpend14 = 0;
      for (const row of spendRows) {
        spendMap.set(row.date, row.total);
        if (row.total > maxSpend14) {
          maxSpend14 = row.total;
        }
      }

      const fiveDayStrip: DayStripItem[] = [-3, -2, -1, 0, 1].map((offset) => {
        const date = addDaysLocalDate(today, offset);
        const isToday = offset === 0;
        const isFuture = offset > 0;
        const effectiveAllocation = budgetMap.get(date) ?? null;
        const spent = spendMap.get(date) ?? 0;

        let status: DayStripItem['status'] = 'none';
        if (!isFuture && effectiveAllocation !== null) {
          status = spent > effectiveAllocation ? 'overbudget' : 'controlled';
        }

        return {
          date,
          isToday,
          isFuture,
          status,
          spent,
          effectiveAllocation,
        };
      });

      let trackedDaysLast7 = 0;
      let controlledDaysLast7 = 0;
      for (let offset = -6; offset <= 0; offset += 1) {
        const date = addDaysLocalDate(today, offset);
        const effectiveAllocation = budgetMap.get(date);
        if (effectiveAllocation !== undefined) {
          trackedDaysLast7 += 1;
          const spent = spendMap.get(date) ?? 0;
          if (spent <= effectiveAllocation) {
            controlledDaysLast7 += 1;
          }
        }
      }

      const pulse14Days: PulseDayDatum[] = [];
      for (let offset = -13; offset <= 0; offset += 1) {
        const date = addDaysLocalDate(today, offset);
        const spent = spendMap.get(date) ?? 0;
        const effectiveAllocation = budgetMap.get(date);
        let level: PulseDayDatum['level'] = 0;

        if (spent > 0) {
          if (effectiveAllocation && effectiveAllocation > 0) {
            const ratio = spent / effectiveAllocation;
            if (ratio <= 0.35) level = 1;
            else if (ratio <= 0.7) level = 2;
            else if (ratio <= 1.0) level = 3;
            else level = 4;
          } else if (maxSpend14 > 0) {
            const ratio = spent / maxSpend14;
            if (ratio <= 0.25) level = 1;
            else if (ratio <= 0.55) level = 2;
            else if (ratio <= 0.85) level = 3;
            else level = 4;
          } else {
            level = 1;
          }
        }

        pulse14Days.push({ date, spent, level });
      }

      return {
        fiveDayStrip,
        controlledDaysLast7,
        trackedDaysLast7,
        pulse14Days,
        recentSavedRollover: recentRollover
          ? {
              sourceDate: parseLocalDate(recentRollover.source_date),
              amount: recentRollover.amount,
            }
          : null,
      };
    },

    async getTransactionsByBucket(
      filter: BucketFilter,
      page: number,
      pageSize = 20,
      now: Date = new Date()
    ): Promise<PaginatedTransactions> {
      const safePage = Math.max(1, Math.trunc(page));
      const safeSize = Math.max(1, Math.min(100, Math.trunc(pageSize)));
      const offset = (safePage - 1) * safeSize;

      if (filter.kind === 'date') {
        const validDate = parseLocalDate(filter.date);
        const countRow = await db.getFirst<{ cnt: number }>(
          `SELECT COUNT(*) AS cnt FROM transactions
           WHERE budget_date = ? AND confirmed = 1 AND type = 'expense'`,
          [validDate]
        );
        const rows = await db.getAll<TransactionRow>(
          `SELECT * FROM transactions
           WHERE budget_date = ? AND confirmed = 1 AND type = 'expense'
           ORDER BY created_at_ms DESC
           LIMIT ? OFFSET ?`,
          [validDate, safeSize, offset]
        );
        return {
          items: rows.map(mapTransactionRow),
          totalCount: countRow?.cnt ?? 0,
          page: safePage,
          pageSize: safeSize,
        };
      }

      const today = toLocalDate(now);
      const startDate = addDaysLocalDate(today, -(filter.windowDays - 1));

      if (filter.kind === 'category') {
        const validCat = TransactionCategorySchema.parse(filter.category);
        const countRow = await db.getFirst<{ cnt: number }>(
          `SELECT COUNT(*) AS cnt FROM transactions
           WHERE budget_date >= ? AND budget_date <= ? AND confirmed = 1 AND type = 'expense' AND category = ?`,
          [startDate, today, validCat]
        );
        const rows = await db.getAll<TransactionRow>(
          `SELECT * FROM transactions
           WHERE budget_date >= ? AND budget_date <= ? AND confirmed = 1 AND type = 'expense' AND category = ?
           ORDER BY created_at_ms DESC
           LIMIT ? OFFSET ?`,
          [startDate, today, validCat, safeSize, offset]
        );
        return {
          items: rows.map(mapTransactionRow),
          totalCount: countRow?.cnt ?? 0,
          page: safePage,
          pageSize: safeSize,
        };
      }

      const validHour = parseLocalHour(filter.hour);

      const countRow = await db.getFirst<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM transactions
         WHERE confirmed = 1 AND type = 'expense' AND local_hour = ? AND budget_date >= ? AND budget_date <= ?`,
        [validHour, startDate, today]
      );
      const rows = await db.getAll<TransactionRow>(
        `SELECT * FROM transactions
         WHERE confirmed = 1 AND type = 'expense' AND local_hour = ? AND budget_date >= ? AND budget_date <= ?
         ORDER BY created_at_ms DESC
         LIMIT ? OFFSET ?`,
        [validHour, startDate, today, safeSize, offset]
      );

      return {
        items: rows.map(mapTransactionRow),
        totalCount: countRow?.cnt ?? 0,
        page: safePage,
        pageSize: safeSize,
      };
    },

    async getSyncMetadata(): Promise<SyncMetadata> {
      const row = await db.getFirst<SyncMetadata>(
        'SELECT id, provider, last_synced_at, remote_file_id, schema_version FROM sync_metadata WHERE id = 1'
      );
      return (
        row ?? {
          id: 1,
          provider: 'local_only',
          last_synced_at: null,
          remote_file_id: null,
          schema_version: SCHEMA_VERSION,
        }
      );
    },

    async updateSyncMetadata(patch: SyncMetadataPatch): Promise<SyncMetadata> {
      return db.withTransaction(async (tx) => {
        const current = await tx.getFirst<SyncMetadata>(
          'SELECT id, provider, last_synced_at, remote_file_id, schema_version FROM sync_metadata WHERE id = 1'
        );
        const nextProvider =
          patch.provider !== undefined
            ? patch.provider
            : current?.provider ?? 'local_only';
        const nextLastSynced =
          patch.last_synced_at !== undefined
            ? patch.last_synced_at
            : current?.last_synced_at ?? null;
        const nextRemoteFileId =
          patch.remote_file_id !== undefined
            ? patch.remote_file_id
            : current?.remote_file_id ?? null;

        await tx.run(
          `INSERT INTO sync_metadata
             (id, provider, last_synced_at, remote_file_id, schema_version)
           VALUES (1, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             provider = excluded.provider,
             last_synced_at = excluded.last_synced_at,
             remote_file_id = excluded.remote_file_id,
             schema_version = excluded.schema_version`,
          [nextProvider, nextLastSynced, nextRemoteFileId, SCHEMA_VERSION]
        );
        const updated = await tx.getFirst<SyncMetadata>(
          'SELECT id, provider, last_synced_at, remote_file_id, schema_version FROM sync_metadata WHERE id = 1'
        );
        if (!updated) {
          throw new Error('Failed to load updated sync_metadata row');
        }
        return updated;
      });
    },

    async exportEncryptedBackup(passphrase: string, now: Date = new Date()) {
      return backupService.exportEncrypted(passphrase, now);
    },

    async restoreEncryptedBackup(
      blob: Uint8Array,
      passphrase: string,
      now: Date = new Date()
    ) {
      return backupService.restoreEncrypted(blob, passphrase, now);
    },

    async syncRemoteRules(
      manifestUrl: string,
      fetchFn: FetchLike = globalThis.fetch.bind(globalThis)
    ): Promise<RuleSyncResult> {
      const etagRow = await db.getFirst<{ value: string }>(
        "SELECT value FROM app_settings WHERE key = 'rules_etag'"
      );
      const result = await syncRulesFromRemote(
        fetchFn,
        db,
        manifestUrl,
        etagRow?.value ?? null,
        cryptoBackend
      );
      if (result.status === 'updated' && result.etag) {
        await db.run(
          `INSERT INTO app_settings (key, value) VALUES ('rules_etag', ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
          [result.etag]
        );
      }
      return result;
    },
  };
}
