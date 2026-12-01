import React from 'react';
import { describe, expect, jest, test } from '@jest/globals';
import { render, fireEvent } from '@testing-library/react-native';
import { computeEffectiveFontScale } from '../../ui/accessibility';
import { TokenProgressBar } from '../TokenProgressBar';
import { ConfirmationCard } from '../ConfirmationCard';
import { TransactionRow } from '../TransactionRow';
import { QuickAmountInput } from '../QuickAmountInput';
import { SpendingPeakChart } from '../SpendingPeakChart';
import { parseIdrAmount } from '../../domain/idr';
import { parseLocalDate, parseLocalHour } from '../../domain/dates';
import {
  asPackageName,
  asTransactionId,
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

describe('Accessibility scaling & core components', () => {
  test('computeEffectiveFontScale caps stacked scaling at 1.5x', () => {
    expect(computeEffectiveFontScale(1.0, 'normal')).toBe(1.0);
    expect(computeEffectiveFontScale(1.0, 'large')).toBe(1.2);
    expect(computeEffectiveFontScale(1.0, 'xlarge')).toBe(1.35);
    expect(computeEffectiveFontScale(1.4, 'xlarge')).toBe(1.5);
  });

  test('TokenProgressBar renders remaining IDR, carryover breakdown, 1% floor, and overspend label', async () => {
    const baseView = await render(
      <TokenProgressBar
        snapshot={makeSnapshot({ carryoverAmount: 20_000, effectiveAllocation: 120_000, remaining: 95_000, displayPercent: 79 })}
        fontScale={1}
      />
    );
    expect(baseView.getByText('79%')).toBeTruthy();
    expect(baseView.getByText('Rp95.000')).toBeTruthy();
    expect(baseView.getByText(/Rp100\.000 \+ Rp20\.000 sisa kemarin/)).toBeTruthy();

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
    expect(overspentView.getByText('120% terpakai — Over by Rp20.000')).toBeTruthy();
  });

  test('ConfirmationCard shows snippet, cross-day choice, vertical stack on 360dp@1.35x, and same-day Confirm', async () => {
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

    const actionRow = crossDayView.getByTestId('confirmation-actions');
    const styleFlat = Array.isArray(actionRow.props.style)
      ? Object.assign({}, ...actionRow.props.style)
      : actionRow.props.style;
    expect(styleFlat.flexDirection).toBe('column');

    await fireEvent.press(crossDayView.getByText('Masuk kuota hari ini'));
    expect(onConfirm).toHaveBeenCalledWith(expect.anything(), 'today_quota');

    await fireEvent.press(crossDayView.getByText('Catat di 2026-11-30'));
    expect(onConfirm).toHaveBeenCalledWith(expect.anything(), 'original_date');

    await fireEvent.press(crossDayView.getByText('Ignore'));
    expect(onIgnore).toHaveBeenCalledTimes(1);

    const sameDayView = await render(
      <ConfirmationCard
        transaction={makePendingTx({ budgetDate: parseLocalDate('2026-12-01') })}
        todayDate={parseLocalDate('2026-12-01')}
        viewportWidth={400}
        effectiveFontScale={1.0}
        onConfirm={onConfirm}
        onIgnore={onIgnore}
        onEditConfirm={onEditConfirm}
        onMutePackage={onMute}
      />
    );
    await fireEvent.press(sameDayView.getByText('Confirm'));
    expect(onConfirm).toHaveBeenCalledTimes(3);
  });

  test('TransactionRow wraps at >=1.2x scale and keeps 44dp minHeight in Compact Mode', async () => {
    const { getByTestId } = await render(
      <TransactionRow
        transaction={{
          ...makePendingTx(),
          status: 'confirmed',
        }}
        effectiveFontScale={1.2}
        compactMode
      />
    );
    const row = getByTestId('transaction-row');
    const styleFlat = Array.isArray(row.props.style)
      ? Object.assign({}, ...row.props.style)
      : row.props.style;
    expect(styleFlat.minHeight).toBeGreaterThanOrEqual(44);
    expect(getByTestId('transaction-row-wrapped')).toBeTruthy();
  });

  test('QuickAmountInput applies preset IDR chips cleanly', async () => {
    const onChange = jest.fn();
    const { getByText } = await render(
      <QuickAmountInput value="10000" onChangeValue={onChange} fontScale={1} />
    );

    await fireEvent.press(getByText('+5rb'));
    expect(onChange).toHaveBeenCalledWith('15000');

    await fireEvent.press(getByText('+25rb'));
    expect(onChange).toHaveBeenCalledWith('35000');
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
  });
});
