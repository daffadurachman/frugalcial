import React from 'react';
import { describe, expect, jest, test } from '@jest/globals';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { createNodeSqliteExecutor } from '../../src/db/__tests__/nodeSqliteAdapter';
import { migrateDatabase } from '../../src/db/migrations';
import { createBudgetLedger } from '../../src/ledger/budgetLedger';
import { parseIdrAmount } from '../../src/domain/idr';
import { asPackageName } from '../../src/domain/types';
import { LedgerProvider } from '../../src/ui/LedgerProvider';
import OnboardingScreen from '../onboarding';
import HomeScreen from '../(tabs)/index';
import AddTransactionScreen from '../add-transaction';
import InsightsScreen from '../(tabs)/insights';
import SettingsScreen from '../(tabs)/settings';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: mockBack,
  }),
  useLocalSearchParams: () => ({}),
  Stack: Object.assign(({ children }: { children: React.ReactNode }) => children, {
    Screen: () => null,
  }),
  Tabs: Object.assign(({ children }: { children: React.ReactNode }) => children, {
    Screen: () => null,
  }),
}));

describe('Expo Router screens SCR-01 through SCR-05', () => {
  test('SCR-01 Onboarding sets preset Rp100.000 quota in 1 screen and preserves rollover_mode on later quota edits', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const onDone = jest.fn();

    const { getByText } = await render(
      <LedgerProvider testDb={db}>
        <OnboardingScreen onComplete={onDone} />
      </LedgerProvider>
    );

    await waitFor(() => expect(getByText('Rp100rb')).toBeTruthy());
    await fireEvent.press(getByText('Rp100rb'));
    await fireEvent.press(getByText('Mulai Pantau Kuota'));

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    const ledger = createBudgetLedger(db);
    const snap = await ledger.getQuotaSnapshot();
    expect(snap.baseAllocation).toBe(100_000);
    expect(snap.rolloverMode).toBe('save');
    expect((await ledger.getSettings()).onboarding_completed).toBe(true);

    // Editing quota via Atur Kuota after onboarding preserves accumulate rollover policy.
    await ledger.updateSettings({ rollover_mode: 'accumulate' });
    const secondOnDone = jest.fn();
    const editView = await render(
      <LedgerProvider testDb={db}>
        <OnboardingScreen onComplete={secondOnDone} />
      </LedgerProvider>
    );
    await waitFor(() => expect(editView.getByText('Rp150rb')).toBeTruthy());
    await fireEvent.press(editView.getByText('Rp150rb'));
    await fireEvent.press(editView.getByText('Mulai Pantau Kuota'));
    await waitFor(() => expect(secondOnDone).toHaveBeenCalledTimes(1));
    expect((await ledger.getSettings()).rollover_mode).toBe('accumulate');
  });

  test('fresh install Home redirects to /onboarding when onboarding_completed is false', async () => {
    mockReplace.mockClear();
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });

    await render(
      <LedgerProvider testDb={db}>
        <HomeScreen />
      </LedgerProvider>
    );

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/onboarding'));
  });

  test('SCR-02 Home caps pending cards to 2 + expander, shows Android 13+ guide & non-blocking ask banner, and triggers 5s Undo', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: true });
    const ledger = createBudgetLedger(db);
    const yesterday = new Date(Date.now() - 86_400_000);
    await ledger.updateSettings({ rollover_mode: 'ask' });
    await ledger.setBaseQuota(parseIdrAmount(100_000), yesterday);

    for (let i = 1; i <= 3; i += 1) {
      await ledger.insertCapturedNotification(
        {
          amount: parseIdrAmount(10_000 * i),
          type: 'expense',
          sourceApp: `Bank ${i}`,
          sourcePackage: asPackageName(`com.bank.${i}`),
          rawPayload: `QRIS Rp${10 * i}.000 berhasil`,
          category: 'jajan',
          confirmed: false,
        },
        new Date(Date.now() + i * 1000)
      );
    }

    const { getByText, getAllByText, queryByText } = await render(
      <LedgerProvider testDb={db}>
        <HomeScreen
          androidBridgeOverride={{
            isSupported: true,
            isAccessEnabled: false,
            isListenerConnected: false,
            isIgnoringBatteryOptimizations: false,
            openAppDetailsRestrictedSettings: jest.fn(async () => undefined),
            openNotificationAccessSettings: jest.fn(async () => undefined),
            openBatteryOptimizationSettings: jest.fn(async () => undefined),
            requestRebindListener: jest.fn(async () => false),
          }}
        />
      </LedgerProvider>
    );

    await waitFor(() => expect(getByText('100%')).toBeTruthy());
    // Non-blocking ask banner visible alongside main Token Bar
    expect(getByText(/Sisa kemarin Rp100\.000/)).toBeTruthy();
    // Android 13+ Restricted Settings 2-step unlock card visible
    expect(getByText(/Allow restricted settings/i)).toBeTruthy();
    // Pending cards capped at 2 + "+1 pending" expander
    expect(getByText('+1 pending')).toBeTruthy();
    expect(queryByText('Bank 1')).toBeNull();

    // Expand shows the 3rd card
    await fireEvent.press(getByText('+1 pending'));
    expect(getByText('Bank 1')).toBeTruthy();

    // Confirming triggers 5-second Undo snackbar
    const confirmButtons = getAllByText('Confirm');
    await fireEvent.press(confirmButtons[0]!);
    await waitFor(() => expect(getByText('Undo')).toBeTruthy());

    // Also test cross-day pending capture choice ("Masuk kuota hari ini" vs "Catat di YYYY-MM-DD").
    const crossDayPending = await ledger.insertCapturedNotification(
      {
        amount: parseIdrAmount(12_000),
        type: 'expense',
        sourceApp: 'CrossDayBank',
        sourcePackage: asPackageName('com.cross.day'),
        rawPayload: 'QRIS Rp12.000',
        category: 'jajan',
        confirmed: false,
      },
      new Date(Date.now() - 86_400_000)
    );
    expect(crossDayPending.inserted).toBe(true);
    const crossView = await render(
      <LedgerProvider testDb={db}>
        <HomeScreen />
      </LedgerProvider>
    );
    await waitFor(() => expect(crossView.getByText('+1 pending')).toBeTruthy());
    await fireEvent.press(crossView.getByText('+1 pending'));
    await waitFor(() => expect(crossView.getByText('CrossDayBank')).toBeTruthy());
    await fireEvent.press(crossView.getByText(/Catat di /));
  });

  test('SCR-03 Quick Add records Rp15.000 cash expense in <=3 steps', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const onSaved = jest.fn();

    const { getByText } = await render(
      <LedgerProvider testDb={db}>
        <AddTransactionScreen onSaved={onSaved} />
      </LedgerProvider>
    );

    await waitFor(() => expect(getByText('+15rb')).toBeTruthy());
    await fireEvent.press(getByText('+15rb'));
    await fireEvent.press(getByText('Simpan Transaksi'));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    const ledger = createBudgetLedger(db);
    expect((await ledger.getQuotaSnapshot()).spent).toBe(15_000);
  });

  test('SCR-04 Insights displays peak chart and adjusts Safe Savings', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const ledger = createBudgetLedger(db);
    const yesterday = new Date(Date.now() - 86_400_000);
    await ledger.setBaseQuota(parseIdrAmount(100_000), yesterday);
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(40_000), type: 'expense', category: 'makan' },
      yesterday
    );

    const { getByText, getAllByPlaceholderText } = await render(
      <LedgerProvider testDb={db}>
        <InsightsScreen />
      </LedgerProvider>
    );

    await waitFor(() => expect(getByText('Rp60.000')).toBeTruthy());
    await fireEvent.press(getByText('Tarik -Rp10rb'));
    await waitFor(() => expect(getByText('Rp50.000')).toBeTruthy());

    // Guard against withdrawing more than current Safe Savings balance (e.g. 100k > 50k).
    const amountInput = getByText('Rp50.000');
    expect(amountInput).toBeTruthy();
    await fireEvent.changeText(
      getAllByPlaceholderText('Nominal IDR')[0]!,
      '100000'
    );
    await fireEvent.press(getByText('Tarik'));
    await waitFor(() =>
      expect(getByText(/Saldo Safe Savings tidak cukup/)).toBeTruthy()
    );
  });

  test('SCR-05 Settings defaults auto-deduct OFF and exposes Saweria, Ko-fi, and GitHub links', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });

    const { getByText, getByTestId } = await render(
      <LedgerProvider testDb={db}>
        <SettingsScreen />
      </LedgerProvider>
    );

    await waitFor(() =>
      expect(getByText('Auto-deduct verified bank alerts')).toBeTruthy()
    );
    const toggle = getByTestId('auto-deduct-switch');
    expect(toggle.props.value).toBe(false);

    // Local .frugalcial export & restore UI controls must exist
    expect(getByText('Ekspor .frugalcial')).toBeTruthy();
    expect(getByText('Pulihkan .frugalcial')).toBeTruthy();
    expect(getByText('Status Listener Android')).toBeTruthy();
    expect(getByText('Saweria')).toBeTruthy();
    expect(getByText('Ko-fi')).toBeTruthy();
    expect(getByText('GitHub Issues')).toBeTruthy();
  });
});
