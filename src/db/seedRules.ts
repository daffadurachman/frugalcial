import type { TransactionType } from '../domain/types';
import defaultRulesJson from '../parser/defaultRules.json';

export interface SeedParserRule {
  readonly rule_id: string;
  readonly package_name: string;
  readonly display_name: string;
  readonly tx_type: TransactionType;
  readonly regex_pattern: string;
  readonly ignore_pattern: string | null;
  readonly rule_version: number;
}

export const DEFAULT_SEED_RULES: readonly SeedParserRule[] =
  defaultRulesJson.map((rule) => ({
    rule_id: rule.rule_id,
    package_name: rule.package_name,
    display_name: rule.display_name,
    tx_type: rule.tx_type as TransactionType,
    regex_pattern: rule.regex_pattern,
    ignore_pattern: rule.ignore_pattern,
    rule_version: rule.rule_version,
  }));
