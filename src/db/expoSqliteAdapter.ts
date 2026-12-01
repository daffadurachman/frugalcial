import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import {
  createSerializedSqliteExecutor,
  type SqlBindValue,
  type SqliteExecutor,
  type SqlRunResult,
} from './sqlitePort';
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
    await db.execAsync('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  }

  return createSerializedSqliteExecutor({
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

    async close(): Promise<void> {
      await db.closeAsync();
    },
  });
}
