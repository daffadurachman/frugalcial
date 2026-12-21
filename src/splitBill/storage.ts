import type { SqliteExecutor } from '../db/sqlitePort';
import {
  CompletedSplitBillSessionSchema,
  SplitBillDraftSchema,
} from './schemas';
import type { CompletedSplitBillSession, SplitBillDraft } from './types';

export const SPLIT_BILL_DB_NAME = 'frugalcial_split_bill_v1.db';
const ACTIVE_DRAFT_KEY = 'active_draft';
const WEB_STORAGE_KEY = 'frugalcial_split_bill_store_v1';

export const SPLIT_BILL_DDL = `
CREATE TABLE IF NOT EXISTS split_bill_draft (
  id TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  updated_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS split_bill_history (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  local_date TEXT NOT NULL,
  participant_count INTEGER NOT NULL CHECK(participant_count >= 2),
  transaction_count INTEGER NOT NULL CHECK(transaction_count >= 1),
  total_amount INTEGER NOT NULL CHECK(total_amount > 0),
  completed_at_ms INTEGER NOT NULL,
  payload_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_split_history_completed
  ON split_bill_history(completed_at_ms DESC);
`.trim();

export interface SplitBillStore {
  loadState(): Promise<{
    readonly draft: SplitBillDraft;
    readonly history: readonly CompletedSplitBillSession[];
  }>;
  saveDraft(draft: SplitBillDraft): Promise<void>;
  saveCompletedAndResetDraft(
    completed: CompletedSplitBillSession,
    nextDraft: SplitBillDraft
  ): Promise<void>;
  deleteHistorySession(id: string): Promise<void>;
}

