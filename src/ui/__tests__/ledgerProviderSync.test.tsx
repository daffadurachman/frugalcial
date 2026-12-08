import React from 'react';
import { NativeModules, Platform } from 'react-native';
import { describe, expect, jest, test } from '@jest/globals';
import { act, render, waitFor } from '@testing-library/react-native';
import { createNodeSqliteExecutor } from '../../db/__tests__/nodeSqliteAdapter';
import { migrateDatabase } from '../../db/migrations';
import type { SqliteExecutor } from '../../db/sqlitePort';
import { parseIdrAmount } from '../../domain/idr';
import { createBudgetLedger } from '../../ledger/budgetLedger';
import { LedgerProvider, useLedger, type LedgerContextValue } from '../LedgerProvider';

describe('LedgerProvider selective UI updates & native Android alert/widget/reminder sync (M1, M5, F1)', () => {
  test('UI-only updateSettings (privacy_mask_enabled) bypasses 8-query transaction reload and refreshes Pocket Widget', async () => {
    const rawDb = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(rawDb, { enableWal: false, seedDefaultRules: false });

    const queriedSql: string[] = [];
    const spyDb: SqliteExecutor = {
      ...rawDb,
      async getAll<T>(sql: string, params?: readonly (string | number | null)[]) {
        queriedSql.push(sql);
        return rawDb.getAll<T>(sql, params);
      },
      async getFirst<T>(sql: string, params?: readonly (string | number | null)[]) {
        queriedSql.push(sql);
        return rawDb.getFirst<T>(sql, params);
      },
    };

    const origOS = Platform.OS;
    const origMod = NativeModules.FrugalcialNotificationModule;
    const widgetMock = jest.fn<() => Promise<boolean>>(async () => true);
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    NativeModules.FrugalcialNotificationModule = {
      refreshPocketWidget: widgetMock,
      cancelPrePeakReminder: jest.fn<() => Promise<boolean>>(async () => true),
      schedulePrePeakReminder: jest.fn<(_h: number) => Promise<boolean>>(async () => true),
    };

    let ctx: LedgerContextValue | null = null;
    function Harness() {
      ctx = useLedger();
      return null;
    }

    try {
      await render(
        <LedgerProvider testDb={spyDb}>
          <Harness />
        </LedgerProvider>
      );
      await waitFor(() => expect(ctx?.isReady).toBe(true));

      queriedSql.length = 0;
      widgetMock.mockClear();

      await act(async () => {
        await ctx!.updateSettings({ privacy_mask_enabled: true });
      });

      expect(ctx!.settings?.privacy_mask_enabled).toBe(true);
      expect(widgetMock).toHaveBeenCalledTimes(1);

      const txQueries = queriedSql.filter((s) => s.includes('FROM transactions'));
      expect(txQueries).toHaveLength(0);
    } finally {
      Object.defineProperty(Platform, 'OS', { value: origOS, configurable: true });
      NativeModules.FrugalcialNotificationModule = origMod;
    }
  });

  test('manual expense crossing <=20% and <=0% posts Android OS alerts, refreshes widget, and unlocks pre-peak schedule on day 5', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const seedLedger = createBudgetLedger(db);

    // Seed 4 historical distinct expense days at hour 19:00
    for (let d = 5; d >= 2; d -= 1) {
      const past = new Date(Date.now() - d * 86_400_000);
      past.setHours(19, 10, 0, 0);
      await seedLedger.setBaseQuota(parseIdrAmount(100_000), past);
      await seedLedger.recordManualTransaction(
        { amount: parseIdrAmount(40_000), type: 'expense', category: 'jajan' },
        past
      );
    }

    const origOS = Platform.OS;
    const origMod = NativeModules.FrugalcialNotificationModule;
    const scheduleMock = jest.fn<(_h: number) => Promise<boolean>>(async () => true);
    const cancelMock = jest.fn<() => Promise<boolean>>(async () => true);
    const alertMock = jest.fn<(_a: string, _r: number) => Promise<boolean>>(async () => true);
    const widgetMock = jest.fn<() => Promise<boolean>>(async () => true);

    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    NativeModules.FrugalcialNotificationModule = {
      schedulePrePeakReminder: scheduleMock,
      cancelPrePeakReminder: cancelMock,
      postQuotaThresholdAlert: alertMock,
      refreshPocketWidget: widgetMock,
    };

    let ctx: LedgerContextValue | null = null;
    function Harness() {
      ctx = useLedger();
      return null;
    }

    try {
      await render(
        <LedgerProvider testDb={db}>
          <Harness />
        </LedgerProvider>
      );
      await waitFor(() => expect(ctx?.isReady).toBe(true));
      expect(ctx!.insights?.distinctExpenseDays).toBe(4);

      scheduleMock.mockClear();
      cancelMock.mockClear();

      // Enabling peak reminder on day 4 (< 5 days) keeps native alarm cancelled
      await act(async () => {
        await ctx!.updateSettings({ peak_reminder_enabled: true });
      });
      expect(scheduleMock).not.toHaveBeenCalled();
      expect(cancelMock).toHaveBeenCalled();

      // Recording today's manual expense (day 5, Rp85.000 of Rp100.000 -> 15% remaining)
      // must BOTH fire low_20 native alert AND unlock pre-peak native alarm for hour 19!
      await act(async () => {
        await ctx!.recordManualTransaction({
          amount: parseIdrAmount(85_000),
          type: 'expense',
          category: 'makan',
        });
      });

      expect(alertMock).toHaveBeenCalledWith('low_20', 15_000);
      expect(ctx!.insights?.distinctExpenseDays).toBe(5);
      expect(scheduleMock).toHaveBeenCalledWith(19);

      // Editing today's expense to Rp110.000 fires depleted_0 native alert
      const todayTxId = ctx!.todayTransactions[0]!.id;
      alertMock.mockClear();
      await act(async () => {
        await ctx!.updateTransaction(todayTxId, {
          amount: parseIdrAmount(110_000),
        });
      });
      expect(alertMock).toHaveBeenCalledWith('depleted_0', 0);
    } finally {
      Object.defineProperty(Platform, 'OS', { value: origOS, configurable: true });
      NativeModules.FrugalcialNotificationModule = origMod;
    }
  });

  test('uses canonical 30-day peak hour for pre-peak scheduling even when 7-day window has zero expenses', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const seedLedger = createBudgetLedger(db);

    // Seed 5 distinct expense days 10..14 days ago at hour 21:00 (outside 7d window, inside 30d window)
    for (let d = 14; d >= 10; d -= 1) {
      const past = new Date(Date.now() - d * 86_400_000);
      past.setHours(21, 15, 0, 0);
      await seedLedger.setBaseQuota(parseIdrAmount(100_000), past);
      await seedLedger.recordManualTransaction(
        { amount: parseIdrAmount(50_000), type: 'expense', category: 'jajan' },
        past
      );
    }

    const origOS = Platform.OS;
    const origMod = NativeModules.FrugalcialNotificationModule;
    const scheduleMock = jest.fn<(_h: number) => Promise<boolean>>(async () => true);
    const cancelMock = jest.fn<() => Promise<boolean>>(async () => true);

    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    NativeModules.FrugalcialNotificationModule = {
      schedulePrePeakReminder: scheduleMock,
      cancelPrePeakReminder: cancelMock,
      refreshPocketWidget: jest.fn<() => Promise<boolean>>(async () => true),
    };

    let ctx: LedgerContextValue | null = null;
    function Harness() {
      ctx = useLedger();
      return null;
    }

    try {
      await render(
        <LedgerProvider testDb={db}>
          <Harness />
        </LedgerProvider>
      );
      await waitFor(() => expect(ctx?.isReady).toBe(true));
      expect(ctx!.insights?.peakHour).toBeNull();
      expect(ctx!.insights?.distinctExpenseDays).toBe(5);

      scheduleMock.mockClear();
      cancelMock.mockClear();

      await act(async () => {
        await ctx!.updateSettings({ peak_reminder_enabled: true });
      });

      expect(scheduleMock).toHaveBeenCalledWith(21);
      expect(cancelMock).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: origOS, configurable: true });
      NativeModules.FrugalcialNotificationModule = origMod;
    }
  });
});
