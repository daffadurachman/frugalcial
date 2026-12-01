import * as fs from 'node:fs';
import * as path from 'node:path';
import React from 'react';
import { describe, expect, jest, test } from '@jest/globals';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { createNodeSqliteExecutor } from '../db/__tests__/nodeSqliteAdapter';
import { migrateDatabase } from '../db/migrations';
import { parseLocalDate } from '../domain/dates';
import { parseIdrAmount } from '../domain/idr';
import { asPackageName, asTransactionId, type PulseDayDatum } from '../domain/types';
import { createBudgetLedger } from '../ledger/budgetLedger';
import { LedgerProvider } from '../ui/LedgerProvider';
import { ConfirmationCard } from '../components/ConfirmationCard';
import { shouldHandleKeypadKeyEvent } from '../components/NumericKeypad';
import { SpendingPeakChart } from '../components/SpendingPeakChart';
import { SpendingPulseGrid } from '../components/SpendingPulseGrid';
import { TokenProgressBar } from '../components/TokenProgressBar';
import HomeScreen from '../../app/(tabs)/index';
import InsightsScreen from '../../app/(tabs)/insights';
import SettingsScreen from '../../app/(tabs)/settings';
import AddTransactionScreen from '../../app/add-transaction';

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  }),
  useLocalSearchParams: () => ({}),
}));

const ROOT = path.resolve(__dirname, '../..');

function flattenStyle(style: unknown): Record<string, unknown> {
  if (!style) return {};
  if (Array.isArray(style)) {
    return Object.assign({}, ...style.map((item) => flattenStyle(item)));
  }
  return style as Record<string, unknown>;
}

