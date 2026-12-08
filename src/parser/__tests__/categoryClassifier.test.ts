import { describe, expect, test } from '@jest/globals';
import {
  CATEGORY_KEYWORD_PATTERNS,
  classifyTransactionCategory,
} from '../categoryClassifier';
import { validateRegexSafety } from '../redosValidator';

describe('On-device keyword category classifier (M2)', () => {
  test('classifies Indonesian merchants into transport, tagihan, makan, jajan', () => {
    expect(classifyTransactionCategory('Pembayaran GoRide Rp15.000 berhasil', 'expense')).toBe('transport');
    expect(classifyTransactionCategory('QRIS Rp20.000 di SPBU Pertamina', 'expense')).toBe('transport');
    expect(classifyTransactionCategory('Pembayaran Rp19.000 berhasil untuk PLN Token', 'expense')).toBe('tagihan');
    expect(classifyTransactionCategory('Beli pulsa Telkomsel Rp50.000', 'expense')).toBe('tagihan');
    expect(classifyTransactionCategory('Bayar GoPay Rp22.000 di Warteg Bahari berhasil', 'expense')).toBe('makan');
    expect(classifyTransactionCategory('QRIS Rp64.000,00 sukses di Bakmi GM', 'expense')).toBe('makan');
    expect(classifyTransactionCategory('Transaksi Rp28.500 berhasil di Kopi Kenangan', 'expense')).toBe('jajan');
    expect(classifyTransactionCategory('Berhasil bayar Rp12.000 di Alfamidi', 'expense')).toBe('jajan');
  });

  test('person-to-person transfers fall back to lainnya, unknown merchants to jajan', () => {
    expect(classifyTransactionCategory('Transfer Rp150.000 ke RINA berhasil', 'expense')).toBe('lainnya');
    expect(classifyTransactionCategory('Kirim DANA Rp85.000 berhasil ke Siti', 'expense')).toBe('lainnya');
    expect(classifyTransactionCategory('QRIS Rp14.500 berhasil dibayar', 'expense')).toBe('jajan');
  });

  test('income always maps to lainnya and word boundaries avoid false hits', () => {
    expect(classifyTransactionCategory('Dana masuk Rp500.000 dari Warung', 'income')).toBe('lainnya');
    // "total" must not trigger the "tol" transport keyword.
    expect(classifyTransactionCategory('Total belanja Rp30.000 berhasil', 'expense')).toBe('jajan');
  });

  test('every category keyword pattern passes the static ReDoS validator', () => {
    const patterns = Object.values(CATEGORY_KEYWORD_PATTERNS);
    expect(patterns.length).toBeGreaterThanOrEqual(5);
    for (const pattern of patterns) {
      expect(validateRegexSafety(pattern).safe).toBe(true);
    }
  });
});
