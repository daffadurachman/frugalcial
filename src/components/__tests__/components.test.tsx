import React from 'react';
import { describe, expect, jest, test } from '@jest/globals';
import { render, fireEvent } from '@testing-library/react-native';
import { computeEffectiveFontScale } from '../../ui/accessibility';
import { TokenProgressBar } from '../TokenProgressBar';
import { DateStrip } from '../DateStrip';
import { ConfirmationCard } from '../ConfirmationCard';
import { TransactionRow } from '../TransactionRow';
import { QuickAmountInput } from '../QuickAmountInput';
import { applyKeypadDigit, NumericKeypad } from '../NumericKeypad';
import { SpendingPeakChart } from '../SpendingPeakChart';
import { CategoryLeakCard } from '../CategoryLeakCard';
import { parseIdrAmount } from '../../domain/idr';
import { parseLocalDate, parseLocalHour } from '../../domain/dates';
import {
  asPackageName,
  asTransactionId,
  type DayStripItem,
  type NotificationTransaction,
  type QuotaSnapshot,
} from '../../domain/types';

function makeSnapshot(overrides: Partial<QuotaSnapshot> = {}): QuotaSnapshot {
  return {
    date: parseLocalDate('2026-12-01'),
    baseAllocation: parseIdrAmount(100_000),
    carryoverAmount: 0,
    effectiveAllocation: 100_000,
    spent: 25_000,
    remaining: 75_000,
    rawRemainingPercent: 75,
    displayPercent: 75,
    usedPercent: 25,
    overspentAmount: 0,
    band: 'normal',
    rolloverMode: 'save',
    rolloverResolution: { kind: 'none' },
    ...overrides,
  };
}

function makePendingTx(
  overrides: Partial<NotificationTransaction> = {}
): NotificationTransaction {
  return {
    id: asTransactionId('tx-pending-1'),
    amount: parseIdrAmount(50_000),
    type: 'expense',
    source: 'notification',
    sourceApp: 'BCA Mobile',
    sourcePackage: asPackageName('com.bca'),
    rawPayload: 'Pembayaran QRIS Rp50.000 di Kopi Kenangan',
    category: 'jajan',
    note: 'Pembayaran QRIS Rp50.000 di Kopi Kenangan',
    status: 'pending',
    budgetDate: parseLocalDate('2026-12-01'),
    localHour: parseLocalHour(14),
    createdAtMs: 1796090000000,
    ...overrides,
  };
}

