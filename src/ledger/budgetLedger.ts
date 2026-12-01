import type { SqliteExecutor } from '../db/sqlitePort';
import {
  parseLocalDate,
  parseLocalHour,
  toLocalDate,
  toLocalHour,
} from '../domain/dates';
import { parseIdrAmount } from '../domain/idr';
import {
  parseAppSettingsKV,
  serializeAppSettingsKV,
  TransactionCategorySchema,
  TransactionTypeSchema,
} from '../domain/schemas';
import {
  asPackageName,
  asTransactionId,
  type AlertThreshold,
  type AppSettings,
  type IdrAmount,
  type LedgerTransaction,
  type LocalDate,
  type QuotaSnapshot,
  type RolloverResolution,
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

export interface UpdateTxPatch {
  readonly amount?: IdrAmount;
  readonly type?: TransactionType;
  readonly category?: TransactionCategory;
  readonly note?: string | null;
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
  getSettings(): Promise<AppSettings>;
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>;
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
export function createBudgetLedger(db: SqliteExecutor): BudgetLedger {
  async function readSettingsTx(): Promise<AppSettings> {
    const rows = await db.getAll<{ key: string; value: string }>(
      'SELECT key, value FROM app_settings'
    );
    const kv: Record<string, string> = {};
    for (const row of rows) {
      kv[row.key] = row.value;
    }
    return parseAppSettingsKV(kv);
  }

  async function writeSettingsTx(settings: AppSettings): Promise<void> {
    const entries = Object.entries(serializeAppSettingsKV(settings));
    for (const [key, value] of entries) {
      await db.run(
        `INSERT INTO app_settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [key, value]
      );
    }
  }

  async function computeDateSpendTx(date: LocalDate): Promise<number> {
    const row = await db.getFirst<{ total: number }>(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM transactions
       WHERE budget_date = ? AND type = 'expense' AND confirmed = 1`,
      [date]
    );
    return row?.total ?? 0;
  }

  async function upsertBudgetRowTx(
    date: LocalDate,
    settings: AppSettings
  ): Promise<DailyBudgetRow> {
    await db.run(
      `INSERT OR IGNORE INTO daily_budgets
         (date, base_allocation, carryover_amount, rollover_mode, rollover_resolved)
       VALUES (?, ?, 0, ?, 0)`,
      [date, settings.base_daily_allocation, settings.rollover_mode]
    );
    const row = await db.getFirst<DailyBudgetRow>(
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
    today: LocalDate,
    nowMs: number,
    settings: AppSettings
  ): Promise<{ budget: DailyBudgetRow; resolution: RolloverResolution }> {
    const futureRow = await db.getFirst<{ date: string }>(
      'SELECT date FROM daily_budgets WHERE date > ? ORDER BY date DESC LIMIT 1',
      [today]
    );

    if (futureRow) {
      const fallback =
        (await db.getFirst<DailyBudgetRow>(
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

    let todayRow = await upsertBudgetRowTx(today, settings);

    const latestUnresolved = await db.getFirst<DailyBudgetRow>(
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
    const prevSpent = await computeDateSpendTx(prevDate);
    const leftover = Math.max(
      0,
      latestUnresolved.base_allocation +
        latestUnresolved.carryover_amount -
        prevSpent
    );

    // Older skipped days never generate artificial savings or carryover (ASM-04).
    await db.run(
      'UPDATE daily_budgets SET rollover_resolved = 1 WHERE date < ?',
      [prevDate]
    );

    if (leftover === 0) {
      await db.run(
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
      await db.run(
        `INSERT OR IGNORE INTO savings_ledger
           (id, source_date, entry_type, amount, created_at_ms)
         VALUES (?, ?, 'rollover', ?, ?)`,
        [generateId(), prevDate, leftover, nowMs]
      );
      await db.run(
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

    await db.run(
      `UPDATE daily_budgets
       SET carryover_amount = carryover_amount + ?, rollover_mode = 'accumulate'
       WHERE date = ?`,
      [leftover, today]
    );
    await db.run(
      'UPDATE daily_budgets SET rollover_resolved = 1 WHERE date = ?',
      [prevDate]
    );
    todayRow = await upsertBudgetRowTx(today, settings);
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
    today: LocalDate,
    budget: DailyBudgetRow,
    resolution: RolloverResolution
  ): Promise<QuotaSnapshot> {
    const spent = await computeDateSpendTx(today);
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
      await writeSettingsTx({
        ...settings,
        last_alert_date_20: next20,
        last_alert_date_0: next0,
      });
    }

    return triggered;
  }

  async function rearmAlertLatchesTx(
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
      await writeSettingsTx({
        ...settings,
        last_alert_date_20: next20,
        last_alert_date_0: next0,
      });
    }
  }

  return {
    async getQuotaSnapshot(now: Date = new Date()): Promise<QuotaSnapshot> {
      const today = toLocalDate(now);
      return db.withTransaction(async () => {
        const settings = await readSettingsTx();
        const { budget, resolution } = await ensureTodayAndRolloverTx(
          today,
          now.getTime(),
          settings
        );
        return buildSnapshotTx(today, budget, resolution);
      });
    },

    async setBaseQuota(
      amount: IdrAmount,
      now: Date = new Date()
    ): Promise<QuotaSnapshot> {
      const validAmount = parseIdrAmount(amount);
      const today = toLocalDate(now);
      return db.withTransaction(async () => {
        const settings = await readSettingsTx();
        const nextSettings: AppSettings = {
          ...settings,
          base_daily_allocation: validAmount,
        };
        await writeSettingsTx(nextSettings);

        const { budget, resolution } = await ensureTodayAndRolloverTx(
          today,
          now.getTime(),
          nextSettings
        );
        await db.run(
          'UPDATE daily_budgets SET base_allocation = ? WHERE date = ?',
          [validAmount, today]
        );
        const updatedBudget: DailyBudgetRow = {
          ...budget,
          base_allocation: validAmount,
        };
        const snapshot = await buildSnapshotTx(today, updatedBudget, resolution);
        await rearmAlertLatchesTx(today, snapshot, nextSettings);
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

      return db.withTransaction(async () => {
        const settings = await readSettingsTx();
        const { budget, resolution } = await ensureTodayAndRolloverTx(
          today,
          createdAtMs,
          settings
        );

        await db.run(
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

        const row = await db.getFirst<TransactionRow>(
          'SELECT * FROM transactions WHERE id = ?',
          [id]
        );
        if (!row) {
          throw new Error('Failed to load inserted manual transaction');
        }
        const snapshot = await buildSnapshotTx(today, budget, resolution);
        const triggeredAlert =
          validType === 'expense'
            ? await evaluateAlertLatchTx(today, snapshot, settings)
            : null;

        return {
          snapshot,
          triggeredAlert,
          transaction: mapTransactionRow(row),
        };
      });
    },

    async updateTransaction(
      id: TransactionId,
      patch: UpdateTxPatch,
      now: Date = new Date()
    ) {
      const today = toLocalDate(now);
      return db.withTransaction(async () => {
        const existing = await db.getFirst<TransactionRow>(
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

        await db.run(
          `UPDATE transactions
           SET amount = ?, type = ?, category = ?, note = ?
           WHERE id = ?`,
          [nextAmount, nextType, nextCategory, nextNote, id]
        );

        const settings = await readSettingsTx();
        const { budget, resolution } = await ensureTodayAndRolloverTx(
          today,
          now.getTime(),
          settings
        );
        const snapshot = await buildSnapshotTx(today, budget, resolution);
        const pastDayWarning = existing.budget_date !== today;

        if (!pastDayWarning) {
          await rearmAlertLatchesTx(today, snapshot, settings);
        }

        return { snapshot, pastDayWarning };
      });
    },

    async deleteTransaction(id: TransactionId, now: Date = new Date()) {
      const today = toLocalDate(now);
      return db.withTransaction(async () => {
        const existing = await db.getFirst<TransactionRow>(
          'SELECT * FROM transactions WHERE id = ?',
          [id]
        );
        if (!existing) {
          throw new Error(`Transaction not found: ${id}`);
        }

        await db.run('DELETE FROM transactions WHERE id = ?', [id]);

        const settings = await readSettingsTx();
        const { budget, resolution } = await ensureTodayAndRolloverTx(
          today,
          now.getTime(),
          settings
        );
        const snapshot = await buildSnapshotTx(today, budget, resolution);
        const pastDayWarning = existing.budget_date !== today;

        if (!pastDayWarning) {
          await rearmAlertLatchesTx(today, snapshot, settings);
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

      return db.withTransaction(async () => {
        const settings = await readSettingsTx();
        let todayRow = await upsertBudgetRowTx(today, settings);
        const sourceRow = await db.getFirst<DailyBudgetRow>(
          `SELECT date, base_allocation, carryover_amount, rollover_mode, rollover_resolved
           FROM daily_budgets WHERE date = ?`,
          [validSourceDate]
        );

        if (!sourceRow || sourceRow.rollover_resolved === 1) {
          return buildSnapshotTx(today, todayRow, { kind: 'none' });
        }

        const prevSpent = await computeDateSpendTx(validSourceDate);
        const leftover = Math.max(
          0,
          sourceRow.base_allocation + sourceRow.carryover_amount - prevSpent
        );

        await db.run(
          'UPDATE daily_budgets SET rollover_resolved = 1 WHERE date <= ?',
          [validSourceDate]
        );

        if (leftover === 0) {
          return buildSnapshotTx(today, todayRow, { kind: 'none' });
        }

        if (choice === 'save') {
          await db.run(
            `INSERT OR IGNORE INTO savings_ledger
               (id, source_date, entry_type, amount, created_at_ms)
             VALUES (?, ?, 'rollover', ?, ?)`,
            [generateId(), validSourceDate, leftover, now.getTime()]
          );
          return buildSnapshotTx(today, todayRow, {
            kind: 'settled',
            sourceDate: validSourceDate,
            mode: 'save',
            leftover,
          });
        }

        await db.run(
          `UPDATE daily_budgets
           SET carryover_amount = carryover_amount + ?
           WHERE date = ?`,
          [leftover, today]
        );
        todayRow = await upsertBudgetRowTx(today, settings);
        return buildSnapshotTx(today, todayRow, {
          kind: 'settled',
          sourceDate: validSourceDate,
          mode: 'accumulate',
          leftover,
        });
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
      return readSettingsTx();
    },

    async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
      return db.withTransaction(async () => {
        const current = await readSettingsTx();
        const merged: AppSettings = {
          ...current,
          ...patch,
          base_daily_allocation:
            patch.base_daily_allocation !== undefined
              ? parseIdrAmount(patch.base_daily_allocation)
              : current.base_daily_allocation,
        };
        await writeSettingsTx(merged);
        return readSettingsTx();
      });
    },
  };
}
