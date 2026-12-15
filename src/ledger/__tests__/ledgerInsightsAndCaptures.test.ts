import { describe, expect, test } from '@jest/globals';
import { migrateDatabase } from '../../db/migrations';
import { createNodeSqliteExecutor } from '../../db/__tests__/nodeSqliteAdapter';
import { parseIdrAmount, parseSignedIdrDelta } from '../../domain/idr';
import { parseLocalDate } from '../../domain/dates';
import { asPackageName } from '../../domain/types';
import { createBudgetLedger } from '../budgetLedger';

async function setup() {
  const db = createNodeSqliteExecutor(':memory:');
  await migrateDatabase(db, { enableWal: false, seedDefaultRules: true });
  const ledger = createBudgetLedger(db);
  return { db, ledger };
}

describe('Pending captures, dedup, cross-day confirm, Undo, and muted packages', () => {
  test('deduplicates notifications 5 seconds apart across a minute boundary', async () => {
    const { ledger } = await setup();
    const firstTime = new Date(2026, 11, 1, 12, 5, 58);
    const secondTime = new Date(2026, 11, 1, 12, 6, 3);

    const first = await ledger.insertCapturedNotification(
      {
        amount: parseIdrAmount(35_000),
        type: 'expense',
        sourceApp: 'GoPay',
        sourcePackage: asPackageName('com.gojek.app'),
        rawPayload: 'Bayar GoPay Rp35.000 berhasil',
        category: 'jajan',
        note: 'Kopi',
        confirmed: false,
      },
      firstTime
    );
    expect(first.inserted).toBe(true);
    expect(first.transaction?.status).toBe('pending');

    const second = await ledger.insertCapturedNotification(
      {
        amount: parseIdrAmount(35_000),
        type: 'expense',
        sourceApp: 'GoPay',
        sourcePackage: asPackageName('com.gojek.app'),
        rawPayload: 'Bayar GoPay Rp35.000 berhasil',
        category: 'jajan',
        note: 'Kopi',
        confirmed: false,
      },
      secondTime
    );
    expect(second.inserted).toBe(false);
    expect(await ledger.getPendingCaptures()).toHaveLength(1);
  });

  test('post-midnight notification lazily creates today row without breaking prior-day rollover', async () => {
    const { ledger } = await setup();
    const day1 = new Date(2026, 11, 1, 15, 0, 0);
    const day2Night = new Date(2026, 11, 2, 0, 20, 0);
    const day2Morning = new Date(2026, 11, 2, 8, 0, 0);

    await ledger.setBaseQuota(parseIdrAmount(100_000), day1);
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(75_000), type: 'expense', category: 'makan' },
      day1
    );

    const captured = await ledger.insertCapturedNotification(
      {
        amount: parseIdrAmount(15_000),
        type: 'expense',
        sourceApp: 'BCA Mobile',
        sourcePackage: asPackageName('com.bca'),
        rawPayload: 'QRIS Rp15.000 berhasil',
        category: 'jajan',
        note: 'Martabak',
        confirmed: false,
      },
      day2Night
    );
    expect(captured.inserted).toBe(true);
    expect(captured.transaction?.budgetDate).toBe('2026-12-02');
    expect(captured.transaction?.localHour).toBe(0);

    const morningSnap = await ledger.getQuotaSnapshot(day2Morning);
    expect(morningSnap.rolloverResolution).toEqual({
      kind: 'settled',
      sourceDate: '2026-12-01',
      mode: 'save',
      leftover: 25_000,
    });
    const savings = await ledger.getSavingsSummary();
    expect(savings.totalBalance).toBe(25_000);
  });

  test('supports cross-day confirm to today_quota, Ignore, Undo back to pending, and package muting', async () => {
    const { ledger } = await setup();
    const day1 = new Date(2026, 11, 1, 22, 0, 0);
    const day2 = new Date(2026, 11, 2, 9, 0, 0);

    await ledger.setBaseQuota(parseIdrAmount(100_000), day1);
    const pending = await ledger.insertCapturedNotification(
      {
        amount: parseIdrAmount(30_000),
        type: 'expense',
        sourceApp: 'DANA',
        sourcePackage: asPackageName('id.dana'),
        rawPayload: 'Berhasil bayar Rp30.000',
        category: 'jajan',
        note: 'Snack',
        confirmed: false,
      },
      day1
    );
    const txId = pending.transaction!.id;

    // Settle day1 rollover (nothing spent yet -> 100k saved).
    await ledger.getQuotaSnapshot(day2);

    const confirmedToday = await ledger.resolvePendingCapture(
      txId,
      { kind: 'confirm', targetDateMode: 'today_quota' },
      day2
    );
    expect(confirmedToday.snapshot.spent).toBe(30_000);
    expect(confirmedToday.snapshot.remaining).toBe(70_000);
    // Settled Safe Savings from day1 remains intact.
    expect((await ledger.getSavingsSummary()).totalBalance).toBe(100_000);

    // Undo restores pending state and removes today spend.
    const undone = await ledger.resolvePendingCapture(
      txId,
      { kind: 'undo', previousBudgetDate: parseLocalDate('2026-12-01') },
      day2
    );
    expect(undone.snapshot.spent).toBe(0);
    expect(await ledger.getPendingCaptures()).toHaveLength(1);

    // Edit to income and confirm, then undo restores original expense amount & type.
    const asIncome = await ledger.resolvePendingCapture(
      txId,
      {
        kind: 'edit_and_confirm',
        amount: parseIdrAmount(45_000),
        type: 'income',
        targetDateMode: 'today_quota',
      },
      day2
    );
    expect(asIncome.snapshot.spent).toBe(0);

    await ledger.resolvePendingCapture(
      txId,
      {
        kind: 'undo',
        previousBudgetDate: parseLocalDate('2026-12-01'),
        previousAmount: parseIdrAmount(30_000),
        previousType: 'expense',
        previousCategory: 'jajan',
      },
      day2
    );
    const restoredPending = await ledger.getPendingCaptures();
    expect(restoredPending[0]?.amount).toBe(30_000);
    expect(restoredPending[0]?.type).toBe('expense');

    // Re-confirm as expense 90k triggers low_20 alert on capture confirmation.
    const alertRes = await ledger.resolvePendingCapture(
      txId,
      {
        kind: 'edit_and_confirm',
        amount: parseIdrAmount(85_000),
        type: 'expense',
        targetDateMode: 'today_quota',
      },
      day2
    );
    expect(alertRes.triggeredAlert).toBe('low_20');

    // Mute package persists cleanly.
    await ledger.mutePackage(asPackageName('id.dana'), day2);
    const muted = await ledger.getMutedPackages();
    expect(muted.map((m) => m.package_name)).toEqual(['id.dana']);
    await ledger.unmutePackage(asPackageName('id.dana'));
    expect(await ledger.getMutedPackages()).toHaveLength(0);
  });
});

