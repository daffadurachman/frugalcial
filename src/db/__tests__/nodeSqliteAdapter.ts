import { DatabaseSync } from 'node:sqlite';
import type { SqlBindValue, SqliteExecutor, SqlRunResult } from '../sqlitePort';

/** Real SQLite 3.46.1 test stand-in powered by Node's built-in node:sqlite. */
export function createNodeSqliteExecutor(path = ':memory:'): SqliteExecutor {
  const db = new DatabaseSync(path);
  let insideTransaction = false;

  return {
    async exec(sql: string): Promise<void> {
      db.exec(sql);
    },

    async run(
      sql: string,
      params: readonly SqlBindValue[] = []
    ): Promise<SqlRunResult> {
      const stmt = db.prepare(sql);
      const result = stmt.run(...params);
      return {
        changes: Number(result.changes),
        lastInsertRowId: Number(result.lastInsertRowid),
      };
    },

    async getFirst<T>(
      sql: string,
      params: readonly SqlBindValue[] = []
    ): Promise<T | null> {
      const stmt = db.prepare(sql);
      const row = stmt.get(...params);
      return (row as T | undefined) ?? null;
    },

    async getAll<T>(
      sql: string,
      params: readonly SqlBindValue[] = []
    ): Promise<T[]> {
      const stmt = db.prepare(sql);
      return stmt.all(...params) as T[];
    },

    async withTransaction<T>(fn: () => Promise<T>): Promise<T> {
      if (insideTransaction) {
        return fn();
      }
      insideTransaction = true;
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn();
        db.exec('COMMIT');
        return result;
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // Ignore rollback errors if statement already aborted transaction.
        }
        throw err;
      } finally {
        insideTransaction = false;
      }
    },

    async close(): Promise<void> {
      db.close();
    },
  };
}
