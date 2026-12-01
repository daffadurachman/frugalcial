import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import type { SqlBindValue, SqliteExecutor, SqlRunResult } from './sqlitePort';
import { ANDROID_CONNECTION_PRAGMAS } from './schema';

const DB_NAME = 'frugalcial_v1.db';

/** Production expo-sqlite adapter supporting Android WAL and Web OPFS WASM. */
export async function openExpoSqliteExecutor(
  dbName: string = DB_NAME
): Promise<SqliteExecutor> {
  const db = await SQLite.openDatabaseAsync(dbName);

  if (Platform.OS !== 'web') {
    await db.execAsync(ANDROID_CONNECTION_PRAGMAS);
  } else {
    await db.execAsync('PRAGMA foreign_keys = ON;');
  }

  let txTail: Promise<unknown> = Promise.resolve();
  let insideTransaction = false;

  const executor: SqliteExecutor = {
    async exec(sql: string): Promise<void> {
      await db.execAsync(sql);
    },

    async run(
      sql: string,
      params: readonly SqlBindValue[] = []
    ): Promise<SqlRunResult> {
      const result = await db.runAsync(sql, [...params]);
      return {
        changes: result.changes,
        lastInsertRowId: result.lastInsertRowId,
      };
    },

    async getFirst<T>(
      sql: string,
      params: readonly SqlBindValue[] = []
    ): Promise<T | null> {
      return db.getFirstAsync<T>(sql, [...params]);
    },

    async getAll<T>(
      sql: string,
      params: readonly SqlBindValue[] = []
    ): Promise<T[]> {
      return db.getAllAsync<T>(sql, [...params]);
    },

    async withTransaction<T>(fn: () => Promise<T>): Promise<T> {
      if (insideTransaction) {
        return fn();
      }
      const next = txTail.then(async () => {
        insideTransaction = true;
        await db.execAsync('BEGIN IMMEDIATE');
        try {
          const out = await fn();
          await db.execAsync('COMMIT');
          return out;
        } catch (err) {
          try {
            await db.execAsync('ROLLBACK');
          } catch {
            // Ignore rollback errors after failed commit/statement.
          }
          throw err;
        } finally {
          insideTransaction = false;
        }
      });
      txTail = next.then(
        () => undefined,
        () => undefined
      );
      return next;
    },

    async close(): Promise<void> {
      await db.closeAsync();
    },
  };

  return executor;
}