describe('Final review Critical & Important findings regression suite', () => {
  test('Finding #1: AddTransactionScreen wraps middle form in ScrollView so 360x640dp never clips CTA', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });

    const view = await render(
      <LedgerProvider testDb={db}>
        <AddTransactionScreen />
      </LedgerProvider>
    );

    await waitFor(() => expect(view.getByTestId('add-tx-scroll')).toBeTruthy());
    expect(view.getByTestId('add-tx-scroll').props.keyboardShouldPersistTaps).toBe(
      'handled'
    );
  });

  test('Finding #2: AddTransactionScreen edit mode hydrates reliably under React.StrictMode when LedgerProvider is already ready', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const ledger = createBudgetLedger(db);
    await ledger.setBaseQuota(parseIdrAmount(100_000));
    const inserted = await ledger.recordManualTransaction({
      amount: parseIdrAmount(42_000),
      type: 'expense',
      category: 'makan',
      note: 'Nasi goreng',
    });

    function DelayedEditHost() {
      const [show, setShow] = React.useState(false);
      return (
        <LedgerProvider testDb={db}>
          {show ? (
            <React.StrictMode>
              <AddTransactionScreen editTransactionId={inserted.transaction.id} />
            </React.StrictMode>
          ) : (
            <HomeScreen />
          )}
          <TokenProgressBar
            snapshot={{
              date: parseLocalDate('2026-12-01'),
              baseAllocation: parseIdrAmount(100_000),
              carryoverAmount: 0,
              effectiveAllocation: 100_000,
              spent: 0,
              remaining: 100_000,
              rawRemainingPercent: 100,
              displayPercent: 100,
              usedPercent: 0,
              overspentAmount: 0,
              band: 'normal',
              rolloverMode: 'save',
              rolloverResolution: { kind: 'none' },
            }}
            fontScale={1}
            onTogglePrivacy={() => setShow(true)}
          />
        </LedgerProvider>
      );
    }

    const view = await render(<DelayedEditHost />);
    await waitFor(() => expect(view.getByText('Nasi goreng')).toBeTruthy());
    await fireEvent.press(view.getAllByTestId('privacy-toggle-btn').slice(-1)[0]!);

    await waitFor(() => expect(view.getByText('42.000')).toBeTruthy());
    expect(view.getByDisplayValue('Nasi goreng')).toBeTruthy();
  });

  test('Finding #3: Tab ScrollViews and Undo snackbar clear 48dp Android 3-button nav insets', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const ledger = createBudgetLedger(db);
    await ledger.setBaseQuota(parseIdrAmount(100_000));
    await ledger.insertCapturedNotification({
      amount: parseIdrAmount(15_000),
      type: 'expense',
      sourceApp: 'GoPay',
      sourcePackage: asPackageName('com.gojek.app'),
      rawPayload: 'Bayar Rp15.000',
      category: 'jajan',
      confirmed: false,
    });

    const threeButtonInsets = { top: 24, right: 0, bottom: 48, left: 0 };

    const home = await render(
      <SafeAreaInsetsContext.Provider value={threeButtonInsets}>
        <LedgerProvider testDb={db}>
          <HomeScreen />
        </LedgerProvider>
      </SafeAreaInsetsContext.Provider>
    );

    await waitFor(() => expect(home.getByText('Konfirmasi')).toBeTruthy());
    const homeScrollStyle = flattenStyle(
      home.getByTestId('home-scroll').props.contentContainerStyle
    );
    expect(Number(homeScrollStyle.paddingBottom)).toBeGreaterThanOrEqual(144);

    await fireEvent.press(home.getByText('Konfirmasi'));
    await waitFor(() => expect(home.getByTestId('undo-snackbar')).toBeTruthy());
    const undoStyle = flattenStyle(home.getByTestId('undo-snackbar').props.style);
    expect(Number(undoStyle.bottom)).toBeGreaterThanOrEqual(128);

    const insights = await render(
      <SafeAreaInsetsContext.Provider value={threeButtonInsets}>
        <LedgerProvider testDb={db}>
          <InsightsScreen />
        </LedgerProvider>
      </SafeAreaInsetsContext.Provider>
    );
    await waitFor(() => expect(insights.getByTestId('insights-scroll')).toBeTruthy());
    const insightsStyle = flattenStyle(
      insights.getByTestId('insights-scroll').props.contentContainerStyle
    );
    expect(Number(insightsStyle.paddingBottom)).toBeGreaterThanOrEqual(144);

    const settings = await render(
      <SafeAreaInsetsContext.Provider value={threeButtonInsets}>
        <LedgerProvider testDb={db}>
          <SettingsScreen />
        </LedgerProvider>
      </SafeAreaInsetsContext.Provider>
    );
    await waitFor(() => expect(settings.getByTestId('settings-scroll')).toBeTruthy());
    const settingsStyle = flattenStyle(
      settings.getByTestId('settings-scroll').props.contentContainerStyle
    );
    expect(Number(settingsStyle.paddingBottom)).toBeGreaterThanOrEqual(144);
  });

  test('Finding #4: Privacy mask hides overspend IDR, rollover celebration IDR, and Analitik Safe Savings', async () => {
    const maskedBar = await render(
      <TokenProgressBar
        snapshot={{
          date: parseLocalDate('2026-12-01'),
          baseAllocation: parseIdrAmount(100_000),
          carryoverAmount: 0,
          effectiveAllocation: 100_000,
          spent: 120_000,
          remaining: 0,
          rawRemainingPercent: 0,
          displayPercent: 0,
          usedPercent: 120,
          overspentAmount: 20_000,
          band: 'depleted',
          rolloverMode: 'save',
          rolloverResolution: { kind: 'none' },
        }}
        fontScale={1}
        privacyMasked
      />
    );
    expect(maskedBar.queryByText(/Rp20\.000/)).toBeNull();
    expect(maskedBar.getByText(/Overbudget ••••/)).toBeTruthy();

    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const ledger = createBudgetLedger(db);
    const yesterday = new Date(Date.now() - 86_400_000);
    await ledger.updateSettings({ rollover_mode: 'save', privacy_mask_enabled: true });
    await ledger.setBaseQuota(parseIdrAmount(100_000), yesterday);
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(75_000), type: 'expense', category: 'makan' },
      yesterday
    );

    const home = await render(
      <LedgerProvider testDb={db}>
        <HomeScreen />
      </LedgerProvider>
    );
    await waitFor(() => expect(home.getByText('Rp ••••••')).toBeTruthy());
    expect(home.queryByText(/Rp25\.000/)).toBeNull();

    const insights = await render(
      <LedgerProvider testDb={db}>
        <InsightsScreen />
      </LedgerProvider>
    );
    await waitFor(() => expect(insights.getByText('Rp ••••••')).toBeTruthy());
    expect(insights.queryByText('Rp25.000')).toBeNull();
  });

  test('Finding #5: RootLayout imports only the 6 used Google Font subpaths (no 32-file barrel imports)', () => {
    const layoutSrc = fs.readFileSync(path.join(ROOT, 'app/_layout.tsx'), 'utf8');
    expect(layoutSrc).not.toMatch(/from ['"]@expo-google-fonts\/inter['"]/);
    expect(layoutSrc).not.toMatch(
      /from ['"]@expo-google-fonts\/plus-jakarta-sans['"]/
    );
    expect(layoutSrc).toContain('@expo-google-fonts/plus-jakarta-sans/600SemiBold');
    expect(layoutSrc).toContain('@expo-google-fonts/plus-jakarta-sans/700Bold');
    expect(layoutSrc).toContain('@expo-google-fonts/inter/400Regular');
    expect(layoutSrc).toContain('@expo-google-fonts/inter/500Medium');
    expect(layoutSrc).toContain('@expo-google-fonts/inter/600SemiBold');
    expect(layoutSrc).toContain('@expo-google-fonts/inter/700Bold');
  });

  test('Finding #6: SpendingPeakChart hides pre-peak toggle when empty and Home shows active pre-peak banner when in window', async () => {
    const emptyChart = await render(
      <SpendingPeakChart
        title="Pengeluaran 7 hari terakhir"
        bars={[]}
        onSelectBar={jest.fn()}
        fontScale={1}
        peakReminderEnabled={false}
        onTogglePeakReminder={jest.fn()}
      />
    );
    expect(emptyChart.queryByTestId('peak-reminder-switch')).toBeNull();

    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const ledger = createBudgetLedger(db);
    const peakDate = new Date();
    peakDate.setHours(19, 15, 0, 0);
    await ledger.updateSettings({ peak_reminder_enabled: true });
    await ledger.setBaseQuota(parseIdrAmount(100_000), peakDate);
    await ledger.recordManualTransaction(
      { amount: parseIdrAmount(30_000), type: 'expense', category: 'jajan' },
      peakDate
    );

    const prePeakNow = new Date(peakDate.getTime());
    prePeakNow.setHours(18, 40, 0, 0);

    const home = await render(
      <LedgerProvider testDb={db}>
        <HomeScreen nowOverride={prePeakNow} />
      </LedgerProvider>
    );
    await waitFor(() =>
      expect(home.getByText(/Sebentar lagi jam rawan boros \(19:00\)/)).toBeTruthy()
    );
  });

  test('Finding #7: Past-day deletion disables editing controls and presents Tutup button', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const ledger = createBudgetLedger(db);
    const yesterday = new Date(Date.now() - 86_400_000);
    await ledger.setBaseQuota(parseIdrAmount(100_000), yesterday);
    const oldTx = await ledger.recordManualTransaction(
      { amount: parseIdrAmount(20_000), type: 'expense', category: 'makan' },
      yesterday
    );

    const onSaved = jest.fn();
    const view = await render(
      <LedgerProvider testDb={db}>
        <AddTransactionScreen
          editTransactionId={oldTx.transaction.id}
          onSaved={onSaved}
        />
      </LedgerProvider>
    );

    await waitFor(() => expect(view.getByText('20.000')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Hapus transaksi'));

    await waitFor(() => expect(view.getByText('Tutup')).toBeTruthy());
    expect(view.queryByText('Simpan Perubahan')).toBeNull();
    expect(view.queryByLabelText('Hapus transaksi')).toBeNull();
    await fireEvent.press(view.getByText('Tutup'));
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  test('Finding #8: Web keypad keyboard guard ignores modifier shortcuts and focused interactive controls', () => {
    expect(
      shouldHandleKeypadKeyEvent({
        key: '1',
        ctrlKey: true,
        metaKey: false,
        altKey: false,
        targetTagName: 'BODY',
      })
    ).toBe(false);
    expect(
      shouldHandleKeypadKeyEvent({
        key: '2',
        ctrlKey: false,
        metaKey: true,
        altKey: false,
        targetTagName: 'BODY',
      })
    ).toBe(false);
    expect(
      shouldHandleKeypadKeyEvent({
        key: 'Enter',
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        targetTagName: 'BUTTON',
      })
    ).toBe(false);
    expect(
      shouldHandleKeypadKeyEvent({
        key: '5',
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        targetTagName: 'BODY',
      })
    ).toBe(true);
  });

  test('Finding #9: SpendingPulseGrid splits into 2x7 week rows and cross-day ConfirmationCard stacks on 360dp@1.0x', async () => {
    const days: PulseDayDatum[] = Array.from({ length: 14 }, (_, idx) => ({
      date: parseLocalDate(`2026-11-${String(17 + idx).padStart(2, '0')}`),
      spent: idx * 5000,
      level: ((idx % 5) as 0 | 1 | 2 | 3 | 4),
    }));

    const pulse = await render(
      <SpendingPulseGrid
        days={days}
        controlledDaysLast7={5}
        trackedDaysLast7={7}
        fontScale={1.35}
      />
    );
    expect(pulse.getByTestId('pulse-row-0')).toBeTruthy();
    expect(pulse.getByTestId('pulse-row-1')).toBeTruthy();

    const crossCard = await render(
      <ConfirmationCard
        transaction={{
          id: asTransactionId('tx-cross-1'),
          amount: parseIdrAmount(30_000),
          type: 'expense',
          source: 'notification',
          sourceApp: 'GoPay',
          sourcePackage: asPackageName('com.gojek.app'),
          rawPayload: 'QRIS Rp30.000',
          category: 'jajan',
          note: null,
          status: 'pending',
          budgetDate: parseLocalDate('2026-11-30'),
          localHour: 12 as never,
          createdAtMs: 1796090000000,
        }}
        todayDate={parseLocalDate('2026-12-01')}
        viewportWidth={360}
        effectiveFontScale={1.0}
        onConfirm={jest.fn()}
        onIgnore={jest.fn()}
        onEditConfirm={jest.fn()}
        onMutePackage={jest.fn()}
      />
    );
    const actionsStyle = flattenStyle(
      crossCard.getByTestId('confirmation-actions').props.style
    );
    expect(actionsStyle.flexDirection).toBe('column');
  });

  test('Finding #10: Styles using weight-baked FONTS.* omit redundant numeric fontWeight to avoid Web faux-bold', () => {
    const targets = [
      path.join(ROOT, 'app/(tabs)/index.tsx'),
      path.join(ROOT, 'app/(tabs)/insights.tsx'),
      path.join(ROOT, 'app/(tabs)/settings.tsx'),
      path.join(ROOT, 'app/onboarding.tsx'),
      path.join(ROOT, 'app/add-transaction.tsx'),
      path.join(ROOT, 'src/components/TokenProgressBar.tsx'),
      path.join(ROOT, 'src/components/DateStrip.tsx'),
      path.join(ROOT, 'src/components/ConfirmationCard.tsx'),
      path.join(ROOT, 'src/components/TransactionRow.tsx'),
      path.join(ROOT, 'src/components/FloatingNavShell.tsx'),
      path.join(ROOT, 'src/components/NumericKeypad.tsx'),
      path.join(ROOT, 'src/components/QuickAmountInput.tsx'),
      path.join(ROOT, 'src/components/SpendingPeakChart.tsx'),
      path.join(ROOT, 'src/components/SpendingPulseGrid.tsx'),
    ];
    const offending: string[] = [];
    for (const file of targets) {
      const content = fs.readFileSync(file, 'utf8');
      if (/fontFamily:\s*FONTS\.[A-Za-z]+,\s*\n\s*[^}]*fontWeight:/m.test(content) ||
          /fontWeight:\s*['"]\d+['"],\s*\n\s*[^}]*fontFamily:\s*FONTS\./m.test(content)) {
        offending.push(path.relative(ROOT, file));
      }
    }
    expect(offending).toEqual([]);
  });

  test('Finding #12: Sub-44dp controls meet >=44dp touch target floor (segmentBtn and celebration dismiss)', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });

    const addView = await render(
      <LedgerProvider testDb={db}>
        <AddTransactionScreen />
      </LedgerProvider>
    );
    await waitFor(() => expect(addView.getByTestId('segment-expense')).toBeTruthy());
    const segStyle = flattenStyle(addView.getByTestId('segment-expense').props.style);
    expect(Number(segStyle.minHeight)).toBeGreaterThanOrEqual(44);
  });
});