describe('Safe Savings adjustments, Insights aggregations, and 50k-row performance', () => {
  test('adjusts and withdraws Safe Savings honestly', async () => {
    const { ledger } = await setup();
    const day1 = new Date(2026, 11, 1, 10, 0, 0);
    const day2 = new Date(2026, 11, 2, 10, 0, 0);

    await ledger.setBaseQuota(parseIdrAmount(100_000), day1);
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(60_000), type: 'expense', category: 'makan' },
      day1
    );
    await ledger.getQuotaSnapshot(day2); // Saves 40k

    const afterWithdrawal = await ledger.recordSavingsAdjustment(
      'withdrawal',
      parseSignedIdrDelta(-15_000),
      day2
    );
    expect(afterWithdrawal).toBe(25_000);

    const afterAdjust = await ledger.recordSavingsAdjustment(
      'adjustment',
      parseSignedIdrDelta(5_000),
      day2
    );
    expect(afterAdjust).toBe(30_000);
  });

  test('Insights accurately computes peak day and local_hour excluding pending/ignored/income', async () => {
    const { ledger } = await setup();
    const fridayLate = new Date(2026, 11, 4, 0, 30, 0);
    const fridayEvening = new Date(2026, 11, 4, 19, 15, 0);
    const saturdayNoon = new Date(2026, 11, 5, 12, 0, 0);

    await ledger.setBaseQuota(parseIdrAmount(100_000), fridayLate);
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(20_000), type: 'expense', category: 'jajan' },
      fridayLate
    );
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(90_000), type: 'expense', category: 'makan' },
      fridayEvening
    );
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(500_000), type: 'income', category: 'lainnya' },
      fridayEvening
    );
    await ledger.insertCapturedNotification(
      {
        amount: parseIdrAmount(250_000),
        type: 'expense',
        sourceApp: 'BCA',
        sourcePackage: asPackageName('com.bca'),
        rawPayload: 'Pending Rp250.000',
        category: 'lainnya',
        note: null,
        confirmed: false,
      },
      saturdayNoon
    );
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(30_000), type: 'expense', category: 'transport' },
      saturdayNoon
    );

    const summary = await ledger.getInsightsSummary(7, saturdayNoon);
    expect(summary.peakDay?.date).toBe('2026-12-04');
    expect(summary.peakDay?.total).toBe(110_000);
    expect(summary.peakHour?.hour).toBe(19);
    expect(summary.peakHour?.total).toBe(90_000);

    const midnightHour = summary.hourlyBuckets.find((b) => b.hour === 0);
    expect(midnightHour?.total).toBe(20_000);

    const fridayDrill = await ledger.getTransactionsByBucket(
      { kind: 'date', date: parseLocalDate('2026-12-04') },
      1,
      10
    );
    expect(fridayDrill.items).toHaveLength(2);
    expect(fridayDrill.totalCount).toBe(2);

    // F2 & M1: categoryBuckets sorted total DESC (excluding income & pending) + distinctExpenseDays
    expect(summary.distinctExpenseDays).toBe(2);
    expect(summary.categoryBuckets).toEqual([
      { category: 'makan', total: 90_000, count: 1, percent: 64 },
      { category: 'transport', total: 30_000, count: 1, percent: 21 },
      { category: 'jajan', total: 20_000, count: 1, percent: 14 },
    ]);

    const categoryDrill = await ledger.getTransactionsByBucket(
      { kind: 'category', category: 'makan', windowDays: 7 },
      1,
      10,
      saturdayNoon
    );
    expect(categoryDrill.totalCount).toBe(1);
    expect(categoryDrill.items[0]?.amount).toBe(90_000);
  });

  test('NFR-012: 50,000 transaction rows aggregate Insights in under 300 ms', async () => {
    const { db, ledger } = await setup();
    const now = new Date(2026, 11, 30, 14, 0, 0);

    await db.withTransaction(async (tx) => {
      for (let i = 0; i < 50_000; i += 1) {
        const day = String((i % 30) + 1).padStart(2, '0');
        const hour = i % 24;
        await tx.run(
          `INSERT INTO transactions
            (id, amount, type, source_app, source_package, raw_payload, category, note, confirmed, budget_date, local_hour, created_at_ms)
           VALUES (?, 15000, 'expense', 'MANUAL', NULL, NULL, 'jajan', NULL, 1, ?, ?, ?)`,
          [`perf-${i}`, `2026-12-${day}`, hour, 1796000000000 + i]
        );
      }
    });

    const start = performance.now();
    const insights = await ledger.getInsightsSummary(30, now);
    const elapsedMs = performance.now() - start;

    expect(insights.dailyBuckets.length).toBe(30);
    expect(elapsedMs).toBeLessThan(300);
  });
});
