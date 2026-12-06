import { describe, expect, test } from '@jest/globals';
import { migrateDatabase } from '../../db/migrations';
import { createNodeSqliteExecutor } from '../../db/__tests__/nodeSqliteAdapter';
import { parseIdrAmount } from '../../domain/idr';
import { parseLocalDate } from '../../domain/dates';
import { computeQuotaMetrics } from '../quotaMath';
import { createBudgetLedger } from '../budgetLedger';

async function setupLedger() {
  const db = createNodeSqliteExecutor(':memory:');
  await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
  return createBudgetLedger(db);
}

describe('Quota math & contiguous bands', () => {
  test('computes contiguous normal, caution, critical 1% floor, and depleted overspend bands', () => {
    const base = parseIdrAmount(100_000);

    const normal = computeQuotaMetrics(base, 0, 49_900);
    expect(normal.band).toBe('normal');
    expect(normal.displayPercent).toBe(50); // 50.1% remaining -> normal

    const cautionTop = computeQuotaMetrics(base, 0, 50_000);
    expect(cautionTop.band).toBe('caution');
    expect(cautionTop.displayPercent).toBe(50);

    const cautionLow = computeQuotaMetrics(base, 0, 79_600);
    expect(cautionLow.band).toBe('caution'); // 20.4% remaining -> caution, not a gap
    expect(cautionLow.displayPercent).toBe(20);

    const criticalTop = computeQuotaMetrics(base, 0, 80_000);
    expect(criticalTop.band).toBe('critical');
    expect(criticalTop.displayPercent).toBe(20);

    const criticalFloor = computeQuotaMetrics(base, 0, 99_600);
    expect(criticalFloor.band).toBe('critical'); // Rp400 left (0.4%) -> 1% floor
    expect(criticalFloor.displayPercent).toBe(1);
    expect(criticalFloor.remaining).toBe(400);

    const depletedExact = computeQuotaMetrics(base, 0, 100_000);
    expect(depletedExact.band).toBe('depleted');
    expect(depletedExact.displayPercent).toBe(0);
    expect(depletedExact.overspentAmount).toBe(0);

    const overspent = computeQuotaMetrics(base, 0, 120_000);
    expect(overspent.band).toBe('depleted');
    expect(overspent.displayPercent).toBe(0);
    expect(overspent.usedPercent).toBe(120);
    expect(overspent.overspentAmount).toBe(20_000);
  });
});

