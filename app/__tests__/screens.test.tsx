import React from 'react';
import { describe, expect, jest, test } from '@jest/globals';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { createNodeSqliteExecutor } from '../../src/db/__tests__/nodeSqliteAdapter';
import { migrateDatabase } from '../../src/db/migrations';
import { createBudgetLedger } from '../../src/ledger/budgetLedger';
import { parseIdrAmount } from '../../src/domain/idr';
import { asPackageName } from '../../src/domain/types';
import * as localFileTransfer from '../../src/backup/localFileTransfer';
import { LedgerProvider } from '../../src/ui/LedgerProvider';
import OnboardingScreen from '../onboarding';
import { unstable_settings as rootUnstableSettings } from '../_layout';
import HomeScreen from '../(tabs)/index';
import AddTransactionScreen from '../add-transaction';
import InsightsScreen from '../(tabs)/insights';
import SettingsScreen from '../(tabs)/settings';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();
let mockCanGoBack = true;

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: mockBack,
    canGoBack: () => mockCanGoBack,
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

    // M4: Max 1 banner above Hero Pocket Card — non-blocking ask banner wins priority over Android setup card
    expect(getByText(/Sisa kemarin Rp100\.000/)).toBeTruthy();
    expect(queryByText(/Allow restricted settings/i)).toBeNull();
    // Once ask rollover is resolved, Android 13+ Restricted Settings 2-step unlock card surfaces cleanly
    await fireEvent.press(getByText('Simpan ke Safe Savings'));
    await waitFor(() =>
      expect(getByText(/Allow restricted settings/i)).toBeTruthy()
    );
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

    // M4: Tapping "Atur Kuota" opens QuickQuotaModal inline instead of pushing /onboarding
    mockPush.mockClear();
    await fireEvent.press(view.getByLabelText('Atur Kuota'));
    expect(mockPush).not.toHaveBeenCalledWith('/onboarding');
    await waitFor(() => expect(view.getByText('Ubah Kuota Harian')).toBeTruthy());
    await fireEvent.press(view.getByText('Rp150rb'));
    await fireEvent.press(view.getByText('Simpan Kuota'));
    await waitFor(() => expect(view.getByText('150.000')).toBeTruthy());

    // M4: Tapping yesterday's DateStrip pill opens DaySummarySheet without mutating today's Hero Pocket Card
    const yesterdayIso = (await ledger.getHabitSummary()).fiveDayStrip[2]!.date;
    await fireEvent.press(view.getByTestId(`date-pill-${yesterdayIso}`));
    await waitFor(() =>
      expect(view.getByTestId('day-summary-sheet')).toBeTruthy()
    );
    expect(view.getByText('150.000')).toBeTruthy();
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

    // Review Critical #1: Cold-start widget '+' deep link (canGoBack() === false) falls back to router.replace('/(tabs)')
    expect(rootUnstableSettings).toEqual({ initialRouteName: '(tabs)' });
    mockCanGoBack = false;
    mockReplace.mockClear();
    mockBack.mockClear();
    try {
      const deepLinkView = await render(
        <LedgerProvider testDb={db}>
          <AddTransactionScreen />
        </LedgerProvider>
      );
      await waitFor(() => expect(deepLinkView.getByText('+10rb')).toBeTruthy());
      await fireEvent.press(deepLinkView.getByText('+10rb'));
      await fireEvent.press(deepLinkView.getByText('Simpan Pengeluaran'));
      await waitFor(() =>
        expect(mockReplace).toHaveBeenCalledWith('/(tabs)')
      );
      expect(mockBack).not.toHaveBeenCalled();
    } finally {
      mockCanGoBack = true;
    }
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
    // F2: CategoryLeakCard renders in Analitik
    expect(getByText(/Kategori Bocor Halus/)).toBeTruthy();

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

    // M5: Google Drive BYO OAuth Client ID is folded inside advanced accordion by default
    expect(
      getByText('Sinkronisasi Cloud Lanjutan (Eksperimental)')
    ).toBeTruthy();
  });

  test('SCR-05 Settings expands advanced cloud accordion and persists + recovers pre-restore backup fallback', async () => {
    const db1 = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db1, { enableWal: false, seedDefaultRules: false });
    const ledger1 = createBudgetLedger(db1);
    await ledger1.setBaseQuota(parseIdrAmount(90_000));
    await ledger1.recordManualTransaction({
      amount: parseIdrAmount(20_000),
      type: 'expense',
      category: 'jajan',
    });
    const exported = await ledger1.exportEncryptedBackup('kunci-123');

    const db2 = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db2, { enableWal: false, seedDefaultRules: false });
    const ledger2 = createBudgetLedger(db2);
    await ledger2.setBaseQuota(parseIdrAmount(140_000));
    await ledger2.recordManualTransaction({
      amount: parseIdrAmount(35_000),
      type: 'expense',
      category: 'makan',
    });
    await ledger2.recordManualTransaction({
      amount: parseIdrAmount(15_000),
      type: 'expense',
      category: 'transport',
    });

    const pickSpy = jest
      .spyOn(localFileTransfer, 'pickBackupFile')
      .mockResolvedValue(exported.blob);

    try {
      const view = await render(
        <LedgerProvider testDb={db2}>
          <SettingsScreen />
        </LedgerProvider>
      );

      await waitFor(() =>
        expect(view.getByTestId('advanced-cloud-toggle')).toBeTruthy()
      );
      expect(
        view.queryByPlaceholderText('Google OAuth Client ID (opsional)')
      ).toBeNull();

      await fireEvent.press(view.getByTestId('advanced-cloud-toggle'));
      expect(
        view.getByPlaceholderText('Google OAuth Client ID (opsional)')
      ).toBeTruthy();

      await fireEvent.changeText(
        view.getByPlaceholderText('Passphrase enkripsi'),
        'kunci-123'
      );
      await fireEvent.press(view.getByText('Pulihkan .frugalcial'));

      await waitFor(() =>
        expect(view.getByTestId('restore-pre-backup-btn')).toBeTruthy()
      );
      expect((await ledger2.getQuotaSnapshot()).baseAllocation).toBe(90_000);

      // Emergency pre-restore recovery brings back the 140k / 2-tx database!
      await fireEvent.press(view.getByTestId('restore-pre-backup-btn'));
      await waitFor(async () => {
        expect((await ledger2.getQuotaSnapshot()).baseAllocation).toBe(140_000);
      });
      expect((await ledger2.getTodayTransactions())).toHaveLength(2);
    } finally {
      pickSpy.mockRestore();
    }
  });

  test('v1.2 Live Visual QA fixes: privacy masks TransactionRow, Indonesian chart dates, formatted quota input, and desktop wide layout polish', async () => {
    const RN = jest.requireActual('react-native') as typeof import('react-native');
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const ledger = createBudgetLedger(db);
    const fixedDay = new Date(2026, 11, 9, 13, 0, 0); // 9 Des 2026
    await ledger.setBaseQuota(parseIdrAmount(150_000), fixedDay);
    await ledger.recordManualTransaction(
      {
        amount: parseIdrAmount(45_000),
        type: 'expense',
        category: 'transport',
        note: 'MRT & Ojol',
      },
      fixedDay
    );
    await ledger.updateSettings({ privacy_mask_enabled: true });

    // 1. Privacy mask hides TransactionRow amounts on Home
    const homeMobile = await render(
      <LedgerProvider testDb={db}>
        <HomeScreen nowOverride={fixedDay} />
      </LedgerProvider>
    );
    await waitFor(() => expect(homeMobile.getByText('MRT & Ojol')).toBeTruthy());
    expect(homeMobile.queryByText('-Rp45.000')).toBeNull();
    expect(homeMobile.getByText('-Rp ••••••')).toBeTruthy();

    // 2. Insights uses Indonesian short date ('9 Des') instead of US MM-DD ('12-09')
    await ledger.updateSettings({ privacy_mask_enabled: false });
    const insightsView = await render(
      <LedgerProvider testDb={db}>
        <InsightsScreen />
      </LedgerProvider>
    );
    await waitFor(() =>
      expect(insightsView.getByText(/Kategori Bocor Halus/)).toBeTruthy()
    );
    expect(insightsView.queryByText('12-09')).toBeNull();
    expect(insightsView.getAllByText(/^\d{1,2} [A-Z][a-z]{2}$/).length).toBeGreaterThan(0);

    // 3. Settings renders formatted '150.000' quota input + rollover sub-label
    const settingsView = await render(
      <LedgerProvider testDb={db}>
        <SettingsScreen />
      </LedgerProvider>
    );
    await waitFor(() =>
      expect(
        settingsView.getByText('Aturan Sisa Kuota Tengah Malam')
      ).toBeTruthy()
    );
    expect(settingsView.getByDisplayValue('150.000')).toBeTruthy();

    // 4. Desktop wide (1280x800): Home shows 'Kuota Hari Ini' (no duplicate brand) & Quick Add wraps all 5 categories + backdrop dismiss
    const dimSpy = jest
      .spyOn(RN, 'useWindowDimensions')
      .mockReturnValue({ width: 1280, height: 800, scale: 1, fontScale: 1 });
    try {
      const homeWide = await render(
        <LedgerProvider testDb={db}>
          <HomeScreen nowOverride={fixedDay} />
        </LedgerProvider>
      );
      await waitFor(() =>
        expect(homeWide.getByText('Kuota Hari Ini')).toBeTruthy()
      );
      expect(homeWide.queryByText('Frugalcial')).toBeNull();

      const onCloseWide = jest.fn();
      const addWide = await render(
        <LedgerProvider testDb={db}>
          <AddTransactionScreen onSaved={onCloseWide} />
        </LedgerProvider>
      );
      await waitFor(() =>
        expect(addWide.getByTestId('category-scroll')).toBeTruthy()
      );
      expect(addWide.getByTestId('category-scroll').props.style).toMatchObject({
        flexWrap: 'wrap',
      });
      expect(addWide.getByText('Lainnya')).toBeTruthy();
      await fireEvent.press(addWide.getByTestId('add-tx-backdrop'));
      expect(onCloseWide).toHaveBeenCalledTimes(1);
    } finally {
      dimSpy.mockRestore();
    }
  });
});
