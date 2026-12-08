import { describe, expect, test } from '@jest/globals';
import { normalizeIdrAmount } from '../idrNormalizer';
import { validateRegexSafety } from '../redosValidator';
import { parseNotification } from '../notificationParser';
import defaultRules from '../defaultRules.json';
import corpusFixtures from '../corpusFixtures.json';
import { asPackageName, asRuleId, type ParserRuleRecord } from '../../domain/types';

function loadDefaultRules(): ParserRuleRecord[] {
  return defaultRules.map((r) => ({
    rule_id: asRuleId(r.rule_id),
    package_name: asPackageName(r.package_name),
    display_name: r.display_name,
    tx_type: r.tx_type as 'expense' | 'income',
    regex_pattern: r.regex_pattern,
    ignore_pattern: r.ignore_pattern,
    is_active: true,
    rule_version: r.rule_version,
  }));
}

describe('IDR normalizer & static ReDoS validator', () => {
  test('strips trailing decimal cents before removing thousand separators', () => {
    expect(normalizeIdrAmount('Rp35.000,00')).toBe(35_000);
    expect(normalizeIdrAmount('Rp35.000,00.')).toBe(35_000);
    expect(normalizeIdrAmount('IDR 35,000.00,')).toBe(35_000);
    expect(normalizeIdrAmount('IDR 35,000.00')).toBe(35_000);
    expect(normalizeIdrAmount('Rp 1.250.000')).toBe(1_250_000);
    expect(normalizeIdrAmount('Rp35000')).toBe(35_000);
    expect(normalizeIdrAmount('Rp0')).toBeNull();
    expect(normalizeIdrAmount('Rp1.000.000.000.000')).toBeNull();
    expect(normalizeIdrAmount('abc')).toBeNull();
  });

  test('rejects nested quantifiers, backreferences, lookarounds, and invalid regex syntax', () => {
    expect(validateRegexSafety('(a+)+').safe).toBe(false);
    expect(validateRegexSafety('((a|aa))+').safe).toBe(false);
    expect(validateRegexSafety('((?:a|ab))+').safe).toBe(false);
    expect(validateRegexSafety('(.*)*').safe).toBe(false);
    expect(validateRegexSafety('([0-9]+){2,}').safe).toBe(false);
    expect(validateRegexSafety('(\\d+)\\1').safe).toBe(false);
    expect(validateRegexSafety('(?=Rp)\\d+').safe).toBe(false);
    expect(validateRegexSafety('(?<=Rp)\\d+').safe).toBe(false);
    expect(validateRegexSafety('[unclosed').safe).toBe(false);
    expect(validateRegexSafety('[^]]+').safe).toBe(true);

    for (const rule of defaultRules) {
      expect(validateRegexSafety(rule.regex_pattern).safe).toBe(true);
      if (rule.ignore_pattern) {
        expect(validateRegexSafety(rule.ignore_pattern).safe).toBe(true);
      }
    }
  });
});