describe('BudgetLedger manual logging, rollover, and alert latches', () => {
  test('lazily creates daily budget on first transaction and updates computed spend', async () => {
    const ledger = await setupLedger();
    const day1 = new Date(2026, 11, 1, 9, 15, 0);

    await ledger.setBaseQuota(parseIdrAmount(100_000), day1);
    const res = await ledger.recordManualTransaction(
      {
        amount: parseIdrAmount(25_000),
        type: 'expense',
        category: 'jajan',
        note: 'Kopi susu',
      },
      day1
    );

    expect(res.snapshot.baseAllocation).toBe(100_000);
    expect(res.snapshot.spent).toBe(25_000);
    expect(res.snapshot.remaining).toBe(75_000);
    expect(res.snapshot.displayPercent).toBe(75);
    expect(res.snapshot.band).toBe('normal');
    expect(res.triggeredAlert).toBeNull();
    expect(res.transaction.source).toBe('manual');
    expect(res.transaction.localHour).toBe(9);
  });

  test('income entries do not consume daily quota while today expenses do', async () => {
    const ledger = await setupLedger();
    const day1 = new Date(2026, 11, 1, 10, 0, 0);
    await ledger.setBaseQuota(parseIdrAmount(100_000), day1);

    const incomeRes = await ledger.recordManualTransaction(
      { amount: parseIdrAmount(500_000), type: 'income', category: 'lainnya' },
      day1
    );
    expect(incomeRes.snapshot.spent).toBe(0);
    expect(incomeRes.snapshot.remaining).toBe(100_000);
  });

  test('threshold alerts fire once per breach cycle and re-arm when deleting an expense lifts remaining above 20%', async () => {
    const ledger = await setupLedger();
    const day1 = new Date(2026, 11, 1, 12, 0, 0);
    await ledger.setBaseQuota(parseIdrAmount(100_000), day1);

    const first = await ledger.recordManualTransaction(
      { amount: parseIdrAmount(85_000), type: 'expense', category: 'makan' },
      day1
    );
    expect(first.triggeredAlert).toBe('low_20');

    // Dropping further from 15% to 5% must not repeat low_20.
    const second = await ledger.recordManualTransaction(
      { amount: parseIdrAmount(10_000), type: 'expense', category: 'jajan' },
      day1
    );
    expect(second.triggeredAlert).toBeNull();

    // Deleting the big expense lifts remaining back to 90% and re-arms low_20.
    await ledger.deleteTransaction(first.transaction.id, day1);
    const third = await ledger.recordManualTransaction(
      { amount: parseIdrAmount(75_000), type: 'expense', category: 'transport' },
      day1
    );
    expect(third.snapshot.remaining).toBe(15_000);
    expect(third.triggeredAlert).toBe('low_20');

    // Crossing to 0% fires depleted_0 once.
    const fourth = await ledger.recordManualTransaction(
      { amount: parseIdrAmount(20_000), type: 'expense', category: 'jajan' },
      day1
    );
    expect(fourth.triggeredAlert).toBe('depleted_0');
  });

  test('save rollover executes idempotently once across repeated snapshot reads and resets today at base quota', async () => {
    const ledger = await setupLedger();
    const day1 = new Date(2026, 11, 1, 14, 0, 0);
    const day2 = new Date(2026, 11, 2, 0, 30, 0);

    await ledger.setBaseQuota(parseIdrAmount(100_000), day1);
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(70_000), type: 'expense', category: 'makan' },
      day1
    );

    const snapA = await ledger.getQuotaSnapshot(day2);
    const snapB = await ledger.getQuotaSnapshot(day2);

    expect(snapA.date).toBe('2026-12-02');
    expect(snapA.baseAllocation).toBe(100_000);
    expect(snapA.carryoverAmount).toBe(0);
    expect(snapA.rolloverResolution).toEqual({
      kind: 'settled',
      sourceDate: '2026-12-01',
      mode: 'save',
      leftover: 30_000,
    });
    expect(snapB.rolloverResolution).toEqual({ kind: 'none' });
  });

  test('accumulate rollover preserves base_allocation separately across mid-day base quota edits', async () => {
    const ledger = await setupLedger();
    const day1 = new Date(2026, 11, 1, 15, 0, 0);
    const day2 = new Date(2026, 11, 2, 8, 0, 0);

    await ledger.updateSettings({ rollover_mode: 'accumulate' });
    await ledger.setBaseQuota(parseIdrAmount(100_000), day1);
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(80_000), type: 'expense', category: 'makan' },
      day1
    );

    const snapDay2 = await ledger.getQuotaSnapshot(day2);
    expect(snapDay2.baseAllocation).toBe(100_000);
    expect(snapDay2.carryoverAmount).toBe(20_000);
    expect(snapDay2.effectiveAllocation).toBe(120_000);

    const edited = await ledger.setBaseQuota(parseIdrAmount(110_000), day2);
    expect(edited.baseAllocation).toBe(110_000);
    expect(edited.carryoverAmount).toBe(20_000);
    expect(edited.effectiveAllocation).toBe(130_000);
  });

  test('ask rollover surfaces non-blocking awaiting_ask state while allowing today spending and resolves once', async () => {
    const ledger = await setupLedger();
    const day1 = new Date(2026, 11, 1, 18, 0, 0);
    const day2 = new Date(2026, 11, 2, 7, 30, 0);

    await ledger.updateSettings({ rollover_mode: 'ask' });
    await ledger.setBaseQuota(parseIdrAmount(100_000), day1);
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(60_000), type: 'expense', category: 'jajan' },
      day1
    );

    const morningSnap = await ledger.getQuotaSnapshot(day2);
    expect(morningSnap.rolloverResolution).toEqual({
      kind: 'awaiting_ask',
      sourceDate: '2026-12-01',
      leftover: 40_000,
    });

    // User can still log morning coffee before answering the non-blocking banner.
    const coffee = await ledger.recordManualTransaction(
      { amount: parseIdrAmount(15_000), type: 'expense', category: 'jajan' },
      day2
    );
    expect(coffee.snapshot.spent).toBe(15_000);

    const resolved = await ledger.resolveAskRollover(
      parseLocalDate('2026-12-01'),
      'accumulate',
      day2
    );
    expect(resolved.carryoverAmount).toBe(40_000);
    expect(resolved.remaining).toBe(125_000);
    expect(resolved.rolloverResolution).toEqual({
      kind: 'settled',
      sourceDate: '2026-12-01',
      mode: 'accumulate',
      leftover: 40_000,
    });
  });

  test('multi-day inactivity resolves only latest unresolved day and backward clock skips rollover', async () => {
    const ledger = await setupLedger();
    const day1 = new Date(2026, 11, 1, 11, 0, 0);
    const day5 = new Date(2026, 11, 5, 9, 0, 0);
    const day4 = new Date(2026, 11, 4, 9, 0, 0);

    await ledger.updateSettings({ rollover_mode: 'accumulate' });
    await ledger.setBaseQuota(parseIdrAmount(100_000), day1);
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(90_000), type: 'expense', category: 'makan' },
      day1
    );

    const afterGap = await ledger.getQuotaSnapshot(day5);
    expect(afterGap.carryoverAmount).toBe(10_000); // Only 10k from day1, never 4x100k phantom accumulation

    const clockSkew = await ledger.getQuotaSnapshot(day4);
    expect(clockSkew.rolloverResolution).toEqual({
      kind: 'clock_skew',
      latestDate: '2026-12-05',
    });
  });

  test('editing a past-day transaction warns without mutating today quota or settled rollover', async () => {
    const ledger = await setupLedger();
    const day1 = new Date(2026, 11, 1, 12, 0, 0);
    const day2 = new Date(2026, 11, 2, 12, 0, 0);

    await ledger.setBaseQuota(parseIdrAmount(100_000), day1);
    const tx = await ledger.recordManualTransaction(
      { amount: parseIdrAmount(50_000), type: 'expense', category: 'makan' },
      day1
    );
    await ledger.getQuotaSnapshot(day2); // Settles day1

    const edit = await ledger.updateTransaction(
      tx.transaction.id,
      { amount: parseIdrAmount(40_000) },
      day2
    );
    expect(edit.pastDayWarning).toBe(true);
    expect(edit.snapshot.date).toBe('2026-12-02');
    expect(edit.snapshot.spent).toBe(0);
    expect((await ledger.getTransactionById(tx.transaction.id))?.amount).toBe(40_000);
  });

  test('validates updateSettings via Zod, re-arms alert latches on ask->accumulate, and persists quota under clock skew', async () => {
    const ledger = await setupLedger();
    await expect(
      ledger.updateSettings({ rollover_mode: 'borrow' as never })
    ).rejects.toThrow();

    const day1 = new Date(2026, 11, 1, 12, 0, 0);
    const day2 = new Date(2026, 11, 2, 12, 0, 0);
    const day1Skew = new Date(2026, 11, 1, 16, 0, 0);

    await ledger.updateSettings({ rollover_mode: 'ask' });
    await ledger.setBaseQuota(parseIdrAmount(100_000), day1);
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(50_000), type: 'expense', category: 'makan' },
      day1
    );

    // Spend 90k on day2 triggering low_20 latch before resolving 50k ask carryover.
    const lowRes = await ledger.recordManualTransaction(
      { amount: parseIdrAmount(90_000), type: 'expense', category: 'jajan' },
      day2
    );
    expect(lowRes.triggeredAlert).toBe('low_20');

    await ledger.resolveAskRollover(parseLocalDate('2026-12-01'), 'accumulate', day2);
    // Remaining is now 60k / 150k = 40% (>20%), so low_20 latch must re-arm for day2.
    expect((await ledger.getSettings()).last_alert_date_20).toBeNull();

    // Base quota update during clock skew persists into settings.
    const skewed = await ledger.setBaseQuota(parseIdrAmount(125_000), day1Skew);
    expect(skewed.baseAllocation).toBe(125_000);
    expect((await ledger.getSettings()).base_daily_allocation).toBe(125_000);
  });
});
