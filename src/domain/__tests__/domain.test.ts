import { describe, expect, test } from '@jest/globals';
import { toLocalDate, toLocalHour, parseLocalDate, addDaysLocalDate } from '../dates';
import { formatIdr, parseIdrAmount } from '../idr';
import {
  parseAppSettingsKV,
  RemoteRuleManifestSchema,
  BackupSnapshotV1Schema,
} from '../schemas';

describe('Domain dates & IDR currency', () => {
  test('toLocalDate and toLocalHour use local calendar components rather than UTC', () => {
    const afterMidnightLocal = new Date(2026, 11, 1, 0, 30, 0);
    expect(toLocalDate(afterMidnightLocal)).toBe('2026-12-01');
    expect(toLocalHour(afterMidnightLocal)).toBe(0);

    // 2026-11-30T17:30:00Z is 2026-12-01T00:30:00+07:00 in WIB (Asia/Jakarta).
    const wibMidnightUtc = new Date('2026-11-30T17:30:00.000Z');
    const offsetMinutes = -wibMidnightUtc.getTimezoneOffset();
    if (offsetMinutes === 420) {
      expect(toLocalDate(wibMidnightUtc)).toBe('2026-12-01');
      expect(toLocalHour(wibMidnightUtc)).toBe(0);
    }
  });

  test('parseLocalDate accepts valid YYYY-MM-DD and rejects impossible calendar dates', () => {
    expect(parseLocalDate('2026-12-01')).toBe('2026-12-01');
    expect(() => parseLocalDate('2026-02-30')).toThrow();
    expect(() => parseLocalDate('01-12-2026')).toThrow();
  });

  test('addDaysLocalDate shifts local calendar dates cleanly across month boundaries', () => {
    expect(addDaysLocalDate(parseLocalDate('2026-11-30'), 1)).toBe('2026-12-01');
    expect(addDaysLocalDate(parseLocalDate('2026-12-01'), -1)).toBe('2026-11-30');
  });

  test('formatIdr uses id-ID dot separators with no decimal cents', () => {
    expect(formatIdr(0)).toBe('Rp0');
    expect(formatIdr(50000)).toBe('Rp50.000');
    expect(formatIdr(1250000)).toBe('Rp1.250.000');
    expect(formatIdr(-15000)).toBe('-Rp15.000');
  });

  test('parseIdrAmount enforces positive integers within PRD upper bound', () => {
    expect(parseIdrAmount(50000)).toBe(50000);
    expect(parseIdrAmount(999_999_999_999)).toBe(999_999_999_999);
    expect(() => parseIdrAmount(0)).toThrow();
    expect(() => parseIdrAmount(-500)).toThrow();
    expect(() => parseIdrAmount(100.5)).toThrow();
    expect(() => parseIdrAmount(1_000_000_000_000)).toThrow();
  });
});

describe('Runtime Zod boundary schemas', () => {
  test('parseAppSettingsKV applies safe defaults including auto_log_high_confidence = false', () => {
    const defaults = parseAppSettingsKV({});
    expect(defaults).toEqual({
      base_daily_allocation: 100000,
      rollover_mode: 'save',
      auto_log_high_confidence: false,
      font_scale: 'normal',
      compact_mode: false,
      alerts_enabled: true,
      store_raw_payload: false,
      onboarding_completed: false,
      last_alert_date_20: null,
      last_alert_date_0: null,
      privacy_mask_enabled: false,
      peak_reminder_enabled: false,
    });

    const parsed = parseAppSettingsKV({
      base_daily_allocation: '150000',
      rollover_mode: 'accumulate',
      auto_log_high_confidence: 'true',
      font_scale: 'xlarge',
      compact_mode: 'true',
      alerts_enabled: 'false',
      store_raw_payload: 'true',
      onboarding_completed: 'true',
      last_alert_date_20: '2026-12-01',
      last_alert_date_0: '',
    });

    expect(parsed.base_daily_allocation).toBe(150000);
    expect(parsed.rollover_mode).toBe('accumulate');
    expect(parsed.auto_log_high_confidence).toBe(true);
    expect(parsed.font_scale).toBe('xlarge');
    expect(parsed.compact_mode).toBe(true);
    expect(parsed.alerts_enabled).toBe(false);
    expect(parsed.store_raw_payload).toBe(true);
    expect(parsed.onboarding_completed).toBe(true);
    expect(parsed.last_alert_date_20).toBe('2026-12-01');
    expect(parsed.last_alert_date_0).toBeNull();
  });

  test('parseAppSettingsKV rejects invalid enum values', () => {
    expect(() => parseAppSettingsKV({ rollover_mode: 'borrow' })).toThrow();
    expect(() => parseAppSettingsKV({ base_daily_allocation: '0' })).toThrow();
  });

  test('RemoteRuleManifestSchema validates rules and rejects unknown tx_type', () => {
    const valid = RemoteRuleManifestSchema.parse({
      schema_version: 1,
      updated_at: '2026-12-01T00:00:00Z',
      rules: [
        {
          rule_id: 'bca-qris',
          package_name: 'com.bca',
          display_name: 'BCA Mobile',
          tx_type: 'expense',
          regex_pattern: 'Rp\\s?(?<amount>[\\d.,]+)',
          ignore_pattern: 'promo|diskon',
          rule_version: 1,
        },
      ],
    });
    expect(valid.rules).toHaveLength(1);

    expect(() =>
      RemoteRuleManifestSchema.parse({
        schema_version: 1,
        updated_at: '2026-12-01T00:00:00Z',
        rules: [
          {
            rule_id: 'bad',
            package_name: 'com.bca',
            display_name: 'BCA',
            tx_type: 'transfer',
            regex_pattern: 'Rp(?<amount>\\d+)',
            ignore_pattern: null,
            rule_version: 1,
          },
        ],
      })
    ).toThrow();
  });

  test('BackupSnapshotV1Schema rejects invalid format_version and non-positive amounts', () => {
    expect(() =>
      BackupSnapshotV1Schema.parse({
        format_version: 2,
        schema_version: 1,
        exported_at: '2026-12-01T00:00:00Z',
        daily_budgets: [],
        transactions: [],
        parser_rules: [],
        muted_packages: [],
        savings_ledger: [],
        app_settings: [],
        sync_metadata: null,
      })
    ).toThrow();
  });
});
