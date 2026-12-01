declare const brandSymbol: unique symbol;

type Brand<T, Name extends string> = T & { readonly [brandSymbol]: Name };

export type LocalDate = Brand<string, 'LocalDate'>;
export type IdrAmount = Brand<number, 'IdrAmount'>;
export type SignedIdrDelta = Brand<number, 'SignedIdrDelta'>;
export type LocalHour = Brand<number, 'LocalHour'>;
export type PackageName = Brand<string, 'PackageName'>;
export type RuleId = Brand<string, 'RuleId'>;
export type TransactionId = Brand<string, 'TransactionId'>;

export type QuotaBand = 'normal' | 'caution' | 'critical' | 'depleted';
export type RolloverPolicy = 'save' | 'accumulate' | 'ask';
export type TransactionType = 'expense' | 'income';
export type TransactionStatus = 'confirmed' | 'pending' | 'ignored';
export type TransactionCategory =
  | 'jajan'
  | 'makan'
  | 'transport'
  | 'tagihan'
  | 'lainnya';
export type FontScaleMode = 'normal' | 'large' | 'xlarge';
export type SavingsEntryType = 'rollover' | 'adjustment' | 'withdrawal';

interface BaseLedgerTransaction {
  readonly id: TransactionId;
  readonly amount: IdrAmount;
  readonly type: TransactionType;
  readonly rawPayload: string | null;
  readonly category: TransactionCategory;
  readonly note: string | null;
  readonly status: TransactionStatus;
  readonly budgetDate: LocalDate;
  readonly localHour: LocalHour;
  readonly createdAtMs: number;
}

export interface ManualTransaction extends BaseLedgerTransaction {
  readonly source: 'manual';
  readonly sourceApp: 'MANUAL';
  readonly sourcePackage: null;
}

export interface NotificationTransaction extends BaseLedgerTransaction {
  readonly source: 'notification';
  readonly sourceApp: string;
  readonly sourcePackage: PackageName;
}

export type LedgerTransaction = ManualTransaction | NotificationTransaction;

export type RolloverResolution =
  | { readonly kind: 'none' }
  | {
      readonly kind: 'settled';
      readonly sourceDate: LocalDate;
      readonly mode: 'save' | 'accumulate';
      readonly leftover: number;
    }
  | {
      readonly kind: 'awaiting_ask';
      readonly sourceDate: LocalDate;
      readonly leftover: number;
    }
  | {
      readonly kind: 'clock_skew';
      readonly latestDate: LocalDate;
    };

export interface QuotaSnapshot {
  readonly date: LocalDate;
  readonly baseAllocation: IdrAmount;
  readonly carryoverAmount: number;
  readonly effectiveAllocation: number;
  readonly spent: number;
  readonly remaining: number;
  readonly rawRemainingPercent: number;
  readonly displayPercent: number;
  readonly usedPercent: number;
  readonly overspentAmount: number;
  readonly band: QuotaBand;
  readonly rolloverMode: RolloverPolicy;
  readonly rolloverResolution: RolloverResolution;
}

export interface AppSettings {
  readonly base_daily_allocation: IdrAmount;
  readonly rollover_mode: RolloverPolicy;
  readonly auto_log_high_confidence: boolean;
  readonly font_scale: FontScaleMode;
  readonly compact_mode: boolean;
  readonly alerts_enabled: boolean;
  readonly store_raw_payload: boolean;
  readonly onboarding_completed: boolean;
  readonly last_alert_date_20: LocalDate | null;
  readonly last_alert_date_0: LocalDate | null;
  readonly privacy_mask_enabled: boolean;
  readonly peak_reminder_enabled: boolean;
}

export interface DayStripItem {
  readonly date: LocalDate;
  readonly isToday: boolean;
  readonly isFuture: boolean;
  readonly status: 'none' | 'controlled' | 'overbudget';
  readonly spent: number;
  readonly effectiveAllocation: number | null;
}

export interface PulseDayDatum {
  readonly date: LocalDate;
  readonly spent: number;
  readonly level: 0 | 1 | 2 | 3 | 4;
}

export interface HabitSummary {
  readonly fiveDayStrip: readonly DayStripItem[];
  readonly controlledDaysLast7: number;
  readonly trackedDaysLast7: number;
  readonly pulse14Days: readonly PulseDayDatum[];
  readonly recentSavedRollover: {
    readonly sourceDate: LocalDate;
    readonly amount: number;
  } | null;
}

export interface SyncMetadata {
  readonly id: 1;
  readonly provider: 'local_only' | 'google_drive' | null;
  readonly last_synced_at: string | null;
  readonly remote_file_id: string | null;
  readonly schema_version: number;
}

export interface ParserRuleRecord {
  readonly rule_id: RuleId;
  readonly package_name: PackageName;
  readonly display_name: string;
  readonly tx_type: TransactionType;
  readonly regex_pattern: string;
  readonly ignore_pattern: string | null;
  readonly is_active: boolean;
  readonly rule_version: number;
}

export interface MutedPackage {
  readonly package_name: PackageName;
  readonly muted_at: string;
}

export interface SavingsLedgerEntry {
  readonly id: string;
  readonly source_date: LocalDate;
  readonly entry_type: SavingsEntryType;
  readonly amount: number;
  readonly created_at_ms: number;
}

export type AlertThreshold = 'low_20' | 'depleted_0';

export function asPackageName(value: string): PackageName {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error('Package name must be non-empty.');
  }
  return trimmed as PackageName;
}

export function asRuleId(value: string): RuleId {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error('Rule ID must be non-empty.');
  }
  return trimmed as RuleId;
}

export function asTransactionId(value: string): TransactionId {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error('Transaction ID must be non-empty.');
  }
  return trimmed as TransactionId;
}
