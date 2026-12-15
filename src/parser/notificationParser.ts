import type {
  IdrAmount,
  ParserRuleRecord,
  TransactionCategory,
  TransactionType,
} from '../domain/types';
import { classifyTransactionCategory } from './categoryClassifier';
import { normalizeIdrAmount } from './idrNormalizer';
import { validateRegexSafety } from './redosValidator';

export const MAX_NOTIFICATION_TEXT_LENGTH = 512;

const SMS_PACKAGES = new Set<string>([
  'com.android.mms',
  'com.google.android.apps.messaging',
  'com.samsung.android.messaging',
  'com.miui.mms',
  'com.coloros.mms',
]);

const GENERIC_DEBIT_KEYWORDS =
  /\b(?:berhasil|pembayaran|bayar|transfer\s+ke|qris|debit|tarik\s+tunai|transaksi|pembelian)\b/i;

const GENERIC_PROMO_OR_CREDIT_KEYWORDS =
  /\b(?:diskon|cashback|promo|voucher|menangkan|undian|otp|kode\s+akses|masuk|diterima|top\s*up\s+berhasil|isi\s+saldo|refund)\b/i;

const BALANCE_CONTEXT_PREFIX = /(?:saldo|sisa|limit)\s*:?\s*$/i;
const CURRENCY_TOKEN_REGEX = /(?:Rp|IDR)\.?\s*[\d.,]*\d/gi;

export interface RawNotificationPayload {
  readonly packageName: string;
  readonly title: string;
  readonly text: string;
  readonly subText?: string;
  readonly isGroupSummary: boolean;
  readonly isOngoing: boolean;
}

export type ParseOutcome =
  | {
      readonly kind: 'matched';
      readonly amount: IdrAmount;
      readonly txType: TransactionType;
      readonly sourceApp: string;
      readonly confidence: 'high' | 'low';
      readonly confirmed: boolean;
      readonly category: TransactionCategory;
      readonly snippet: string;
    }
  | {
      readonly kind: 'ignored';
      readonly reason:
        | 'group_or_ongoing'
        | 'sms_excluded'
        | 'muted_package'
        | 'ignore_pattern'
        | 'promo_or_credit'
        | 'no_match';
    };

function buildBoundedText(payload: RawNotificationPayload): string {
  const parts = [payload.title, payload.text, payload.subText ?? '']
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.join(' ').slice(0, MAX_NOTIFICATION_TEXT_LENGTH);
}

function makeSnippet(text: string): string {
  const singleLine = text.replace(/\s+/g, ' ').trim();
  return singleLine.length > 72 ? `${singleLine.slice(0, 69)}...` : singleLine;
}

/** Parses Android notifications deterministically with ReDoS safety and IDR normalization. */
export function parseNotification(
  payload: RawNotificationPayload,
  rules: readonly ParserRuleRecord[],
  mutedPackages: ReadonlySet<string>,
  autoLogHighConfidence: boolean
): ParseOutcome {
  if (payload.isGroupSummary || payload.isOngoing) {
    return { kind: 'ignored', reason: 'group_or_ongoing' };
  }

  if (SMS_PACKAGES.has(payload.packageName)) {
    return { kind: 'ignored', reason: 'sms_excluded' };
  }

  if (mutedPackages.has(payload.packageName)) {
    return { kind: 'ignored', reason: 'muted_package' };
  }

  const combinedText = buildBoundedText(payload);
  if (!combinedText) {
    return { kind: 'ignored', reason: 'no_match' };
  }

  const packageRules = rules.filter(
    (r) => r.is_active && r.package_name === payload.packageName
  );

  for (const rule of packageRules) {
    if (rule.ignore_pattern) {
      const ignoreSafety = validateRegexSafety(rule.ignore_pattern);
      if (ignoreSafety.safe && new RegExp(rule.ignore_pattern, 'i').test(combinedText)) {
        return { kind: 'ignored', reason: 'ignore_pattern' };
      }
    }
  }

  for (const rule of packageRules) {
    const ruleSafety = validateRegexSafety(rule.regex_pattern);
    if (!ruleSafety.safe) {
      continue;
    }

    const match = new RegExp(rule.regex_pattern, 'i').exec(combinedText);
    if (!match) {
      continue;
    }

    const rawAmount = match.groups?.amount ?? match[1];
    if (!rawAmount) {
      continue;
    }

    const amount = normalizeIdrAmount(rawAmount);
    if (amount === null) {
      continue;
    }

    return {
      kind: 'matched',
      amount,
      txType: rule.tx_type,
      sourceApp: rule.display_name,
      confidence: 'high',
      confirmed: autoLogHighConfidence,
      category: classifyTransactionCategory(combinedText, rule.tx_type),
      snippet: makeSnippet(payload.text || combinedText),
    };
  }

  // Generic Indonesian fallback never matches promos or incoming credits and never auto-deducts.
  if (GENERIC_PROMO_OR_CREDIT_KEYWORDS.test(combinedText)) {
    return { kind: 'ignored', reason: 'promo_or_credit' };
  }

  if (!GENERIC_DEBIT_KEYWORDS.test(combinedText)) {
    return { kind: 'ignored', reason: 'no_match' };
  }

  CURRENCY_TOKEN_REGEX.lastIndex = 0;
  let tokenMatch: RegExpExecArray | null;
  while ((tokenMatch = CURRENCY_TOKEN_REGEX.exec(combinedText)) !== null) {
    const prefixStart = Math.max(0, tokenMatch.index - 24);
    const preceding = combinedText.slice(prefixStart, tokenMatch.index);
    if (BALANCE_CONTEXT_PREFIX.test(preceding)) {
      continue;
    }

    const amount = normalizeIdrAmount(tokenMatch[0]);
    if (amount !== null) {
      return {
        kind: 'matched',
        amount,
        txType: 'expense',
        sourceApp: payload.title.trim() || payload.packageName,
        confidence: 'low',
        confirmed: false,
        category: classifyTransactionCategory(combinedText, 'expense'),
        snippet: makeSnippet(payload.text || combinedText),
      };
    }
  }

  return { kind: 'ignored', reason: 'no_match' };
}
