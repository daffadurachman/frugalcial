export type SqlBindValue = string | number | null;

export interface SqlRunResult {
  readonly changes: number;
  readonly lastInsertRowId: number;
}

/** Raw non-serialized SQLite driver wrapped by {@link createSerializedSqliteExecutor}. */
export interface RawSqliteDriver {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlBindValue[]): Promise<SqlRunResult>;
  getFirst<T>(sql: string, params?: readonly SqlBindValue[]): Promise<T | null>;
  getAll<T>(sql: string, params?: readonly SqlBindValue[]): Promise<T[]>;
  close?(): Promise<void>;
}

/** Minimal SQLite seam satisfied by expo-sqlite (prod) and node:sqlite (tests). */
export interface SqliteExecutor {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlBindValue[]): Promise<SqlRunResult>;
  getFirst<T>(sql: string, params?: readonly SqlBindValue[]): Promise<T | null>;
  getAll<T>(sql: string, params?: readonly SqlBindValue[]): Promise<T[]>;
  withTransaction<T>(fn: (tx: SqliteExecutor) => Promise<T>): Promise<T>;
  close?(): Promise<void>;
}

/** Serializes all operations on a single SQLite connection and scopes transactions cleanly. */
export function createSerializedSqliteExecutor(
  raw: RawSqliteDriver
): SqliteExecutor {
  let queueTail: Promise<unknown> = Promise.resolve();
  let savepointCounter = 0;

  const enqueue = <T>(op: () => Promise<T>): Promise<T> => {
    const next = queueTail.then(op);
    queueTail = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  };

  const txExecutor: SqliteExecutor = {
    exec: (sql) => raw.exec(sql),
    run: (sql, params = []) => raw.run(sql, params),
    getFirst: <T>(sql: string, params: readonly SqlBindValue[] = []) =>
      raw.getFirst<T>(sql, params),
    getAll: <T>(sql: string, params: readonly SqlBindValue[] = []) =>
      raw.getAll<T>(sql, params),
    withTransaction: async <T>(
      fn: (tx: SqliteExecutor) => Promise<T>
    ): Promise<T> => {
      const sp = `sp_${++savepointCounter}`;
      await raw.exec(`SAVEPOINT ${sp}`);
      try {
        const out = await fn(txExecutor);
        await raw.exec(`RELEASE SAVEPOINT ${sp}`);
        return out;
      } catch (err) {
        try {
          await raw.exec(`ROLLBACK TO SAVEPOINT ${sp}`);
          await raw.exec(`RELEASE SAVEPOINT ${sp}`);
        } catch {
          // Ignore savepoint rollback errors if outer transaction aborted.
        }
        throw err;
      }
    },
  };

  return {
    exec: (sql) => enqueue(() => raw.exec(sql)),
    run: (sql, params = []) => enqueue(() => raw.run(sql, params)),
    getFirst: <T>(sql: string, params: readonly SqlBindValue[] = []) =>
      enqueue(() => raw.getFirst<T>(sql, params)),
    getAll: <T>(sql: string, params: readonly SqlBindValue[] = []) =>
      enqueue(() => raw.getAll<T>(sql, params)),
    withTransaction: <T>(fn: (tx: SqliteExecutor) => Promise<T>): Promise<T> =>
      enqueue(async () => {
        await raw.exec('BEGIN IMMEDIATE');
        try {
          const out = await fn(txExecutor);
          await raw.exec('COMMIT');
          return out;
        } catch (err) {
          try {
            await raw.exec('ROLLBACK');
          } catch {
            // Ignore rollback errors if statement already aborted transaction.
          }
          throw err;
        }
      }),
    close: raw.close ? () => enqueue(() => raw.close!()) : undefined,
  };
}
