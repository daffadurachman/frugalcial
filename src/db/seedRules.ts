import type { TransactionType } from '../domain/types';

export interface SeedParserRule {
  readonly rule_id: string;
  readonly package_name: string;
  readonly display_name: string;
  readonly tx_type: TransactionType;
  readonly regex_pattern: string;
  readonly ignore_pattern: string | null;
  readonly rule_version: number;
}

export const DEFAULT_SEED_RULES: readonly SeedParserRule[] = [
  {
    rule_id: 'bca-mobile-debit',
    package_name: 'com.bca',
    display_name: 'BCA Mobile',
    tx_type: 'expense',
    regex_pattern:
      '(?:Pembayaran|Transfer|QRIS|Debit)\\s+(?:berhasil\\s+)?(?:sebesar\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)',
    ignore_pattern: '(?:diskon|cashback|promo|voucher|otp|kode akses)',
    rule_version: 1,
  },
  {
    rule_id: 'mandiri-livin-debit',
    package_name: 'id.bmri.livin',
    display_name: 'Livin by Mandiri',
    tx_type: 'expense',
    regex_pattern:
      '(?:Transaksi|Pembayaran|QRIS|Transfer)\\s+(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)\\s+(?:berhasil|sukses)',
    ignore_pattern: '(?:diskon|cashback|promo|voucher|poin)',
    rule_version: 1,
  },
  {
    rule_id: 'bri-brimo-debit',
    package_name: 'id.co.bri.brimo',
    display_name: 'BRImo',
    tx_type: 'expense',
    regex_pattern:
      '(?:Pembelian|Pembayaran|Transfer|QRIS)\\s+(?:senilai\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)\\s+(?:berhasil|sukses)',
    ignore_pattern: '(?:diskon|cashback|promo|voucher|undian)',
    rule_version: 1,
  },
  {
    rule_id: 'gopay-debit',
    package_name: 'com.gojek.app',
    display_name: 'GoPay',
    tx_type: 'expense',
    regex_pattern:
      '(?:Bayar|Pembayaran|Transfer|QRIS)\\s+(?:GoPay\\s+)?(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)',
    ignore_pattern: '(?:diskon|cashback|promo|voucher|gratis ongkir)',
    rule_version: 1,
  },
  {
    rule_id: 'dana-debit',
    package_name: 'id.dana',
    display_name: 'DANA',
    tx_type: 'expense',
    regex_pattern:
      '(?:Berhasil bayar|Pembayaran|Kirim DANA|QRIS)\\s+(?:Rp|IDR)\\s*(?<amount>[\\d.,]+)',
    ignore_pattern: '(?:diskon|cashback|promo|voucher|dana kaget)',
    rule_version: 1,
  },
];
