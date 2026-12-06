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

    const { getByText, getByLabelText } = await render(
      <LedgerProvider testDb={db}>
        <OnboardingScreen onComplete={onDone} />
      </LedgerProvider>
    );

    await waitFor(() => expect(getByText('Rp100rb')).toBeTruthy());
    // Validation error is Bahasa Indonesia when nominal is 0
    await fireEvent.changeText(getByLabelText('Kuota harian IDR'), '0');
    await fireEvent.press(getByText('Mulai Pantau Kuota'));
    await waitFor(() =>
      expect(getByText('Masukkan kuota harian lebih dari Rp0.')).toBeTruthy()
    );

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

  test('SCR-02 Home caps pending cards to 2 + expander, shows Android 13+ guide & non-blocking ask banner, and triggers 5s Urungkan', async () => {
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

    const { getByText, getAllByText, queryByText, getByTestId } = await render(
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
    // Scroll clearance above floating nav >= 96dp
    const scroll = getByTestId('home-scroll');
    const contentStyle = Array.isArray(scroll.props.contentContainerStyle)
      ? Object.assign({}, ...scroll.props.contentContainerStyle)
      : scroll.props.contentContainerStyle;
    expect(contentStyle.paddingBottom).toBeGreaterThanOrEqual(96);

    // Non-blocking ask banner visible alongside Pocket Card
    expect(getByText(/Sisa kemarin Rp100\.000/)).toBeTruthy();
    // Android 13+ Restricted Settings 2-step unlock card visible
    expect(getByText(/Allow restricted settings/i)).toBeTruthy();
    // Pending cards capped at 2 + "+1 menunggu" expander (zero legacy English)
    expect(getByText('+1 menunggu')).toBeTruthy();
    expect(queryByText('+1 pending')).toBeNull();
    expect(queryByText(/100% quota available/i)).toBeNull();
    expect(queryByText('Bank 1')).toBeNull();

    // Expand shows the 3rd card
    await fireEvent.press(getByText('+1 menunggu'));
    expect(getByText('Bank 1')).toBeTruthy();

    // Confirming triggers 5-second Urungkan snackbar
    const confirmButtons = getAllByText('Konfirmasi');
    await fireEvent.press(confirmButtons[0]!);
    await waitFor(() => expect(getByText('Urungkan')).toBeTruthy());

    // Cross-day pending capture choice ("Masuk kuota hari ini" vs "Catat di YYYY-MM-DD")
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
    await waitFor(() => expect(crossView.getByText('+1 menunggu')).toBeTruthy());
    await fireEvent.press(crossView.getByText('+1 menunggu'));
    await waitFor(() => expect(crossView.getByText('CrossDayBank')).toBeTruthy());
    await fireEvent.press(crossView.getByText(/Catat di /));
  });

  test('SCR-02 Home renders actionable empty state quick presets and yesterday Safe Savings rollover celebration', async () => {
    mockPush.mockClear();
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const ledger = createBudgetLedger(db);
    const yesterday = new Date(Date.now() - 86_400_000);
    await ledger.updateSettings({ rollover_mode: 'save' });
    await ledger.setBaseQuota(parseIdrAmount(100_000), yesterday);
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(75_000), type: 'expense', category: 'makan' },
      yesterday
    );

    const view = await render(
      <LedgerProvider testDb={db}>
        <HomeScreen />
      </LedgerProvider>
    );

    await waitFor(() =>
      expect(view.getByText('Kuota hari ini masih utuh 100%')).toBeTruthy()
    );
    expect(
      view.getByText(/Kemarin hemat Rp25\.000 — masuk Safe Savings!/)
    ).toBeTruthy();
    expect(view.getByText('+ Catat Pengeluaran')).toBeTruthy();

    await fireEvent.press(view.getByText('Kopi Rp20rb'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/add-transaction',
      params: {
        type: 'expense',
        presetAmount: '20000',
        presetCategory: 'jajan',
        presetNote: 'Kopi',
      },
    });
  });

  test('SCR-03 Quick Add records Rp15.000 via chip and Rp25.000 via 000 keypad in <=3 taps with Title Case categories', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const onSaved = jest.fn();

    const chipView = await render(
      <LedgerProvider testDb={db}>
        <AddTransactionScreen onSaved={onSaved} />
      </LedgerProvider>
    );

    await waitFor(() => expect(chipView.getByText('+15rb')).toBeTruthy());
    expect(chipView.getByText('Jajan')).toBeTruthy();
    expect(chipView.getByText('Makan')).toBeTruthy();
    await fireEvent.press(chipView.getByText('+15rb'));
    await fireEvent.press(chipView.getByText('Simpan Pengeluaran'));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    const ledger = createBudgetLedger(db);
    expect((await ledger.getQuotaSnapshot()).spent).toBe(15_000);

    // Keypad 000 shortcut: 2 -> 5 -> 000 -> Simpan Pengeluaran adds Rp25.000
    const onSavedKeypad = jest.fn();
    const keypadView = await render(
      <LedgerProvider testDb={db}>
        <AddTransactionScreen onSaved={onSavedKeypad} />
      </LedgerProvider>
    );
    await waitFor(() => expect(keypadView.getByText('000')).toBeTruthy());
    await fireEvent.press(keypadView.getByText('2'));
    await fireEvent.press(keypadView.getByText('5'));
    await fireEvent.press(keypadView.getByText('000'));
    expect(keypadView.getByText('25.000')).toBeTruthy();
    await fireEvent.press(keypadView.getByText('Simpan Pengeluaran'));

    await waitFor(() => expect(onSavedKeypad).toHaveBeenCalledTimes(1));
    expect((await ledger.getQuotaSnapshot()).spent).toBe(40_000);
  });

  test('SCR-04 Insights displays peak chart, pre-peak reminder toggle, 14-day pulse, and adjusts Safe Savings', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const ledger = createBudgetLedger(db);
    const yesterday = new Date(Date.now() - 86_400_000);
    await ledger.setBaseQuota(parseIdrAmount(100_000), yesterday);
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(40_000), type: 'expense', category: 'makan' },
      yesterday
    );

    const { getByText, getByTestId, getAllByPlaceholderText } = await render(
      <LedgerProvider testDb={db}>
        <InsightsScreen />
      </LedgerProvider>
    );

    await waitFor(() => expect(getByText('Rp60.000')).toBeTruthy());
    expect(getByText(/hari terakhir sesuai kuota/)).toBeTruthy();
    expect(getByText('Ingatkan 30 menit sebelum jam rawan boros')).toBeTruthy();

    await fireEvent(getByTestId('peak-reminder-switch'), 'valueChange', true);
    await waitFor(async () => {
      expect((await ledger.getSettings()).peak_reminder_enabled).toBe(true);
    });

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

  test('SCR-05 Settings uses full Bahasa Indonesia labels, defaults auto-deduct OFF, and exposes backup & community links', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });

    const { getByText, getByTestId } = await render(
      <LedgerProvider testDb={db}>
        <SettingsScreen />
      </LedgerProvider>
    );

    await waitFor(() =>
      expect(
        getByText('Potong kuota otomatis dari notifikasi terverifikasi')
      ).toBeTruthy()
    );
    const toggle = getByTestId('auto-deduct-switch');
    expect(toggle.props.value).toBe(false);

    expect(getByText('Simpan ke Safe Savings')).toBeTruthy();
    expect(getByText('Akumulasi')).toBeTruthy();
    expect(getByText('Tanya Tiap Hari')).toBeTruthy();
    expect(getByText('Perbarui Aturan Parser Bank')).toBeTruthy();
    expect(getByText('Mode Ringkas')).toBeTruthy();
    expect(getByText('Ekspor .frugalcial')).toBeTruthy();
    expect(getByText('Pulihkan .frugalcial')).toBeTruthy();
    expect(getByText('Status Listener Android')).toBeTruthy();
    expect(getByText('Saweria')).toBeTruthy();
    expect(getByText('Ko-fi')).toBeTruthy();
    expect(getByText('GitHub Issues')).toBeTruthy();
  });
});