describe('Accessibility scaling & core Botanical components', () => {
  test('computeEffectiveFontScale caps stacked scaling at 1.5x', () => {
    expect(computeEffectiveFontScale(1.0, 'normal')).toBe(1.0);
    expect(computeEffectiveFontScale(1.0, 'large')).toBe(1.2);
    expect(computeEffectiveFontScale(1.0, 'xlarge')).toBe(1.35);
    expect(computeEffectiveFontScale(1.4, 'xlarge')).toBe(1.5);
  });

  test('TokenProgressBar renders Pocket Card hero IDR, Safe Savings badge, privacy mask, Overbudget label, and quick actions', async () => {
    const onTogglePrivacy = jest.fn();
    const onPressExpense = jest.fn();
    const onPressIncome = jest.fn();

    const baseView = await render(
      <TokenProgressBar
        snapshot={makeSnapshot({
          carryoverAmount: 20_000,
          effectiveAllocation: 120_000,
          remaining: 95_000,
          displayPercent: 79,
        })}
        fontScale={1}
        savingsBalance={185_000}
        privacyMasked={false}
        onTogglePrivacy={onTogglePrivacy}
        onPressExpense={onPressExpense}
        onPressIncome={onPressIncome}
      />
    );
    expect(baseView.getByText('Aman')).toBeTruthy();
    expect(baseView.getByText('79%')).toBeTruthy();
    expect(baseView.getByText('95.000')).toBeTruthy();
    expect(baseView.getByText(/Safe Savings Rp185\.000/)).toBeTruthy();
    expect(baseView.getByText(/Rp100\.000 \+ Rp20\.000 sisa kemarin/)).toBeTruthy();

    await fireEvent.press(baseView.getByTestId('privacy-toggle-btn'));
    expect(onTogglePrivacy).toHaveBeenCalledTimes(1);
    const privacyBtnStyle = Array.isArray(
      baseView.getByTestId('privacy-toggle-btn').props.style
    )
      ? Object.assign({}, ...baseView.getByTestId('privacy-toggle-btn').props.style)
      : baseView.getByTestId('privacy-toggle-btn').props.style;
    expect(privacyBtnStyle.width).toBeGreaterThanOrEqual(44);
    expect(privacyBtnStyle.height).toBeGreaterThanOrEqual(44);

    await fireEvent.press(baseView.getByText('Pengeluaran'));
    expect(onPressExpense).toHaveBeenCalledTimes(1);

    await fireEvent.press(baseView.getByText('Pemasukan'));
    expect(onPressIncome).toHaveBeenCalledTimes(1);

    const maskedView = await render(
      <TokenProgressBar
        snapshot={makeSnapshot({ remaining: 95_000, displayPercent: 79 })}
        fontScale={1}
        privacyMasked
      />
    );
    expect(maskedView.getByText('Rp ••••••')).toBeTruthy();

    const overspentView = await render(
      <TokenProgressBar
        snapshot={makeSnapshot({
          spent: 120_000,
          remaining: 0,
          displayPercent: 0,
          usedPercent: 120,
          overspentAmount: 20_000,
          band: 'depleted',
        })}
        fontScale={1}
      />
    );
    expect(overspentView.getByText('0%')).toBeTruthy();
    expect(overspentView.getByText('Overbudget')).toBeTruthy();
    expect(overspentView.getByText('120% terpakai — Overbudget Rp20.000')).toBeTruthy();
  });

  test('DateStrip renders 5 day pills, highlights today in Matcha Pill, and displays non-punitive 7-day ratio', async () => {
    const items: DayStripItem[] = [
      { date: parseLocalDate('2026-11-28'), isToday: false, isFuture: false, status: 'controlled', spent: 40_000, effectiveAllocation: 100_000 },
      { date: parseLocalDate('2026-11-29'), isToday: false, isFuture: false, status: 'overbudget', spent: 120_000, effectiveAllocation: 100_000 },
      { date: parseLocalDate('2026-11-30'), isToday: false, isFuture: false, status: 'controlled', spent: 60_000, effectiveAllocation: 100_000 },
      { date: parseLocalDate('2026-12-01'), isToday: true, isFuture: false, status: 'controlled', spent: 25_000, effectiveAllocation: 100_000 },
      { date: parseLocalDate('2026-12-02'), isToday: false, isFuture: true, status: 'none', spent: 0, effectiveAllocation: null },
    ];

    const onSelectDate = jest.fn();
    const view = await render(
      <DateStrip
        items={items}
        controlledDaysLast7={5}
        trackedDaysLast7={7}
        fontScale={1}
        onSelectDate={onSelectDate}
      />
    );

    expect(view.getByText('5 dari 7 hari terakhir sesuai kuota')).toBeTruthy();
    const todayPill = view.getByTestId('date-pill-2026-12-01');
    const styleFlat = Array.isArray(todayPill.props.style)
      ? Object.assign({}, ...todayPill.props.style)
      : todayPill.props.style;
    expect(styleFlat.backgroundColor).toBe('#A0DF74');

    await fireEvent.press(view.getByTestId('date-pill-2026-11-30'));
    expect(onSelectDate).toHaveBeenCalledWith(items[2]);

    onSelectDate.mockClear();
    await fireEvent.press(todayPill);
    expect(onSelectDate).not.toHaveBeenCalled();
  });

  test('ConfirmationCard uses Indonesian actions, collapses mute/edit into overflow menu, and stacks vertically at 360dp@1.35x', async () => {
    const onConfirm = jest.fn();
    const onIgnore = jest.fn();
    const onEditConfirm = jest.fn();
    const onMute = jest.fn();

    const crossDayView = await render(
      <ConfirmationCard
        transaction={makePendingTx({ budgetDate: parseLocalDate('2026-11-30') })}
        todayDate={parseLocalDate('2026-12-01')}
        viewportWidth={360}
        effectiveFontScale={1.35}
        onConfirm={onConfirm}
        onIgnore={onIgnore}
        onEditConfirm={onEditConfirm}
        onMutePackage={onMute}
      />
    );

    expect(crossDayView.getByText('BCA Mobile')).toBeTruthy();
    expect(crossDayView.getByText('Rp50.000')).toBeTruthy();
    expect(crossDayView.getByText(/Pembayaran QRIS/)).toBeTruthy();
    expect(crossDayView.getByText('2026-11-30')).toBeTruthy();
    // Mute button is collapsed until overflow menu is opened
    expect(crossDayView.queryByText(/Bisukan notifikasi/)).toBeNull();

    const actionRow = crossDayView.getByTestId('confirmation-actions');
    const styleFlat = Array.isArray(actionRow.props.style)
      ? Object.assign({}, ...actionRow.props.style)
      : actionRow.props.style;
    expect(styleFlat.flexDirection).toBe('column');

    await fireEvent.press(crossDayView.getByText('Masuk kuota hari ini'));
    expect(onConfirm).toHaveBeenCalledWith(expect.anything(), 'today_quota');

    await fireEvent.press(crossDayView.getByText('Catat di 2026-11-30'));
    expect(onConfirm).toHaveBeenCalledWith(expect.anything(), 'original_date');

    await fireEvent.press(crossDayView.getByText('Abaikan'));
    expect(onIgnore).toHaveBeenCalledTimes(1);

    await fireEvent.press(crossDayView.getByTestId('confirmation-overflow-btn'));
    expect(crossDayView.getByText('Ubah nominal & kategori')).toBeTruthy();
    await fireEvent.press(crossDayView.getByText(/Bisukan notifikasi/));
    expect(onMute).toHaveBeenCalledWith('com.bca');

    const sameDayView = await render(
      <ConfirmationCard
        transaction={makePendingTx({
          budgetDate: parseLocalDate('2026-12-01'),
          category: 'jajan',
        })}
        todayDate={parseLocalDate('2026-12-01')}
        viewportWidth={400}
        effectiveFontScale={1.0}
        onConfirm={onConfirm}
        onIgnore={onIgnore}
        onEditConfirm={onEditConfirm}
        onMutePackage={onMute}
      />
    );
    expect(sameDayView.getByText('Jajan')).toBeTruthy();
    await fireEvent.press(sameDayView.getByText('Konfirmasi'));
    expect(onConfirm).toHaveBeenCalledTimes(3);

    // Edit category in overflow menu -> Ubah nominal & kategori -> Tagihan -> Simpan & Konfirmasi
    await fireEvent.press(sameDayView.getByTestId('confirmation-overflow-btn'));
    await fireEvent.press(sameDayView.getByText('Ubah nominal & kategori'));
    await fireEvent.press(sameDayView.getByText('Tagihan'));
    await fireEvent.press(sameDayView.getByText('Simpan & Konfirmasi'));
    expect(onEditConfirm).toHaveBeenCalledWith(
      expect.anything(),
      50_000,
      'expense',
      undefined,
      'tagihan'
    );
  });

  test('TransactionRow renders Title Case category, Otomatis badge, wraps at >=1.2x, and preserves minHeight >= 48 in Compact Mode', async () => {
    const { getByTestId, getByText } = await render(
      <TransactionRow
        transaction={{
          ...makePendingTx({ note: null, category: 'jajan' }),
          status: 'confirmed',
        }}
        effectiveFontScale={1.2}
        compactMode
      />
    );
    expect(getByText('Jajan')).toBeTruthy();
    expect(getByText('Otomatis')).toBeTruthy();
    expect(getByText('-Rp50.000')).toBeTruthy();

    const row = getByTestId('transaction-row');
    const styleFlat = Array.isArray(row.props.style)
      ? Object.assign({}, ...row.props.style)
      : row.props.style;
    expect(styleFlat.minHeight).toBeGreaterThanOrEqual(48);
    expect(getByTestId('transaction-row-wrapped')).toBeTruthy();
  });

  test('NumericKeypad applyKeypadDigit prevents leading zeros and clamps MAX_IDR_AMOUNT overflow', async () => {
    expect(applyKeypadDigit('', '000')).toBe('');
    expect(applyKeypadDigit('', '0')).toBe('');
    expect(applyKeypadDigit('25', '000')).toBe('25000');
    expect(applyKeypadDigit('25000', 'backspace')).toBe('2500');
    expect(applyKeypadDigit('25000', 'clear')).toBe('');
    expect(applyKeypadDigit('999999999999', '000')).toBe('999999999999');
    expect(applyKeypadDigit('99999999999', '9')).toBe('999999999999');
    expect(applyKeypadDigit('999999999999', '1')).toBe('999999999999');

    const onKeyPress = jest.fn();
    const view = await render(<NumericKeypad onKeyPress={onKeyPress} />);
    await fireEvent.press(view.getByText('2'));
    await fireEvent.press(view.getByText('5'));
    await fireEvent.press(view.getByText('000'));
    expect(onKeyPress).toHaveBeenNthCalledWith(1, '2');
    expect(onKeyPress).toHaveBeenNthCalledWith(2, '5');
    expect(onKeyPress).toHaveBeenNthCalledWith(3, '000');
  });

  test('QuickAmountInput renders live Hero Rp, quota impact preview (Aman -> Overbudget), additive chips, and Ulang', async () => {
    const onChange = jest.fn();
    const snapshot = makeSnapshot({
      baseAllocation: parseIdrAmount(100_000),
      effectiveAllocation: 100_000,
      spent: 25_000,
      remaining: 75_000,
    });

    const normalView = await render(
      <QuickAmountInput
        value="25000"
        onChangeValue={onChange}
        fontScale={1}
        quotaSnapshot={snapshot}
        txType="expense"
      />
    );
    expect(normalView.getByText('25.000')).toBeTruthy();
    expect(normalView.getByText('Sisa kuota nanti: Rp50.000 (50%)')).toBeTruthy();

    await fireEvent.press(normalView.getByText('+5rb'));
    expect(onChange).toHaveBeenCalledWith('30000');

    await fireEvent.press(normalView.getByText('+25rb'));
    expect(onChange).toHaveBeenCalledWith('50000');

    await fireEvent.press(normalView.getByText('Ulang'));
    expect(onChange).toHaveBeenCalledWith('');

    const overView = await render(
      <QuickAmountInput
        value="100000"
        onChangeValue={onChange}
        fontScale={1}
        quotaSnapshot={snapshot}
        txType="expense"
      />
    );
    expect(overView.getByText('Akan Overbudget Rp25.000')).toBeTruthy();
  });

  test('SpendingPeakChart highlights peak bucket and fires drill-down callback', async () => {
    const onSelect = jest.fn();
    const { getByText } = await render(
      <SpendingPeakChart
        title="Pengeluaran 7 hari"
        bars={[
          { key: '2026-12-01', label: 'Sel', value: 40_000, isPeak: false },
          { key: '2026-12-04', label: 'Jum', value: 140_000, isPeak: true },
        ]}
        onSelectBar={onSelect}
        fontScale={1}
      />
    );

    expect(getByText(/Puncak: Jum \(Rp140\.000\)/)).toBeTruthy();
    await fireEvent.press(getByText('Jum'));
    expect(onSelect).toHaveBeenCalledWith('2026-12-04');

    const lockedReminder = await render(
      <SpendingPeakChart
        title="Pengeluaran 7 hari"
        bars={[{ key: '2026-12-04', label: 'Jum', value: 140_000, isPeak: true }]}
        onSelectBar={onSelect}
        fontScale={1}
        peakReminderEnabled
        onTogglePeakReminder={jest.fn()}
        distinctExpenseDays={2}
      />
    );
    expect(
      lockedReminder.getByText(
        'Notifikasi aktif otomatis setelah 5 hari tercatat (2/5 hari)'
      )
    ).toBeTruthy();
  });

  test('CategoryLeakCard renders sorted category breakdown, masks amounts under privacy mode, and triggers drill-down', async () => {
    const onSelectCategory = jest.fn();
    const view = await render(
      <CategoryLeakCard
        buckets={[
          { category: 'makan', total: 90_000, count: 2, percent: 60 },
          { category: 'jajan', total: 60_000, count: 3, percent: 40 },
        ]}
        windowDays={7}
        privacyMasked={false}
        fontScale={1}
        onSelectCategory={onSelectCategory}
      />
    );
    expect(view.getByText(/Kategori Bocor Halus/)).toBeTruthy();
    expect(view.getByText('Makan')).toBeTruthy();
    expect(view.getByText('60%')).toBeTruthy();
    expect(view.getByText('Rp90.000')).toBeTruthy();

    await fireEvent.press(view.getByText('Makan'));
    expect(onSelectCategory).toHaveBeenCalledWith('makan');

    const maskedView = await render(
      <CategoryLeakCard
        buckets={[{ category: 'makan', total: 90_000, count: 2, percent: 100 }]}
        windowDays={7}
        privacyMasked
        fontScale={1}
        onSelectCategory={onSelectCategory}
      />
    );
    expect(maskedView.queryByText('Rp90.000')).toBeNull();
    expect(maskedView.getByText('Rp ••••••')).toBeTruthy();
  });
});