/** Generates a collision-resistant local identifier without external dependencies. */
export function createLocalId(prefix: string): string {
  const webCrypto = globalThis.crypto;
  if (webCrypto && typeof webCrypto.randomUUID === 'function') {
    return `${prefix}_${webCrypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/** Creates a blank active Split Bill draft session. */
export function createEmptyDraft(now: Date = new Date()): SplitBillDraft {
  const nowMs = now.getTime();
  return {
    id: createLocalId('sb_sess'),
    name: '',
    participants: [],
    transactions: [],
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
}

/** Runs idempotent DDL setup for the isolated Split Bill SQLite database. */
export async function migrateSplitBillDatabase(
  db: SqliteExecutor,
  enableWal: boolean = false
): Promise<void> {
  if (enableWal) {
    await db.exec(
      'PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;'
    );
  } else {
    await db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  }
  await db.exec(SPLIT_BILL_DDL);
}

/** SQLite-backed isolated Split Bill persistence store. */
export function createSqliteSplitBillStore(db: SqliteExecutor): SplitBillStore {
  return {
    async loadState() {
      const draftRow = await db.getFirst<{ payload_json: string }>(
        'SELECT payload_json FROM split_bill_draft WHERE id = ?',
        [ACTIVE_DRAFT_KEY]
      );
      let draft: SplitBillDraft;
      if (draftRow) {
        try {
          draft = SplitBillDraftSchema.parse(JSON.parse(draftRow.payload_json));
        } catch {
          draft = createEmptyDraft();
        }
      } else {
        draft = createEmptyDraft();
      }

      const historyRows = await db.getAll<{ payload_json: string }>(
        'SELECT payload_json FROM split_bill_history ORDER BY completed_at_ms DESC'
      );
      const history: CompletedSplitBillSession[] = [];
      for (const row of historyRows) {
        try {
          history.push(
            CompletedSplitBillSessionSchema.parse(JSON.parse(row.payload_json))
          );
        } catch {
          // Skip malformed legacy rows without crashing the screen.
        }
      }

      return { draft, history };
    },

    async saveDraft(draft: SplitBillDraft) {
      const validated = SplitBillDraftSchema.parse(draft);
      await db.run(
        `INSERT INTO split_bill_draft (id, payload_json, updated_at_ms)
         VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           payload_json = excluded.payload_json,
           updated_at_ms = excluded.updated_at_ms`,
        [ACTIVE_DRAFT_KEY, JSON.stringify(validated), validated.updatedAtMs]
      );
    },

    async saveCompletedAndResetDraft(
      completed: CompletedSplitBillSession,
      nextDraft: SplitBillDraft
    ) {
      const validatedCompleted = CompletedSplitBillSessionSchema.parse(completed);
      const validatedNextDraft = SplitBillDraftSchema.parse(nextDraft);

      await db.withTransaction(async (tx) => {
        await tx.run(
          `INSERT INTO split_bill_history (
            id, name, local_date, participant_count, transaction_count, total_amount, completed_at_ms, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            local_date = excluded.local_date,
            participant_count = excluded.participant_count,
            transaction_count = excluded.transaction_count,
            total_amount = excluded.total_amount,
            completed_at_ms = excluded.completed_at_ms,
            payload_json = excluded.payload_json`,
          [
            validatedCompleted.id,
            validatedCompleted.name,
            validatedCompleted.localDate,
            validatedCompleted.participants.length,
            validatedCompleted.transactions.length,
            validatedCompleted.settlement.totalAmount,
            validatedCompleted.completedAtMs,
            JSON.stringify(validatedCompleted),
          ]
        );

        await tx.run(
          `INSERT INTO split_bill_draft (id, payload_json, updated_at_ms)
           VALUES (?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             payload_json = excluded.payload_json,
             updated_at_ms = excluded.updated_at_ms`,
          [
            ACTIVE_DRAFT_KEY,
            JSON.stringify(validatedNextDraft),
            validatedNextDraft.updatedAtMs,
          ]
        );
      });
    },

    async deleteHistorySession(id: string) {
      await db.run('DELETE FROM split_bill_history WHERE id = ?', [id]);
    },
  };
}

interface WebPersistedPayload {
  draft: SplitBillDraft;
  history: CompletedSplitBillSession[];
}

/** Web localStorage fallback used only when OPFS SQLite is unavailable in the browser context. */
export function createWebLocalStorageSplitBillStore(): SplitBillStore {
  let memoryState: WebPersistedPayload = {
    draft: createEmptyDraft(),
    history: [],
  };

  function readRaw(): WebPersistedPayload {
    if (typeof globalThis.localStorage !== 'undefined') {
      try {
        const raw = globalThis.localStorage.getItem(WEB_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<WebPersistedPayload>;
          const draft = parsed.draft
            ? SplitBillDraftSchema.parse(parsed.draft)
            : createEmptyDraft();
          const history: CompletedSplitBillSession[] = [];
          if (Array.isArray(parsed.history)) {
            for (const item of parsed.history) {
              try {
                history.push(CompletedSplitBillSessionSchema.parse(item));
              } catch {
                // Skip invalid entry.
              }
            }
          }
          memoryState = { draft, history };
          return memoryState;
        }
      } catch {
        // Fallback to memoryState.
      }
    }
    return memoryState;
  }

  function writeRaw(next: WebPersistedPayload): void {
    memoryState = next;
    if (typeof globalThis.localStorage !== 'undefined') {
      try {
        globalThis.localStorage.setItem(WEB_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors in restricted/private mode.
      }
    }
  }

  return {
    async loadState() {
      return readRaw();
    },
    async saveDraft(draft: SplitBillDraft) {
      const current = readRaw();
      writeRaw({
        draft: SplitBillDraftSchema.parse(draft),
        history: current.history,
      });
    },
    async saveCompletedAndResetDraft(
      completed: CompletedSplitBillSession,
      nextDraft: SplitBillDraft
    ) {
      const current = readRaw();
      const validCompleted = CompletedSplitBillSessionSchema.parse(completed);
      const filtered = current.history.filter((h) => h.id !== validCompleted.id);
      writeRaw({
        draft: SplitBillDraftSchema.parse(nextDraft),
        history: [validCompleted, ...filtered],
      });
    },
    async deleteHistorySession(id: string) {
      const current = readRaw();
      writeRaw({
        draft: current.draft,
        history: current.history.filter((h) => h.id !== id),
      });
    },
  };
}
