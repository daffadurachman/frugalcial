import { describe, expect, test } from '@jest/globals';
import { webcrypto } from 'node:crypto';
import { migrateDatabase } from '../../db/migrations';
import { SCHEMA_VERSION } from '../../db/schema';
import { createNodeSqliteExecutor } from '../../db/__tests__/nodeSqliteAdapter';
import {
  encryptBackupSnapshot,
  type CryptoBackend,
} from '../../backup/cryptoEnvelope';
import { parseIdrAmount } from '../../domain/idr';
import { parseAppSettingsKV, type BackupSnapshotV1 } from '../../domain/schemas';
import { createBudgetLedger } from '../budgetLedger';

const nodeCrypto: CryptoBackend = {
  subtle: webcrypto.subtle as unknown as SubtleCrypto,
  getRandomValues: (arr: Uint8Array): Uint8Array =>
    webcrypto.getRandomValues(arr as unknown as Uint8Array<ArrayBuffer>),
};

describe('Zero-migration Habit Loop summary & backward-compatible settings', () => {
  test('keeps SCHEMA_VERSION=1, defaults new opt-in flags to false, and restores legacy v1 backups cleanly', async () => {
    expect(SCHEMA_VERSION).toBe(1);

    const defaults = parseAppSettingsKV({});
    expect(defaults.privacy_mask_enabled).toBe(false);
    expect(defaults.peak_reminder_enabled).toBe(false);

    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const ledger = createBudgetLedger(db, nodeCrypto);

    const legacySnapshot: BackupSnapshotV1 = {
      format_version: 1,
      schema_version: 1,
      exported_at: '2026-11-30T10:00:00.000Z',
      daily_budgets: [],
      transactions: [],
      parser_rules: [],
      muted_packages: [],
      savings_ledger: [],
      app_settings: [
        { key: 'base_daily_allocation', value: '85000' },
        { key: 'rollover_mode', value: 'save' },
        { key: 'onboarding_completed', value: 'true' },
      ],
      sync_metadata: null,
    };

    const blob = await encryptBackupSnapshot(
      legacySnapshot,
      'test-passphrase-123',
      nodeCrypto
    );
    await ledger.restoreEncryptedBackup(blob, 'test-passphrase-123');

    const restoredSettings = await ledger.getSettings();
    expect(restoredSettings.base_daily_allocation).toBe(85_000);
    expect(restoredSettings.privacy_mask_enabled).toBe(false);
    expect(restoredSettings.peak_reminder_enabled).toBe(false);
  });

  test('computes non-punitive 7-day controlled ratio without resetting to zero after one Overbudget day', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const ledger = createBudgetLedger(db);

    // 7 consecutive days: 2026-11-25 through 2026-12-01.
    // Make 2026-11-28 Overbudget (120k > 100k); other 6 days stay <= 100k.
    for (let offset = -6; offset <= 0; offset += 1) {
      const day = new Date(2026, 11, 1 + offset, 12, 0, 0);
      await ledger.setBaseQuota(parseIdrAmount(100_000), day);
      const spend = offset === -3 ? 120_000 : 40_000;
      await ledger.recordManualTransaction(
        { amount: parseIdrAmount(spend), type: 'expense', category: 'makan' },
        day
      );
    }

    const summary = await ledger.getHabitSummary(new Date(2026, 11, 1, 15, 0, 0));
    expect(summary.trackedDaysLast7).toBe(7);
    expect(summary.controlledDaysLast7).toBe(6);
  });

  test('returns 5-day strip [-3..+1] anchored to local WIB 00:30 calendar date and surfaces 14-day pulse + rollover celebration', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const ledger = createBudgetLedger(db);

    // Yesterday (2026-11-30): 100k budget, 75k spent => 25k saved to Safe Savings at midnight.
    const yesterday = new Date(2026, 10, 30, 19, 0, 0);
    await ledger.setBaseQuota(parseIdrAmount(100_000), yesterday);
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(75_000), type: 'expense', category: 'jajan' },
      yesterday
    );

    // Early morning WIB (00:30 on 2026-12-01, still 2026-11-30 in UTC).
    const todayEarlyWib = new Date(2026, 11, 1, 0, 30, 0);
    await ledger.getQuotaSnapshot(todayEarlyWib); // settles yesterday's 25k into savings_ledger
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(15_000), type: 'expense', category: 'jajan' },
      todayEarlyWib
    );

    const summary = await ledger.getHabitSummary(todayEarlyWib);

    expect(summary.fiveDayStrip.map((d) => d.date)).toEqual([
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ]);
    const todaySlot = summary.fiveDayStrip[3]!;
    expect(todaySlot.isToday).toBe(true);
    expect(todaySlot.spent).toBe(15_000);
    expect(todaySlot.status).toBe('controlled');
    expect(summary.fiveDayStrip[4]!.isFuture).toBe(true);
    expect(summary.fiveDayStrip[4]!.status).toBe('none');

    expect(summary.pulse14Days).toHaveLength(14);
    expect(summary.pulse14Days[13]!.date).toBe('2026-12-01');
    expect(summary.pulse14Days[13]!.level).toBeGreaterThanOrEqual(1);
    expect(summary.pulse14Days[12]!.date).toBe('2026-11-30');
    expect(summary.pulse14Days[12]!.level).toBeGreaterThanOrEqual(3);
    expect(summary.pulse14Days[0]!.level).toBe(0);

    expect(summary.recentSavedRollover).toEqual({
      sourceDate: '2026-11-30',
      amount: 25_000,
    });
  });
});
