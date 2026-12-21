import React from 'react';
import { describe, expect, jest, test } from '@jest/globals';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SettlementResultView } from '../../src/components/splitBill/SettlementResultView';
import { createNodeSqliteExecutor } from '../../src/db/__tests__/nodeSqliteAdapter';
import { migrateDatabase } from '../../src/db/migrations';
import { createBudgetLedger } from '../../src/ledger/budgetLedger';
import { migrateSplitBillDatabase } from '../../src/splitBill/storage';
import { LedgerProvider } from '../../src/ui/LedgerProvider';
import { SplitBillProvider } from '../../src/ui/SplitBillProvider';
import SplitBillScreen from '../(tabs)/split-bill';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaInsetsContext: {
    Consumer: ({ children }: { children: (v: unknown) => React.ReactNode }) =>
      children({ top: 0, right: 0, bottom: 0, left: 0 }),
    Provider: ({ children }: { children: React.ReactNode }) => children,
  },
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

describe('Split Bill screen end-to-end flow and edge cases', () => {
  test('shows settlement helper copy and a friendly zero-transfer state', async () => {
    const view = await render(
      <SettlementResultView
        settlement={{
          sessionId: 'session-1',
          sessionName: 'Makan bersama',
          participantCount: 2,
          transactionCount: 0,
          totalAmount: 0,
          balances: [
            {
              participantId: 'p1',
              name: 'Ayu',
              totalPaid: 0,
              totalShare: 0,
              netBalance: 0,
            },
            {
              participantId: 'p2',
              name: 'Bima',
              totalPaid: 0,
              totalShare: 0,
              netBalance: 0,
            },
          ],
          transfers: [],
        }}
        participants={[
          { id: 'p1', name: 'Ayu' },
          { id: 'p2', name: 'Bima' },
        ]}
        transactions={[]}
        readOnly={false}
        fontScale={1}
        onBack={jest.fn()}
      />
    );

    expect(
      view.getByText('Total pengeluaran yang perlu dibagi bersama')
    ).toBeTruthy();
    expect(
      view.getByText(
        'Cara paling praktis buat melunasi semua patungan tanpa ribet.'
      )
    ).toBeTruthy();
    expect(
      view.getByText(
        'Perbandingan uang yang sudah ditalangi dan porsi masing-masing.'
      )
    ).toBeTruthy();
    expect(
      view.getByText('Semua nota yang ikut dihitung dalam sesi ini.')
    ).toBeTruthy();
    expect(
      view.getByText('Semuanya sudah pas! Tidak ada yang perlu transfer lagi.')
    ).toBeTruthy();
    expect(view.getAllByText('Sudah impas')).toHaveLength(2);
  });

  test('creates session, enforces validations, handles equal & custom splits, settles, saves, and persists across reload', async () => {
    const ledgerDb = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(ledgerDb, { enableWal: false, seedDefaultRules: false });

    const splitDb = createNodeSqliteExecutor(':memory:');
    await migrateSplitBillDatabase(splitDb, false);

    const mockPickImage = jest.fn(
      async ({ capture }: { readonly capture: boolean }) => ({
        ok: true,
        dataUrl: capture
          ? 'data:image/jpeg;base64,CAMERA_MOCK'
          : 'data:image/png;base64,GALLERY_MOCK',
      })
    );

    const view = await render(
      <LedgerProvider testDb={ledgerDb}>
        <SplitBillProvider testDb={splitDb}>
          <SplitBillScreen onPickImage={mockPickImage} />
        </SplitBillProvider>
      </LedgerProvider>
    );

    await waitFor(() => expect(view.getByText('Sesi & Peserta')).toBeTruthy());
    expect(view.getByText('Transaksi & Ringkasan')).toBeTruthy();
    expect(view.queryByText('1. Sesi & Peserta')).toBeNull();
    expect(view.queryByText('2. Transaksi & Ringkasan')).toBeNull();
    expect(view.getByTestId('sb-single-column-workspace')).toBeTruthy();

    // Cannot settle empty session
    await fireEvent.press(view.getByTestId('sb-calculate-btn'));
    expect(view.getByTestId('sb-session-error')).toBeTruthy();

    // Set session name and add 1 participant -> still blocked from tx & settle
    await fireEvent.changeText(
      view.getByTestId('sb-session-name-input'),
      'Makan Kemang'
    );
    await fireEvent.changeText(
      view.getByTestId('sb-participant-name-input'),
      'Azizah'
    );
    await fireEvent.press(view.getByTestId('sb-add-participant-btn'));
    await waitFor(() => expect(view.getByText('Azizah')).toBeTruthy());

    // Duplicate participant blocked (case-insensitive)
    await fireEvent.changeText(
      view.getByTestId('sb-participant-name-input'),
      'azizah'
    );
    await fireEvent.press(view.getByTestId('sb-add-participant-btn'));
    expect(view.getByTestId('sb-participant-error')).toBeTruthy();

    // Bulk add comma-separated participants (with blank entry & duplicate)
    await fireEvent.changeText(
      view.getByTestId('sb-participant-name-input'),
      'Daffa, , Bima, daffa, TempUser'
    );
    await fireEvent.press(view.getByTestId('sb-add-participant-btn'));
    await waitFor(() => expect(view.getByText('TempUser')).toBeTruthy());
    expect(view.getByText('Daffa')).toBeTruthy();
    expect(view.getByText('Bima')).toBeTruthy();
    expect(view.getByTestId('sb-participant-notice')).toBeTruthy();
    expect(view.getByTestId('sb-participant-name-input').props.value).toBe('');

    // Remove unused participant before finalizing
    await fireEvent.press(view.getByTestId('sb-remove-participant-TempUser'));
    await waitFor(() => expect(view.queryByText('TempUser')).toBeNull());

    // 0 transactions -> still blocked from calculating settlement
    await fireEvent.press(view.getByTestId('sb-calculate-btn'));
    expect(view.getByTestId('sb-session-error')).toBeTruthy();

    // Open Add Transaction modal (participants NOT auto-selected!)
    await fireEvent.press(view.getByTestId('sb-add-tx-btn'));
    await waitFor(() => expect(view.getByTestId('split-bill-tx-modal')).toBeTruthy());
    expect(view.getByText('Peserta yang Ikut Ditagih (0/3)')).toBeTruthy();

    // Tx 1: Azizah pays 100,000 for Daffa & Bima only (Azizah excluded), Equal Split
    await fireEvent.changeText(view.getByTestId('sb-tx-name-input'), 'GrabCar');
    await fireEvent.changeText(view.getByTestId('sb-tx-amount-input'), '100000');
    await fireEvent.press(view.getByTestId('sb-payer-Azizah'));
    await fireEvent.press(view.getByTestId('sb-part-Daffa'));
    await fireEvent.press(view.getByTestId('sb-part-Bima'));

    // Attach image via Take Photo, preview, remove, then attach via Gallery
    await fireEvent.press(view.getByTestId('sb-tx-take-photo-btn'));
    await waitFor(() => expect(view.getByTestId('sb-tx-image-preview')).toBeTruthy());
    await fireEvent.press(view.getByTestId('sb-tx-remove-image-btn'));
    await waitFor(() => expect(view.queryByTestId('sb-tx-image-preview')).toBeNull());
    await fireEvent.press(view.getByTestId('sb-tx-choose-gallery-btn'));
    await waitFor(() => expect(view.getByTestId('sb-tx-image-preview')).toBeTruthy());

    await fireEvent.press(view.getByTestId('sb-tx-save-btn'));

    await waitFor(() => expect(view.getByText('GrabCar')).toBeTruthy());
    expect(view.getByTestId('sb-total-expense').props.children).toBe('Rp100.000');
    expect(view.getByLabelText('Lihat foto transaksi GrabCar')).toBeTruthy();

    // Open image viewer from active transaction list and close it
    await fireEvent.press(view.getByLabelText('Lihat foto transaksi GrabCar'));
    await waitFor(() => expect(view.getByTestId('sb-image-viewer-modal')).toBeTruthy());
    await fireEvent.press(view.getByTestId('sb-image-viewer-close'));
    await waitFor(() => expect(view.queryByTestId('sb-image-viewer-modal')).toBeNull());

    // Removing Azizah while used in GrabCar is blocked cleanly
    await fireEvent.press(view.getByTestId('sb-remove-participant-Azizah'));
    await waitFor(() => expect(view.getByTestId('sb-participant-error')).toBeTruthy());

    // Tx 2: Daffa pays 50,000 for Azizah & Daffa, Custom Split
    await fireEvent.press(view.getByTestId('sb-add-tx-btn'));
    await waitFor(() => expect(view.getByTestId('split-bill-tx-modal')).toBeTruthy());
    await fireEvent.changeText(view.getByTestId('sb-tx-name-input'), 'Kopi');
    await fireEvent.changeText(view.getByTestId('sb-tx-amount-input'), '50000');
    await fireEvent.press(view.getByTestId('sb-payer-Daffa'));
    await fireEvent.press(view.getByTestId('sb-part-Azizah'));
    await fireEvent.press(view.getByTestId('sb-part-Daffa'));
    await fireEvent.press(view.getByTestId('sb-method-custom'));

    // Mismatched custom split -> blocked with validation error
    await fireEvent.changeText(view.getByTestId('sb-custom-alloc-Azizah'), '20000');
    await fireEvent.changeText(view.getByTestId('sb-custom-alloc-Daffa'), '20000');
    await fireEvent.press(view.getByTestId('sb-tx-save-btn'));
    await waitFor(() => expect(view.getByTestId('sb-tx-error')).toBeTruthy());

    // Negative custom split -> blocked
    await fireEvent.changeText(view.getByTestId('sb-custom-alloc-Azizah'), '-5000');
    await fireEvent.changeText(view.getByTestId('sb-custom-alloc-Daffa'), '55000');
    await fireEvent.press(view.getByTestId('sb-tx-save-btn'));
    await waitFor(() => expect(view.getByTestId('sb-tx-error')).toBeTruthy());

    // Valid custom split: Azizah 30,000, Daffa 20,000
    await fireEvent.changeText(view.getByTestId('sb-custom-alloc-Azizah'), '30000');
    await fireEvent.changeText(view.getByTestId('sb-custom-alloc-Daffa'), '20000');
    await fireEvent.press(view.getByTestId('sb-tx-save-btn'));

    await waitFor(() => expect(view.getByText('Kopi')).toBeTruthy());
    expect(view.getByTestId('sb-total-expense').props.children).toBe('Rp150.000');

    // Tx 3: Add temporary transaction, edit it, then delete it
    await fireEvent.press(view.getByTestId('sb-add-tx-btn'));
    await waitFor(() => expect(view.getByTestId('split-bill-tx-modal')).toBeTruthy());
    await fireEvent.changeText(view.getByTestId('sb-tx-name-input'), 'Parkir');
    await fireEvent.changeText(view.getByTestId('sb-tx-amount-input'), '10000');
    await fireEvent.press(view.getByTestId('sb-payer-Bima'));
    await fireEvent.press(view.getByTestId('sb-part-Azizah'));
    await fireEvent.press(view.getByTestId('sb-tx-save-btn'));
    await waitFor(() => expect(view.getByText('Parkir')).toBeTruthy());
    expect(view.getByTestId('sb-total-expense').props.children).toBe('Rp160.000');

    await fireEvent.press(view.getByLabelText('Edit transaksi Parkir'));
    await waitFor(() => expect(view.getByTestId('split-bill-tx-modal')).toBeTruthy());
    await fireEvent.changeText(view.getByTestId('sb-tx-name-input'), 'Parkir Mall');
    await fireEvent.changeText(view.getByTestId('sb-tx-amount-input'), '15000');
    await fireEvent.press(view.getByTestId('sb-tx-save-btn'));
    await waitFor(() => expect(view.getByText('Parkir Mall')).toBeTruthy());
    expect(view.getByTestId('sb-total-expense').props.children).toBe('Rp165.000');

    await fireEvent.press(view.getByLabelText('Hapus transaksi Parkir Mall'));
    await waitFor(() => expect(view.queryByText('Parkir Mall')).toBeNull());
    expect(view.getByTestId('sb-total-expense').props.children).toBe('Rp150.000');

    // Calculate Settlement:
    // Azizah: paid 100k, share 30k => +70k
    // Daffa:  paid 50k,  share 70k => -20k
    // Bima:   paid 0,    share 50k => -50k
    await fireEvent.press(view.getByTestId('sb-calculate-btn'));
    await waitFor(() => expect(view.getByTestId('sb-hero-summary')).toBeTruthy());
    expect(view.getByText('+Rp70.000')).toBeTruthy();
    expect(view.getByText('-Rp20.000')).toBeTruthy();
    expect(view.getByText('-Rp50.000')).toBeTruthy();

    // Finish & Save to History
    await fireEvent.press(view.getByTestId('sb-finish-save-btn'));
    await waitFor(() => expect(view.getByTestId('sb-saved-notice')).toBeTruthy());
    expect(view.getByText('Riwayat (1)')).toBeTruthy();
    expect(view.getByText('Arsip Selesai')).toBeTruthy();

    // Re-mount SplitBillProvider with same SQLite DB (simulating browser refresh)
    const reloadedView = await render(
      <LedgerProvider testDb={ledgerDb}>
        <SplitBillProvider testDb={splitDb}>
          <SplitBillScreen />
        </SplitBillProvider>
      </LedgerProvider>
    );
    await waitFor(() => expect(reloadedView.getByText('Riwayat (1)')).toBeTruthy());
    await fireEvent.press(reloadedView.getByTestId('sb-tab-history'));
    await waitFor(() => expect(reloadedView.getByText('Makan Kemang')).toBeTruthy());

    // Open read-only history detail and verify attached image is viewable
    await fireEvent.press(reloadedView.getByText('Makan Kemang'));
    await waitFor(() => expect(reloadedView.getByText('Arsip Selesai')).toBeTruthy());
    expect(reloadedView.getByText('GrabCar')).toBeTruthy();
    expect(reloadedView.getByText('Kopi')).toBeTruthy();
    expect(reloadedView.getByLabelText('Lihat foto transaksi GrabCar')).toBeTruthy();

    // Main personal finance ledger remains completely untouched
    const ledger = createBudgetLedger(ledgerDb);
    expect(await ledger.getTodayTransactions()).toHaveLength(0);
    expect((await ledger.getQuotaSnapshot()).spent).toBe(0);
  });
});
