import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, expect, test } from '@jest/globals';
import { SCHEMA_VERSION } from '../schema';
import { migrateDatabase } from '../migrations';
import { createNodeSqliteExecutor } from './nodeSqliteAdapter';

describe('SQLite v1.1 schema & migrations', () => {
  test('enables WAL mode, foreign keys, and busy_timeout on file databases', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'frugalcial-wal-'));
    const dbPath = path.join(tmpDir, 'test.db');
    const db = createNodeSqliteExecutor(dbPath);
    try {
      await migrateDatabase(db, { enableWal: true, seedDefaultRules: false });
      const journal = await db.getFirst<{ journal_mode: string }>('PRAGMA journal_mode');
      const fk = await db.getFirst<{ foreign_keys: number }>('PRAGMA foreign_keys');
      const busy = await db.getFirst<{ timeout: number }>('PRAGMA busy_timeout');
      expect(journal?.journal_mode.toLowerCase()).toBe('wal');
      expect(fk?.foreign_keys).toBe(1);
      expect(busy?.timeout).toBe(5000);
    } finally {
      await db.close?.();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
  test('creates all 7 tables and 5 indexes idempotently with WAL/FK pragmas', async () => {
    const db = createNodeSqliteExecutor(':memory:');

    await migrateDatabase(db, { enableWal: false, seedDefaultRules: true });
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: true });

    const tables = await db.getAll<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
    );
    expect(tables.map((t) => t.name)).toEqual([
      'app_settings',
      'daily_budgets',
      'muted_packages',
      'parser_rules',
      'savings_ledger',
      'sync_metadata',
      'transactions',
    ]);

    const indexes = await db.getAll<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%' ORDER BY name"
    );
    expect(indexes.map((i) => i.name)).toEqual([
      'idx_rules_pkg',
      'idx_savings_rollover_once',
      'idx_tx_budget_filter',
      'idx_tx_dedup',
      'idx_tx_hour',
    ]);

    const userVersion = await db.getFirst<{ user_version: number }>(
      'PRAGMA user_version'
    );
    expect(userVersion?.user_version).toBe(SCHEMA_VERSION);

    const syncRow = await db.getFirst<{ id: number; schema_version: number }>(
      'SELECT id, schema_version FROM sync_metadata WHERE id = 1'
    );
    expect(syncRow).toEqual({ id: 1, schema_version: SCHEMA_VERSION });

    const seededRules = await db.getAll<{ package_name: string }>(
      'SELECT DISTINCT package_name FROM parser_rules ORDER BY package_name'
    );
    expect(seededRules.length).toBeGreaterThanOrEqual(5);
  });

  test('daily_budgets omits spent column and enforces positive base_allocation', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });

    const cols = await db.getAll<{ name: string }>(
      'PRAGMA table_info(daily_budgets)'
    );
    expect(cols.map((c) => c.name)).toEqual([
      'date',
      'base_allocation',
      'carryover_amount',
      'rollover_mode',
      'rollover_resolved',
    ]);

    await expect(
      db.run(
        "INSERT INTO daily_budgets (date, base_allocation) VALUES ('2026-12-01', 0)"
      )
    ).rejects.toThrow();
  });

  test('transactions inserts succeed without a pre-existing daily_budgets row', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });

    await expect(
      db.run(
        `INSERT INTO transactions (
          id, amount, type, source_app, source_package, category, confirmed, budget_date, local_hour, created_at_ms
        ) VALUES ('tx-1', 25000, 'expense', 'GOPAY', 'com.gojek.app', 'jajan', 0, '2026-12-01', 1, 1796061600000)`
      )
    ).resolves.toBeDefined();
  });

  test('savings_ledger allows multiple adjustments per date while blocking duplicate rollover', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });

    await db.run(
      "INSERT INTO savings_ledger (id, source_date, entry_type, amount, created_at_ms) VALUES ('s1', '2026-11-30', 'rollover', 20000, 1000)"
    );

    await expect(
      db.run(
        "INSERT INTO savings_ledger (id, source_date, entry_type, amount, created_at_ms) VALUES ('s2', '2026-11-30', 'rollover', 20000, 2000)"
      )
    ).rejects.toThrow();

    await expect(
      db.run(
        "INSERT INTO savings_ledger (id, source_date, entry_type, amount, created_at_ms) VALUES ('s3', '2026-11-30', 'withdrawal', -5000, 3000)"
      )
    ).resolves.toBeDefined();
  });

  test('parser_rules supports multiple rules per package_name keyed by rule_id', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });

    await db.run(
      "INSERT INTO parser_rules (rule_id, package_name, display_name, tx_type, regex_pattern) VALUES ('bca-qris', 'com.bca', 'BCA', 'expense', 'QRIS Rp(?<amount>[0-9.,]+)')"
    );
    await db.run(
      "INSERT INTO parser_rules (rule_id, package_name, display_name, tx_type, regex_pattern) VALUES ('bca-in', 'com.bca', 'BCA', 'income', 'Masuk Rp(?<amount>[0-9.,]+)')"
    );

    const rows = await db.getAll<{ rule_id: string }>(
      "SELECT rule_id FROM parser_rules WHERE package_name = 'com.bca' ORDER BY rule_id"
    );
    expect(rows.map((r) => r.rule_id)).toEqual(['bca-in', 'bca-qris']);
  });

  test('serializes concurrent withTransaction calls with scoped tx executors without interleaving', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });

    const p1 = db.withTransaction(async (tx) => {
      await tx.run(
        "INSERT INTO app_settings (key, value) VALUES ('k1', 'v1')"
      );
      await new Promise((r) => setTimeout(r, 15));
      await tx.run(
        "INSERT INTO app_settings (key, value) VALUES ('k2', 'v2')"
      );
      throw new Error('force rollback tx1');
    });

    const p2 = db.withTransaction(async (tx) => {
      await tx.run(
        "INSERT INTO app_settings (key, value) VALUES ('k3', 'v3')"
      );
    });

    await expect(p1).rejects.toThrow('force rollback tx1');
    await expect(p2).resolves.toBeUndefined();

    const rows = await db.getAll<{ key: string }>(
      'SELECT key FROM app_settings ORDER BY key'
    );
    expect(rows.map((r) => r.key)).toEqual(['k3']);
  });
});
