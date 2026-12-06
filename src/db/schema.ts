export const SCHEMA_VERSION = 1;

export const ANDROID_CONNECTION_PRAGMAS = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
`.trim();

export const SQLITE_V1_1_DDL = `
CREATE TABLE IF NOT EXISTS daily_budgets (
  date TEXT PRIMARY KEY,
  base_allocation INTEGER NOT NULL CHECK(base_allocation > 0),
  carryover_amount INTEGER NOT NULL DEFAULT 0 CHECK(carryover_amount >= 0),
  rollover_mode TEXT NOT NULL DEFAULT 'save' CHECK(rollover_mode IN ('save', 'accumulate', 'ask')),
  rollover_resolved INTEGER NOT NULL DEFAULT 0 CHECK(rollover_resolved IN (0, 1))
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  amount INTEGER NOT NULL CHECK(amount > 0),
  type TEXT NOT NULL DEFAULT 'expense' CHECK(type IN ('expense', 'income')),
  source_app TEXT NOT NULL,
  source_package TEXT,
  raw_payload TEXT,
  category TEXT NOT NULL DEFAULT 'jajan',
  note TEXT,
  confirmed INTEGER NOT NULL DEFAULT 1 CHECK(confirmed IN (-1, 0, 1)),
  budget_date TEXT NOT NULL,
  local_hour INTEGER NOT NULL CHECK(local_hour BETWEEN 0 AND 23),
  created_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS parser_rules (
  rule_id TEXT PRIMARY KEY,
  package_name TEXT NOT NULL,
  display_name TEXT NOT NULL,
  tx_type TEXT NOT NULL CHECK(tx_type IN ('expense', 'income')),
  regex_pattern TEXT NOT NULL,
  ignore_pattern TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0, 1)),
  rule_version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS muted_packages (
  package_name TEXT PRIMARY KEY,
  muted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS savings_ledger (
  id TEXT PRIMARY KEY,
  source_date TEXT NOT NULL,
  entry_type TEXT NOT NULL CHECK(entry_type IN ('rollover', 'adjustment', 'withdrawal')),
  amount INTEGER NOT NULL,
  created_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_metadata (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  provider TEXT CHECK(provider IN ('google_drive', 'local_only')),
  last_synced_at TEXT,
  remote_file_id TEXT,
  schema_version INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tx_budget_filter ON transactions(budget_date, confirmed, type);
CREATE INDEX IF NOT EXISTS idx_tx_hour ON transactions(confirmed, type, local_hour);
CREATE INDEX IF NOT EXISTS idx_tx_dedup ON transactions(source_package, amount, created_at_ms);
CREATE INDEX IF NOT EXISTS idx_rules_pkg ON parser_rules(package_name);
CREATE UNIQUE INDEX IF NOT EXISTS idx_savings_rollover_once ON savings_ledger(source_date) WHERE entry_type = 'rollover';
`.trim();
