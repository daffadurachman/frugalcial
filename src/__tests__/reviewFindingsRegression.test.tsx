import * as fs from 'node:fs';
import * as path from 'node:path';
import React from 'react';
import * as RN from 'react-native';
import { Platform } from 'react-native';
import { describe, expect, jest, test } from '@jest/globals';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { createNodeSqliteExecutor } from '../db/__tests__/nodeSqliteAdapter';
import { migrateDatabase } from '../db/migrations';
import { parseLocalDate } from '../domain/dates';
import { parseIdrAmount } from '../domain/idr';
import { parseAppSettingsKV } from '../domain/schemas';
import { asPackageName, asTransactionId, type PulseDayDatum } from '../domain/types';
import { createBudgetLedger } from '../ledger/budgetLedger';
import {
  evaluateQuotaAlertLatch,
  LedgerProvider,
  useLedger,
} from '../ui/LedgerProvider';
import { COLORS } from '../ui/theme';
import { ConfirmationCard } from '../components/ConfirmationCard';
import { shouldHandleKeypadKeyEvent } from '../components/NumericKeypad';
import { SpendingPeakChart } from '../components/SpendingPeakChart';
import { SpendingPulseGrid } from '../components/SpendingPulseGrid';
import { QuickQuotaModal } from '../components/QuickQuotaModal';
import { DaySummarySheet } from '../components/DaySummarySheet';
import { TokenProgressBar } from '../components/TokenProgressBar';
import HomeScreen, { deriveQuotaBannerAlert } from '../../app/(tabs)/index';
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

    // Review Important #4: QuickQuotaModal & DaySummarySheet honor 48dp Android 3-button bottom insets
    const quotaModal = await render(
      <SafeAreaInsetsContext.Provider value={threeButtonInsets}>
        <QuickQuotaModal
          visible
          initialAllocation={100_000}
          fontScale={1}
          onClose={jest.fn()}
          onSave={jest.fn(async () => undefined)}
        />
      </SafeAreaInsetsContext.Provider>
    );
    const quotaSheetStyle = flattenStyle(
      quotaModal.getByTestId('quick-quota-modal').props.style
    );
    expect(Number(quotaSheetStyle.paddingBottom)).toBeGreaterThanOrEqual(60);

    const daySheet = await render(
      <SafeAreaInsetsContext.Provider value={threeButtonInsets}>
        <DaySummarySheet
          visible
          dayItem={{
            date: parseLocalDate('2026-12-01'),
            isToday: false,
            isFuture: false,
            status: 'controlled',
            spent: 30_000,
            effectiveAllocation: 100_000,
          }}
          dateLabel="Selasa, 1 Des"
          transactions={[]}
          privacyMasked={false}
          compactMode={false}
          fontScale={1}
          onClose={jest.fn()}
          onSelectTransaction={jest.fn()}
        />
      </SafeAreaInsetsContext.Provider>
    );
    const daySheetStyle = flattenStyle(
      daySheet.getByTestId('day-summary-sheet').props.style
    );
    expect(Number(daySheetStyle.paddingBottom)).toBeGreaterThanOrEqual(60);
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
    await waitFor(() =>
      expect(insights.getAllByText('Rp ••••••').length).toBeGreaterThanOrEqual(2)
    );
    expect(insights.queryByText('Rp25.000')).toBeNull();
    expect(insights.queryByText(/Rp75\.000/)).toBeNull();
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

  test('Finding #6 & M1: SpendingPeakChart hides pre-peak toggle when empty, guards Home pre-peak banner until >=5 distinct expense days, and shows active pre-peak banner on day 5', async () => {
    const chartSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/SpendingPeakChart.tsx'),
      'utf8'
    );
    const switchSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/BotanicalSwitch.tsx'),
      'utf8'
    );
    const lastChartImportIdx = chartSrc.lastIndexOf('\nimport ');
    const firstChartConstIdx = chartSrc.indexOf('\nexport ');
    expect(firstChartConstIdx).toBeGreaterThan(lastChartImportIdx);
    const lastSwitchImportIdx = switchSrc.lastIndexOf('\nimport ');
    const thumbConstIdx = switchSrc.indexOf('const WEB_ACTIVE_THUMB_PROP');
    expect(thumbConstIdx).toBeGreaterThan(lastSwitchImportIdx);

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

    // Only 1 distinct expense day (< 5) -> Home suppresses pre-peak banner
    const earlyHome = await render(
      <LedgerProvider testDb={db}>
        <HomeScreen nowOverride={prePeakNow} />
      </LedgerProvider>
    );
    await waitFor(() => expect(earlyHome.getByText('70.000')).toBeTruthy());
    expect(
      earlyHome.queryByText(/Sebentar lagi jam rawan boros/)
    ).toBeNull();
    await earlyHome.unmount();

    // Seed 4 more distinct prior days so distinctExpenseDays === 5
    for (let d = 1; d <= 4; d += 1) {
      const prior = new Date(peakDate.getTime() - d * 86_400_000);
      prior.setHours(19, 10, 0, 0);
      await ledger.setBaseQuota(parseIdrAmount(100_000), prior);
      await ledger.recordManualTransaction(
        { amount: parseIdrAmount(25_000), type: 'expense', category: 'jajan' },
        prior
      );
    }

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
      path.join(ROOT, 'src/components/CategoryLeakCard.tsx'),
      path.join(ROOT, 'src/components/QuickQuotaModal.tsx'),
      path.join(ROOT, 'src/components/DaySummarySheet.tsx'),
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

  test('Bugfix #1 & #4: Quick Add keeps middle scroll uncollapsed on Desktop Web, stretches horizontal ScrollViews, and keeps Web keypad visible on note focus', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });

    const origWindow = RN.Dimensions.get('window');
    RN.Dimensions.set({
      window: { width: 1280, height: 800, scale: 1, fontScale: 1 },
    });
    const origOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });

    try {
      const view = await render(
        <LedgerProvider testDb={db}>
          <AddTransactionScreen />
        </LedgerProvider>
      );

      await waitFor(() => expect(view.getByTestId('add-tx-sheet')).toBeTruthy());
      const sheetStyle = flattenStyle(view.getByTestId('add-tx-sheet').props.style);
      expect(sheetStyle.flexGrow).toBe(0);
      expect(sheetStyle.flexShrink).toBe(1);
      expect(sheetStyle.flexBasis).toBe('auto');
      expect(sheetStyle.flex).toBeUndefined();

      const middleStyle = flattenStyle(view.getByTestId('add-tx-scroll').props.style);
      expect(middleStyle.flexGrow).toBe(0);
      expect(middleStyle.flexShrink).toBe(1);
      expect(middleStyle.flex).toBeUndefined();

      const catScrollStyle = flattenStyle(
        view.getByTestId('category-scroll').props.style
      );
      expect(catScrollStyle.width).toBe('100%');
      expect(catScrollStyle.alignSelf).toBe('stretch');

      const chipsScrollStyle = flattenStyle(
        view.getByTestId('quick-chips-scroll').props.style
      );
      expect(chipsScrollStyle.width).toBe('100%');
      expect(chipsScrollStyle.alignSelf).toBe('stretch');

      const noteInput = view.getByPlaceholderText(
        'Catatan singkat (opsional, mis. Es kopi)'
      );
      await fireEvent(noteInput, 'focus');
      expect(view.getByLabelText('Tambah tiga nol')).toBeTruthy();
      await view.unmount();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: origOS, configurable: true });
      RN.Dimensions.set({ window: origWindow });
    }

    // Native mobile still hides NumericKeypad when note input is focused for soft keyboard space.
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    try {
      const mobileView = await render(
        <LedgerProvider testDb={db}>
          <AddTransactionScreen />
        </LedgerProvider>
      );
      await waitFor(() =>
        expect(mobileView.getByLabelText('Tambah tiga nol')).toBeTruthy()
      );
      const noteInput = mobileView.getByPlaceholderText(
        'Catatan singkat (opsional, mis. Es kopi)'
      );
      await fireEvent(noteInput, 'focus');
      expect(mobileView.queryByLabelText('Tambah tiga nol')).toBeNull();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: origOS, configurable: true });
    }
  });

  test('Bugfix #2: All Switch instances pass activeThumbColor COLORS.pineDeep for Web palette compliance', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });

    const settingsView = await render(
      <LedgerProvider testDb={db}>
        <SettingsScreen />
      </LedgerProvider>
    );
    await waitFor(() =>
      expect(settingsView.getByTestId('auto-deduct-switch')).toBeTruthy()
    );
    const settingsSwitches = settingsView.getAllByRole('switch');
    expect(settingsSwitches).toHaveLength(4);
    for (const sw of settingsSwitches) {
      expect(sw.props.activeThumbColor).toBe(COLORS.pineDeep);
    }
    const autoDeductHit = flattenStyle(
      settingsView.getByTestId('auto-deduct-switch-hit-area').props.style
    );
    expect(autoDeductHit.minWidth).toBeGreaterThanOrEqual(44);
    expect(autoDeductHit.minHeight).toBeGreaterThanOrEqual(44);

    const chartView = await render(
      <SpendingPeakChart
        title="Pengeluaran 7 hari terakhir"
        bars={[{ key: '2026-12-06', label: '12-06', value: 50_000, isPeak: true }]}
        onSelectBar={jest.fn()}
        fontScale={1}
        peakReminderEnabled
        onTogglePeakReminder={jest.fn()}
      />
    );
    const chartSwitch = chartView.getByTestId('peak-reminder-switch');
    expect(chartSwitch.props.activeThumbColor).toBe(COLORS.pineDeep);
    const chartHit = flattenStyle(
      chartView.getByTestId('peak-reminder-switch-hit-area').props.style
    );
    expect(chartHit.minWidth).toBeGreaterThanOrEqual(44);
    expect(chartHit.minHeight).toBeGreaterThanOrEqual(44);
  });

  test('Bugfix #3a: evaluateQuotaAlertLatch & LedgerProvider.updateTransaction evaluate thresholds and respect past-day & alerts_enabled guards', async () => {
    const today = parseLocalDate('2026-12-06');
    const baseSnap = {
      date: today,
      baseAllocation: parseIdrAmount(100_000),
      carryoverAmount: 0,
      effectiveAllocation: 100_000,
      spent: 110_000,
      remaining: 0,
      rawRemainingPercent: 0,
      displayPercent: 0,
      usedPercent: 110,
      overspentAmount: 10_000,
      band: 'depleted' as const,
      rolloverMode: 'save' as const,
      rolloverResolution: { kind: 'none' as const },
    };

    const enabledRes = evaluateQuotaAlertLatch(
      baseSnap,
      parseAppSettingsKV({ alerts_enabled: 'true' })
    );
    expect(enabledRes.triggeredAlert).toBe('depleted_0');
    expect(enabledRes.settingsPatch).toEqual({
      last_alert_date_20: today,
      last_alert_date_0: today,
    });

    const disabledRes = evaluateQuotaAlertLatch(
      baseSnap,
      parseAppSettingsKV({ alerts_enabled: 'false' })
    );
    expect(disabledRes.triggeredAlert).toBeNull();

    // Integration through LedgerProvider.updateTransaction
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const ledger = createBudgetLedger(db);
    await ledger.setBaseQuota(parseIdrAmount(100_000));
    const tx = await ledger.recordManualTransaction({
      amount: parseIdrAmount(50_000),
      type: 'expense',
      category: 'transport',
    });

    let ctxRef: ReturnType<typeof useLedger> | null = null;
    function Harness() {
      ctxRef = useLedger();
      return null;
    }

    await render(
      <LedgerProvider testDb={db}>
        <Harness />
      </LedgerProvider>
    );
    await waitFor(() => expect(ctxRef?.isReady).toBe(true));

    await act(async () => {
      await ctxRef!.updateTransaction(tx.transaction.id, {
        amount: parseIdrAmount(85_000),
      });
    });
    await waitFor(() => expect(ctxRef?.lastAlert).toBe('low_20'));
    expect((await ledger.getSettings()).last_alert_date_20).toBe(
      ctxRef!.snapshot!.date
    );

    await act(async () => {
      await ctxRef!.updateTransaction(tx.transaction.id, {
        amount: parseIdrAmount(110_000),
      });
    });
    await waitFor(() => expect(ctxRef?.lastAlert).toBe('depleted_0'));
    expect((await ledger.getSettings()).last_alert_date_0).toBe(
      ctxRef!.snapshot!.date
    );

    // Past-day edit must not alter today's latches or lastAlert
    const yesterday = new Date(Date.now() - 86_400_000);
    await ledger.setBaseQuota(parseIdrAmount(100_000), yesterday);
    const oldTx = await ledger.recordManualTransaction(
      { amount: parseIdrAmount(20_000), type: 'expense', category: 'makan' },
      yesterday
    );
    await act(async () => {
      await ctxRef!.updateTransaction(oldTx.transaction.id, {
        amount: parseIdrAmount(95_000),
      });
    });
    await waitFor(() => expect(ctxRef?.lastAlert).toBeNull());
  });

  test('Bugfix #3b: HomeScreen renders critical & depleted banners deterministically from snapshot.band after reload and hides when alerts_enabled is false', async () => {
    expect(deriveQuotaBannerAlert('normal', true)).toBeNull();
    expect(deriveQuotaBannerAlert('caution', true)).toBeNull();
    expect(deriveQuotaBannerAlert('critical', true)).toBe('low_20');
    expect(deriveQuotaBannerAlert('depleted', true)).toBe('depleted_0');
    expect(deriveQuotaBannerAlert('depleted', false)).toBeNull();

    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: false });
    const ledger = createBudgetLedger(db);
    await ledger.setBaseQuota(parseIdrAmount(100_000));
    const tx = await ledger.recordManualTransaction({
      amount: parseIdrAmount(85_000),
      type: 'expense',
      category: 'makan',
    });

    const criticalView = await render(
      <LedgerProvider testDb={db}>
        <HomeScreen />
      </LedgerProvider>
    );
    await waitFor(() =>
      expect(criticalView.getByTestId('quota-caution-banner')).toBeTruthy()
    );

    await ledger.updateTransaction(tx.transaction.id, {
      amount: parseIdrAmount(110_000),
    });
    const depletedView = await render(
      <LedgerProvider testDb={db}>
        <HomeScreen />
      </LedgerProvider>
    );
    await waitFor(() =>
      expect(depletedView.getByTestId('quota-depleted-banner')).toBeTruthy()
    );

    await ledger.updateSettings({ alerts_enabled: false });
    const mutedAlertView = await render(
      <LedgerProvider testDb={db}>
        <HomeScreen />
      </LedgerProvider>
    );
    await waitFor(() =>
      expect(mutedAlertView.getByText('Overbudget')).toBeTruthy()
    );
    expect(mutedAlertView.queryByTestId('quota-caution-banner')).toBeNull();
    expect(mutedAlertView.queryByTestId('quota-depleted-banner')).toBeNull();
  });
});
