import { z } from 'zod';
import { parseLocalDate } from './dates';
import { MAX_IDR_AMOUNT, parseIdrAmount } from './idr';
import type { AppSettings, LocalDate } from './types';

export const RolloverPolicySchema = z.enum(['save', 'accumulate', 'ask']);
export const FontScaleModeSchema = z.enum(['normal', 'large', 'xlarge']);
export const TransactionTypeSchema = z.enum(['expense', 'income']);
export const TransactionCategorySchema = z.enum([
  'jajan',
  'makan',
  'transport',
  'tagihan',
  'lainnya',
]);
export const SavingsEntryTypeSchema = z.enum([
  'rollover',
  'adjustment',
  'withdrawal',
]);

const LocalDateStringSchema = z
  .string()
  .refine((val) => {
    try {
      parseLocalDate(val);
      return true;
    } catch {
      return false;
    }
  }, 'Invalid YYYY-MM-DD local date');

const PositiveIdrSchema = z
  .number()
  .int()
  .min(1)
  .max(MAX_IDR_AMOUNT);

export const AppSettingsSchema = z.object({
  base_daily_allocation: PositiveIdrSchema,
  rollover_mode: RolloverPolicySchema,
  auto_log_high_confidence: z.boolean(),
  font_scale: FontScaleModeSchema,
  compact_mode: z.boolean(),
  alerts_enabled: z.boolean(),
  store_raw_payload: z.boolean(),
  onboarding_completed: z.boolean(),
  last_alert_date_20: LocalDateStringSchema.nullable(),
  last_alert_date_0: LocalDateStringSchema.nullable(),
  privacy_mask_enabled: z.boolean(),
  peak_reminder_enabled: z.boolean(),
});

function parseBooleanString(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined) return fallback;
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  throw new Error(`Invalid boolean setting string: "${raw}"`);
}

function parseOptionalLocalDate(raw: string | undefined): LocalDate | null {
  if (raw === undefined || raw.trim() === '') return null;
  return parseLocalDate(raw);
}

/** Deserializes and validates typed AppSettings from app_settings string K/V rows. */
export function parseAppSettingsKV(
  kv: Record<string, string | undefined>
): AppSettings {
  const baseRaw = kv.base_daily_allocation;
  const baseNum =
    baseRaw === undefined ? 100_000 : Number(baseRaw.trim());

  const candidate = {
    base_daily_allocation: parseIdrAmount(baseNum),
    rollover_mode: kv.rollover_mode ?? 'save',
    auto_log_high_confidence: parseBooleanString(
      kv.auto_log_high_confidence,
      false
    ),
    font_scale: kv.font_scale ?? 'normal',
    compact_mode: parseBooleanString(kv.compact_mode, false),
    alerts_enabled: parseBooleanString(kv.alerts_enabled, true),
    store_raw_payload: parseBooleanString(kv.store_raw_payload, false),
    onboarding_completed: parseBooleanString(kv.onboarding_completed, false),
    last_alert_date_20: parseOptionalLocalDate(kv.last_alert_date_20),
    last_alert_date_0: parseOptionalLocalDate(kv.last_alert_date_0),
    privacy_mask_enabled: parseBooleanString(kv.privacy_mask_enabled, false),
    peak_reminder_enabled: parseBooleanString(kv.peak_reminder_enabled, false),
  };

  return AppSettingsSchema.parse(candidate) as AppSettings;
}

export function serializeAppSettingsKV(
  settings: AppSettings
): Record<string, string> {
  return {
    base_daily_allocation: String(settings.base_daily_allocation),
    rollover_mode: settings.rollover_mode,
    auto_log_high_confidence: String(settings.auto_log_high_confidence),
    font_scale: settings.font_scale,
    compact_mode: String(settings.compact_mode),
    alerts_enabled: String(settings.alerts_enabled),
    store_raw_payload: String(settings.store_raw_payload),
    onboarding_completed: String(settings.onboarding_completed),
    last_alert_date_20: settings.last_alert_date_20 ?? '',
    last_alert_date_0: settings.last_alert_date_0 ?? '',
    privacy_mask_enabled: String(settings.privacy_mask_enabled),
    peak_reminder_enabled: String(settings.peak_reminder_enabled),
  };
}

export const RemoteRuleSchema = z.object({
  rule_id: z.string().min(1).max(80),
  package_name: z.string().min(3).max(160),
  display_name: z.string().min(1).max(80),
  tx_type: TransactionTypeSchema,
  regex_pattern: z.string().min(1).max(300),
  ignore_pattern: z.string().max(300).nullable().optional(),
  rule_version: z.number().int().min(1),
});

export const RemoteRuleManifestSchema = z.object({
  schema_version: z.literal(1),
  updated_at: z.string().min(1),
  sha256: z.string().length(64).optional(),
  rules: z.array(RemoteRuleSchema).min(1).max(200),
});

export type RemoteRuleManifest = z.infer<typeof RemoteRuleManifestSchema>;

export const BackupSnapshotV1Schema = z.object({
  format_version: z.literal(1),
  schema_version: z.number().int().min(1),
  exported_at: z.string().min(1),
  daily_budgets: z.array(
    z.object({
      date: LocalDateStringSchema,
      base_allocation: PositiveIdrSchema,
      carryover_amount: z.number().int().min(0),
      rollover_mode: RolloverPolicySchema,
      rollover_resolved: z.union([z.literal(0), z.literal(1)]),
    })
  ),
  transactions: z.array(
    z.object({
      id: z.string().min(1),
      amount: PositiveIdrSchema,
      type: TransactionTypeSchema,
      source_app: z.string().min(1),
      source_package: z.string().min(1).nullable(),
      raw_payload: z.string().nullable(),
      category: z.string().min(1),
      note: z.string().nullable(),
      confirmed: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
      budget_date: LocalDateStringSchema,
      local_hour: z.number().int().min(0).max(23),
      created_at_ms: z.number().int().min(0),
    })
  ),
  parser_rules: z.array(
    z.object({
      rule_id: z.string().min(1),
      package_name: z.string().min(1),
      display_name: z.string().min(1),
      tx_type: TransactionTypeSchema,
      regex_pattern: z.string().min(1),
      ignore_pattern: z.string().nullable(),
      is_active: z.union([z.literal(0), z.literal(1)]),
      rule_version: z.number().int().min(1),
    })
  ),
  muted_packages: z.array(
    z.object({
      package_name: z.string().min(1),
      muted_at: z.string().min(1),
    })
  ),
  savings_ledger: z.array(
    z.object({
      id: z.string().min(1),
      source_date: LocalDateStringSchema,
      entry_type: SavingsEntryTypeSchema,
      amount: z.number().int(),
      created_at_ms: z.number().int().min(0),
    })
  ),
  app_settings: z.array(
    z.object({
      key: z.string().min(1),
      value: z.string(),
    })
  ),
  sync_metadata: z
    .object({
      id: z.literal(1),
      provider: z.enum(['google_drive', 'local_only']).nullable(),
      last_synced_at: z.string().nullable(),
      remote_file_id: z.string().nullable(),
      schema_version: z.number().int().min(1),
    })
    .nullable(),
});

export type BackupSnapshotV1 = z.infer<typeof BackupSnapshotV1Schema>;