describe('Notification filter, default capture mode, and 5-provider corpus', () => {
  test('discards group summaries, ongoing notifications, SMS packages, and muted packages', () => {
    const rules = loadDefaultRules();
    const muted = new Set<string>(['com.bca']);

    expect(
      parseNotification(
        {
          packageName: 'com.gojek.app',
          title: 'GoPay',
          text: 'Bayar GoPay Rp25.000 berhasil',
          isGroupSummary: true,
          isOngoing: false,
        },
        rules,
        new Set(),
        false
      ).kind
    ).toBe('ignored');

    expect(
      parseNotification(
        {
          packageName: 'com.gojek.app',
          title: 'GoPay',
          text: 'Bayar GoPay Rp25.000 berhasil',
          isGroupSummary: false,
          isOngoing: true,
        },
        rules,
        new Set(),
        false
      ).kind
    ).toBe('ignored');

    expect(
      parseNotification(
        {
          packageName: 'com.google.android.apps.messaging',
          title: 'BCA',
          text: 'Pembayaran QRIS Rp25.000 berhasil',
          isGroupSummary: false,
          isOngoing: false,
        },
        rules,
        new Set(),
        false
      ).kind
    ).toBe('ignored');

    expect(
      parseNotification(
        {
          packageName: 'com.bca',
          title: 'BCA',
          text: 'Pembayaran QRIS Rp25.000 berhasil',
          isGroupSummary: false,
          isOngoing: false,
        },
        rules,
        muted,
        false
      ).kind
    ).toBe('ignored');
  });

  test('defaults autoLogHighConfidence=false to pending confirmation and auto-deducts only when true', () => {
    const rules = loadDefaultRules();
    const payload = {
      packageName: 'com.bca',
      title: 'BCA Mobile',
      text: 'Pembayaran QRIS Rp45.000,00 berhasil di Kopi Tuku',
      isGroupSummary: false,
      isOngoing: false,
    };

    const defaultOutcome = parseNotification(payload, rules, new Set(), false);
    expect(defaultOutcome).toMatchObject({
      kind: 'matched',
      amount: 45_000,
      txType: 'expense',
      confirmed: false,
      confidence: 'high',
    });

    const optInOutcome = parseNotification(payload, rules, new Set(), true);
    expect(optInOutcome).toMatchObject({
      kind: 'matched',
      amount: 45_000,
      txType: 'expense',
      confirmed: true,
      confidence: 'high',
    });
  });

  test('truncates payloads above 512 chars and evaluates full corpus with 100% accuracy', () => {
    const rules = loadDefaultRules();
    const longSuffix = 'x'.repeat(800);
    const longOutcome = parseNotification(
      {
        packageName: 'com.unknown.bank',
        title: 'Unknown Bank',
        text: `Pembayaran QRIS Rp18.000 berhasil di Warung ${longSuffix}`,
        isGroupSummary: false,
        isOngoing: false,
      },
      rules,
      new Set(),
      true
    );
    expect(longOutcome.kind).toBe('matched');
    if (longOutcome.kind === 'matched') {
      expect(longOutcome.amount).toBe(18_000);
      expect(longOutcome.confirmed).toBe(false); // Generic fallback never auto-deducts
    }

    expect(corpusFixtures.length).toBeGreaterThanOrEqual(50);
    for (const fixture of corpusFixtures) {
      const outcome = parseNotification(
        {
          packageName: fixture.packageName,
          title: fixture.title,
          text: fixture.text,
          isGroupSummary: false,
          isOngoing: false,
        },
        rules,
        new Set(),
        fixture.autoLogHighConfidence
      );

      if (fixture.expectedKind === 'ignored') {
        expect(outcome.kind).toBe('ignored');
      } else {
        expect(outcome.kind).toBe('matched');
        if (outcome.kind === 'matched') {
          expect(outcome.amount).toBe(fixture.expectedAmount);
          expect(outcome.txType).toBe(fixture.expectedTxType);
          expect(outcome.confirmed).toBe(fixture.expectedConfirmed);
          if ('expectedCategory' in fixture && fixture.expectedCategory) {
            expect({ id: fixture.id, category: outcome.category }).toEqual({
              id: fixture.id,
              category: fixture.expectedCategory,
            });
          }
        }
      }
    }

    const youthChannels = [
      'com.shopee.id',
      'com.shopeepay.id',
      'ovo.id',
      'id.co.bankbkemobile.digitalbank',
      'com.jago.digitalBanking',
      'com.bca.mybca.omni.android',
      'com.bcadigital.blu',
    ];
    for (const pkg of youthChannels) {
      const pkgRules = defaultRules.filter((r) => r.package_name === pkg);
      expect({ pkg, debit: pkgRules.some((r) => r.tx_type === 'expense') }).toEqual({ pkg, debit: true });
      expect({ pkg, credit: pkgRules.some((r) => r.tx_type === 'income') }).toEqual({ pkg, credit: true });
      const pkgFixtures = corpusFixtures.filter((f) => f.packageName === pkg);
      expect({ pkg, hasPromo: pkgFixtures.some((f) => f.expectedKind === 'ignored') }).toEqual({ pkg, hasPromo: true });
      expect({ pkg, matched: pkgFixtures.filter((f) => f.expectedKind === 'matched').length >= 2 }).toEqual({ pkg, matched: true });
    }

    const trailingSentenceDot = parseNotification(
      {
        packageName: 'com.bca',
        title: 'BCA Mobile',
        text: 'Pembayaran QRIS Rp35.000,00. Saldo Rp1.250.000',
        isGroupSummary: false,
        isOngoing: false,
      },
      rules,
      new Set(),
      false
    );
    expect(trailingSentenceDot).toMatchObject({
      kind: 'matched',
      amount: 35_000,
    });
  });
});
