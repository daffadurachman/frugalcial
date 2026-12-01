# Frugalcial v1.1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Frugalcial v1.1 end-to-end (Expo TypeScript Android + Web/PWA Option A app, SQLite v1.1 persistence, deep `BudgetLedger` seam, ReDoS-safe parser + corpus, PBKDF2/AES-256-GCM `.frugalcial` backup + Drive sync, React Native UI + accessibility, and native Android Kotlin `NotificationListenerService` + Expo Config Plugin).

**Architecture:** All application reads and writes cross a single deep `BudgetLedger` seam backed by a thin `SqliteExecutor` port (satisfied by `expo-sqlite` in production and `node:sqlite` SQLite 3.46.1 in Jest tests). Android background capture runs entirely in native Kotlin against shared SQLite WAL without waking HeadlessJS, sharing canonical JSON rules and test fixtures with TypeScript.

**Tech Stack:** React Native / Expo SDK (TypeScript strict mode, Hermes), Expo Router, `expo-sqlite` (Android WAL + Web WASM OPFS), Zod, `react-native-quick-crypto` / Web Crypto API, `lucide-react-native`, Kotlin `NotificationListenerService` + `BroadcastReceiver`, Jest.

**Spec:** [PRD.md](../../../PRD.md) (v1.1) and [GLOSSARY.md](../../../GLOSSARY.md)

## Global Constraints

- Zero telemetry, zero ad SDKs (`AD_ID` stripped), `expo-updates` disabled (`updates.enabled = false`), zero developer-hosted servers (`Rp0`/month).
- Currency is whole-integer IDR (`1..999_999_999_999`) formatted in `id-ID` dot notation (`Rp50.000`) with `tabular-nums`.
- Local calendar dates use branded `LocalDate` (`YYYY-MM-DD`) derived from local calendar components, never UTC `toISOString().slice(0, 10)`, and hourly charts use explicit `local_hour` (`0..23`).
- SQLite v1.1 schema uses exactly 7 tables and 5 indexes; `daily_budgets` has no `spent` column, `transactions` has no FK to `daily_budgets`, and Android connections always open with `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;`.
- Contiguous quota bands: `normal` (`>50%`), `caution` (`>20%..<=50%`), `critical` (`>0%..<=20%`, 1% floor while `remaining > 0`), `depleted` (`<=0%`).
- `auto_log_high_confidence` defaults to `false` (`OQ-02`), and Option A Web hosting requires `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp` on Cloudflare Pages / Vercel (`public/_headers`, `vercel.json`).
- Accessibility: effective font scale capped at `<=1.5x`, `TransactionRow` wraps to 2 lines at `>=1.2x`, `ConfirmationCard` buttons stack below 380 dp at `1.35x`, Compact Mode preserves `44x44 dp` touch targets, and WCAG AA `>=4.5:1` badge contrast.

## Review Focus

1. **Midnight & timezone edge:** Expenses logged between `00:00` and `06:59` WIB (`UTC+7`) must bucket into today's `LocalDate` and `local_hour = 0..6`, never yesterday's UTC date or shifted UTC hours; pinned in Task 2 & Task 4.
2. **Post-midnight background notification before app open:** Inserting a notification capture on a brand-new calendar date before the UI opens must lazily create `daily_budgets` (`rollover_resolved = 0`) without failing FK constraints and must still run prior-day rollover cleanly when the app opens; pinned in Task 4.
3. **Minute-boundary duplicate notifications & multi-amount IDR payloads:** Two identical GoPay alerts at `12:05:58` and `12:06:03` must deduplicate via sliding 60-second `created_at_ms` window, and `Transaksi Rp35.000,00. Saldo Rp1.250.000` must extract `35000` (not `3500000` or `1250000`); pinned in Task 4 & Task 5.
4. **ReDoS & mute preservation on remote rule refresh:** Malicious regex `(a+)+` in a GitHub rule manifest must be rejected by static AST validation before touching SQLite, and valid rule upserts must never clear `muted_packages`; pinned in Task 5 & Task 6.
5. **Cross-platform backup corruption & wrong passphrase:** Restoring with a wrong passphrase or malformed Zod snapshot must abort atomically without modifying existing local `daily_budgets`, `transactions`, or `savings_ledger`; pinned in Task 6.

---

### Task 1: Workspace Scaffold, Strict TS, COOP/COEP Web Hosting, and Domain Core Types

**Files:**
- Create: `package.json`, `tsconfig.json`, `app.json`, `babel.config.js`, `jest.config.js`, `public/_headers`, `vercel.json`, `public/manifest.json`
- Modify: `README.md`
- Create: `src/domain/types.ts`, `src/domain/idr.ts`, `src/domain/dates.ts`, `src/domain/schemas.ts`
- Test: `src/domain/__tests__/domain.test.ts`

**Interfaces:**
- Produces: `LocalDate`, `IdrAmount`, `SignedIdrDelta`, `LocalHour`, `PackageName`, `RuleId`, `TransactionId`, `QuotaBand`, `RolloverPolicy`, `Transaction`, `QuotaSnapshot`, `RolloverResolution`, `toLocalDate(date: Date): LocalDate`, `toLocalHour(date: Date): LocalHour`, `parseIdrAmount(n: number): IdrAmount`, `formatIdr(amount: number): string`, `AppSettingsSchema`, `RemoteRuleManifestSchema`, `BackupSnapshotV1Schema`

- [ ] **Step 1: Scaffold Expo TypeScript workspace and install dependencies**

Create `package.json`, `tsconfig.json` (`strict: true`, `noUncheckedIndexedAccess: true`), `app.json` (`updates.enabled: false`, `updates.checkAutomatically: "NEVER"`), `public/_headers` + `vercel.json` (COOP/COEP headers), `public/manifest.json`, `babel.config.js`, `jest.config.js`, and replace `README.md`. Install packages cleanly.

- [ ] **Step 2: Write the failing domain unit test (`src/domain/__tests__/domain.test.ts`)**

Test:
- `toLocalDate(new Date('2026-12-01T00:30:00+07:00'))` returns `'2026-12-01'` regardless of UTC day (`2026-11-30T17:30:00Z`), and `toLocalHour` returns `0` in local WIB.
- `formatIdr(50000)` returns `'Rp50.000'` and `formatIdr(-15000)` returns `'-Rp15.000'`.
- `parseIdrAmount` rejects `0`, `-1`, `10.5`, `1_000_000_000_000` (`> 999_999_999_999`).
- `AppSettingsSchema` defaults `auto_log_high_confidence` to `false` and `rollover_mode` to `'save'`.

- [ ] **Step 3: Run test to verify it fails**

Run: `npx jest src/domain/__tests__/domain.test.ts`
Expected: FAIL (modules do not exist yet)

- [ ] **Step 4: Implement `src/domain/types.ts`, `src/domain/dates.ts`, `src/domain/idr.ts`, `src/domain/schemas.ts`**

Implement branded types, discriminated unions, `id-ID` formatting, local calendar date/hour helpers, and Zod runtime validation schemas.

- [ ] **Step 5: Run tests and typecheck to verify green**

Run: `npx jest src/domain/__tests__/domain.test.ts && npx tsc --noEmit`
Expected: PASS and exit 0

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json tsconfig.json app.json babel.config.js jest.config.js public vercel.json README.md src/domain
git commit -m "chore: scaffold Expo TypeScript workspace with strict domain types and COOP/COEP headers"
```

---

### Task 2: SQLite v1.1 Schema, Migrations, and `SqliteExecutor` Adapters

**Files:**
- Create: `src/db/schema.ts`, `src/db/migrations.ts`, `src/db/sqlitePort.ts`, `src/db/expoSqliteAdapter.ts`
- Create: `src/db/__tests__/nodeSqliteAdapter.ts`, `src/db/__tests__/migrations.test.ts`

**Interfaces:**
- Consumes: `src/domain/types.ts`
- Produces: `SqliteExecutor` (`exec`, `run`, `getFirst`, `getAll`, `withTransaction`), `SCHEMA_VERSION`, `migrateDatabase(db: SqliteExecutor, options?: { enableWal?: boolean; seedDefaultRules?: boolean }): Promise<void>`, `createNodeSqliteExecutor(path?: string): SqliteExecutor` (test stand-in using real `node:sqlite`)

- [ ] **Step 1: Write the failing migration & constraint integration tests (`src/db/__tests__/migrations.test.ts`)**

Test against real SQLite (`node:sqlite`):
- Running `migrateDatabase` twice is idempotent and creates all 7 tables and 5 indexes (`daily_budgets`, `transactions`, `parser_rules`, `muted_packages`, `savings_ledger`, `app_settings`, `sync_metadata`; `idx_tx_budget_filter`, `idx_tx_hour`, `idx_tx_dedup`, `idx_rules_pkg`, `idx_savings_rollover_once`).
- `daily_budgets` rejects `spent` column presence and requires `base_allocation > 0`.
- `transactions` inserts succeed WITHOUT an existing `daily_budgets` row (no FK crash).
- `savings_ledger` blocks duplicate `entry_type = 'rollover'` on the same `source_date` via `idx_savings_rollover_once`, while permitting multiple `adjustment` / `withdrawal` rows on that `source_date`.
- `parser_rules` supports multiple rules for the same `package_name` keyed by `rule_id`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/db/__tests__/migrations.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/db/sqlitePort.ts`, `src/db/schema.ts`, `src/db/migrations.ts`, `src/db/expoSqliteAdapter.ts`, and `src/db/__tests__/nodeSqliteAdapter.ts`**

Exact SQLite v1.1 DDL from PRD Section 11, WAL/FK/timeout pragmas on Android/file DBs, default rules seed (`BCA`, `Mandiri`, `BRI`, `GoPay`, `DANA`), and `sync_metadata` singleton initialization.

- [ ] **Step 4: Run tests and typecheck to verify green**

Run: `npx jest src/db/__tests__/migrations.test.ts && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/db
git commit -m "feat(db): implement SQLite v1.1 DDL, WAL pragmas, and idempotent migrations"
```

---

### Task 3: Deep `BudgetLedger` Seam — Quota Math, Contiguous Bands, Midnight Rollover, and Manual Ledger

**Files:**
- Create: `src/ledger/quotaMath.ts`, `src/ledger/budgetLedger.ts`
- Test: `src/ledger/__tests__/budgetLedger.test.ts`

**Interfaces:**
- Consumes: `SqliteExecutor`, `src/domain/*`
- Produces: `createBudgetLedger(db: SqliteExecutor): BudgetLedger` exposing:
  - `getQuotaSnapshot(now?: Date): Promise<QuotaSnapshot>`
  - `setBaseQuota(amount: IdrAmount, now?: Date): Promise<QuotaSnapshot>`
  - `recordManualTransaction(input: ManualTxInput, now?: Date): Promise<{ snapshot: QuotaSnapshot; triggeredAlert: AlertThreshold | null; transaction: LedgerTransaction }>`
  - `updateTransaction(id: TransactionId, patch: UpdateTxPatch, now?: Date): Promise<{ snapshot: QuotaSnapshot; pastDayWarning: boolean }>`
  - `deleteTransaction(id: TransactionId, now?: Date): Promise<{ snapshot: QuotaSnapshot; pastDayWarning: boolean }>`
  - `resolveAskRollover(sourceDate: LocalDate, choice: 'save' | 'accumulate', now?: Date): Promise<QuotaSnapshot>`
  - `getTodayTransactions(now?: Date): Promise<LedgerTransaction[]>`
  - `getSettings(): Promise<AppSettings>`
  - `updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>`

- [ ] **Step 1: Write failing tests for quota math, contiguous bands, and lazy daily_budgets upsert**

Test:
- Rp100.000 base - Rp25.000 spent = `75%`, `Rp75.000` remaining, band `'normal'`.
- Contiguous boundary bands: `50.1%` -> `'normal'`, `50.0%` -> `'caution'`, `20.4%` -> `'caution'`, `20.0%` -> `'critical'`, `0.4%` (Rp400 left on Rp100.000) -> `'critical'` with `displayPercent = 1`, `0` left -> `'depleted'`, Rp120.000 spent -> `'depleted'`, `usedPercent = 120`, `overspentAmount = 20000`.
- `recordManualTransaction` works on a fresh date with no prior `daily_budgets` row and computes live `SUM(amount)`.
- Editing/deleting a today expense restores remaining above `20%` and clears `last_alert_date_20` latch; editing a past-day expense returns `pastDayWarning: true` without altering `savings_ledger`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/ledger/__tests__/budgetLedger.test.ts`
Expected: FAIL

- [ ] **Step 3: Write failing tests for midnight rollover (`save`, `accumulate`, `ask`, multi-day gap, clock skew) & threshold alert latches**

Add tests to `src/ledger/__tests__/budgetLedger.test.ts` for:
- `save` mode: Rp30.000 leftover inserts once into `savings_ledger` across repeated `getQuotaSnapshot` calls; today starts at `base_allocation` (`carryover_amount = 0`).
- `accumulate` mode: Rp20.000 leftover sets today `carryover_amount = 20000` while preserving `base_allocation` across mid-day base quota edit.
- `ask` mode: returns `pendingAskRollover` non-blocking banner data while allowing manual logging today; `resolveAskRollover` executes once.
- Multi-day inactivity (`ASM-04`): 4-day gap settles only the latest unresolved day.
- Backward clock shift: triggers `clockSkewDetected: true` and skips rollover.
- Alert latches (`<=20%` and `<=0%`) fire once per breach cycle and re-arm after delete restores remaining above threshold.

- [ ] **Step 4: Implement `src/ledger/quotaMath.ts` and `src/ledger/budgetLedger.ts`**

Implement the deep `BudgetLedger` seam with explicit SQLite transactions, lazy `daily_budgets` upsert, Zod-validated `app_settings`, and threshold latch evaluation.

- [ ] **Step 5: Run tests and typecheck to verify green**

Run: `npx jest src/ledger/__tests__/budgetLedger.test.ts && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/ledger
git commit -m "feat(ledger): implement deep BudgetLedger seam, rollover engine, and quota math"
```

---

### Task 4: Pending Capture Reconciliation, Safe Savings Adjustments, Insights & 50k-Row Scale Benchmark

**Files:**
- Modify: `src/ledger/budgetLedger.ts`
- Test: `src/ledger/__tests__/ledgerInsightsAndCaptures.test.ts`

**Interfaces:**
- Consumes: `BudgetLedger` internal DB access
- Produces: Additional methods on `BudgetLedger`:
  - `insertCapturedNotification(capture: CapturedTxInput, now?: Date): Promise<{ inserted: boolean; transaction: LedgerTransaction | null; triggeredAlert: AlertThreshold | null }>` (60-second `created_at_ms` sliding dedup, lazy `daily_budgets` upsert)
  - `getPendingCaptures(): Promise<LedgerTransaction[]>`
  - `resolvePendingCapture(id: TransactionId, action: PendingAction, now?: Date): Promise<QuotaSnapshot>` (`confirm`, `ignore`, `edit_and_confirm` with `type` + `targetDateMode`, `undo`)
  - `mutePackage(packageName: PackageName, now?: Date): Promise<void>`, `unmutePackage(packageName: PackageName): Promise<void>`, `getMutedPackages(): Promise<MutedPackage[]>`
  - `getSavingsSummary(): Promise<{ totalBalance: number; entries: SavingsLedgerEntry[] }>`
  - `recordSavingsAdjustment(entryType: 'adjustment' | 'withdrawal', amount: number, now?: Date): Promise<number>`
  - `getInsightsSummary(days: 7 | 30, now?: Date): Promise<InsightsSummary>`
  - `getTransactionsByBucket(filter: BucketFilter, page: number, pageSize?: number): Promise<PaginatedTransactions>`

- [ ] **Step 1: Write failing tests for pending captures, cross-day confirm, Undo, mutes, Safe Savings, Insights `local_hour`, and 50k-row latency (`NFR-012`)**

Test:
- Duplicate notification 5 seconds apart crossing a minute boundary (`12:05:58` vs `12:06:03`) inserts only once.
- Confirming a yesterday pending capture with `targetDateMode: 'today_quota'` reassigns `budget_date` to today without mutating settled `savings_ledger`; `undo` returns `confirmed` back to `0`.
- `mutePackage` persists in `muted_packages`.
- `recordSavingsAdjustment('withdrawal', -10000)` reduces Safe Savings total honestly without hitting `CHECK(amount >= 0)` failure.
- `getInsightsSummary` groups by `budget_date` and `local_hour` accurately (`00:30 WIB` -> hour `0`, not `17`).
- Seeding 50,000 transactions into real SQLite (`idx_tx_budget_filter`, `idx_tx_hour`) completes Insights day + hour aggregation queries in `< 300 ms` (`NFR-012`).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/ledger/__tests__/ledgerInsightsAndCaptures.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement capture reconciliation, Safe Savings adjustments, and Insights queries in `src/ledger/budgetLedger.ts`**

- [ ] **Step 4: Run tests and typecheck to verify green**

Run: `npx jest src/ledger/__tests__/ledgerInsightsAndCaptures.test.ts && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/ledger
git commit -m "feat(ledger): add pending capture reconciliation, Safe Savings adjustments, and indexed Insights"
```

---

### Task 5: Notification Parser, Static ReDoS Validator, IDR Normalizer & Pinned Corpus

**Files:**
- Create: `src/parser/idrNormalizer.ts`, `src/parser/redosValidator.ts`, `src/parser/notificationParser.ts`, `src/parser/defaultRules.json`, `src/parser/corpusFixtures.json`
- Test: `src/parser/__tests__/parser.test.ts`

**Interfaces:**
- Consumes: `src/domain/*`, `ParserRuleRecord`
- Produces:
  - `normalizeIdrAmount(raw: string): IdrAmount | null`
  - `validateRegexSafety(pattern: string): { safe: true } | { safe: false; reason: string }`
  - `parseNotification(payload: RawNotificationPayload, rules: ParserRuleRecord[], mutedPackages: ReadonlySet<string>, autoLogHighConfidence: boolean): ParseOutcome`

- [ ] **Step 1: Write failing tests (`src/parser/__tests__/parser.test.ts`) covering normalizer, ReDoS, filters, and full 5-provider corpus (`QA-03`)**

Test:
- `normalizeIdrAmount`: `'Rp35.000,00'` -> `35000`, `'IDR 35,000.00'` -> `35000`, `'Rp 1.250.000'` -> `1250000`, `'Rp0'` -> `null`, `'Rp1.000.000.000.000'` -> `null`.
- `validateRegexSafety`: rejects `'(a+)+'`, `'(.*)*'`, `'([0-9]+){2,}'`, `'(\\d+)\\1'`, `'(?=Rp)'`; accepts valid named-group patterns `Rp\\s?(?<amount>[\\d.,]+)`.
- Filters `isGroupSummary`, `isOngoing`, SMS package `com.google.android.apps.messaging`, muted packages, and truncates text >512 chars.
- Evaluates `corpusFixtures.json` (>=25 samples across BCA, Mandiri, BRI, GoPay, DANA, multi-amount `Saldo` strings, promos, incoming credits `Transfer masuk`, unknown QRIS generic fallback) with **100% accuracy**, honoring `autoLogHighConfidence = false` default (`confirmed = 0`) vs `true` (`confirmed = 1`).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/parser/__tests__/parser.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `idrNormalizer.ts`, `redosValidator.ts`, `notificationParser.ts`, `defaultRules.json`, `corpusFixtures.json`**

- [ ] **Step 4: Run tests and typecheck to verify green**

Run: `npx jest src/parser/__tests__/parser.test.ts && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/parser
git commit -m "feat(parser): add ReDoS validator, IDR decimal normalizer, and 5-provider notification corpus"
```

---

### Task 6: E2EE Backup (`.frugalcial` JSON v1 + PBKDF2/AES-GCM), Rule Sync Client, and Google Drive Sync

**Files:**
- Create: `src/backup/cryptoEnvelope.ts`, `src/backup/backupService.ts`, `src/backup/driveClient.ts`, `src/parser/ruleSyncClient.ts`
- Test: `src/backup/__tests__/backupAndSync.test.ts`

**Interfaces:**
- Consumes: `BudgetLedger`, `SqliteExecutor`, `validateRegexSafety`, `RemoteRuleManifestSchema`, `BackupSnapshotV1Schema`
- Produces:
  - `encryptBackupSnapshot(snapshot: BackupSnapshotV1, passphrase: string, cryptoBackend?: CryptoBackend): Promise<Uint8Array>`
  - `decryptBackupSnapshot(blob: Uint8Array, passphrase: string, cryptoBackend?: CryptoBackend): Promise<BackupSnapshotV1>`
  - `createBackupService(db: SqliteExecutor, cryptoBackend?: CryptoBackend)` (atomic export/restore with pre-restore fallback)
  - `createDriveSyncClient(fetchFn: FetchLike)` (`buildOAuthRedirectUrl`, `uploadEncryptedBackup`, `downloadEncryptedBackup`, `findLatestBackupFile`)
  - `syncRulesFromRemote(fetchFn: FetchLike, db: SqliteExecutor, manifestUrl: string, etag?: string | null)`

- [ ] **Step 1: Write failing tests (`src/backup/__tests__/backupAndSync.test.ts`)**

Test:
- Encrypted `.frugalcial` binary starts with `FRUG\x01`, contains zero plaintext strings (`BCA`, merchant, amount), and decrypts identically using Web Crypto SubtleCrypto / Node crypto (`>= 210,000` PBKDF2 iterations + AES-256-GCM).
- Wrong passphrase throws explicit `DecryptionError` without mutating existing DB rows.
- Corrupted/schema-incompatible JSON inside valid envelope fails Zod validation cleanly without wiping DB.
- Valid restore performs atomic snapshot replace across all tables including `muted_packages` and `savings_ledger`.
- `syncRulesFromRemote` checks `If-None-Match` `304`, rejects manifests with ReDoS patterns without altering DB, and upserts valid rules while keeping `muted_packages` intact.
- `buildOAuthRedirectUrl` generates full-page redirect URL (`response_type=token`, `scope=https://www.googleapis.com/auth/drive.appdata`, no popup dependency).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/backup/__tests__/backupAndSync.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `cryptoEnvelope.ts`, `backupService.ts`, `driveClient.ts`, `ruleSyncClient.ts`**

- [ ] **Step 4: Run tests and typecheck to verify green**

Run: `npx jest src/backup/__tests__/backupAndSync.test.ts && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/backup src/parser/ruleSyncClient.ts
git commit -m "feat(backup): implement PBKDF2+AES-GCM .frugalcial envelope, atomic restore, Drive OAuth client, and rule sync"
```

---

### Task 7: Design Tokens, Accessibility Engine, and Core UI Components

**Files:**
- Create: `src/ui/theme.ts`, `src/ui/accessibility.ts`, `src/ui/LedgerProvider.tsx`
- Create: `src/components/TokenProgressBar.tsx`, `src/components/ConfirmationCard.tsx`, `src/components/TransactionRow.tsx`, `src/components/QuickAmountInput.tsx`, `src/components/SpendingPeakChart.tsx`
- Test: `src/components/__tests__/components.test.tsx`

**Interfaces:**
- Consumes: `BudgetLedger`, `QuotaSnapshot`, `LedgerTransaction`, `InsightsSummary`, `formatIdr`
- Produces: Accessible React Native components adhering to `PRD.md` Section 8 + unslopped quiet neutral chrome + WCAG AA >=4.5:1 contrast + `tabular-nums` + `<=1.5x` capped font scaling + 44x44 dp Compact Mode touch immunity.

- [ ] **Step 1: Write failing UI component & accessibility tests (`src/components/__tests__/components.test.tsx`)**

Test:
- `computeEffectiveFontScale(osScale, appScale)` caps stacked scaling at `<= 1.5`.
- `TokenProgressBar` renders `75%`, `Rp75.000`, `base + carryover` breakdown when `carryoverAmount > 0`, `1%` floor text when `critical`, and `120% terpakai — Over by Rp20.000` when depleted.
- `ConfirmationCard` renders truncated snippet, cross-day badge, stacks buttons vertically when `width < 380` and `fontScale >= 1.35`, enforces `minHeight: 44`, and triggers Confirm/Ignore/Edit/Mute callbacks.
- `TransactionRow` switches layout to 2-line wrap at `effectiveScale >= 1.2` and maintains `minHeight: 44` even when `compactMode = true`.
- `QuickAmountInput` increments amount cleanly on `+5rb`, `+10rb`, `+15rb`, `+25rb`, `+50rb` chip presses.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/components/__tests__/components.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `theme.ts`, `accessibility.ts`, `LedgerProvider.tsx`, and all 5 UI components**

- [ ] **Step 4: Run tests and typecheck to verify green**

Run: `npx jest src/components/__tests__/components.test.tsx && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/ui src/components
git commit -m "feat(ui): implement theme tokens, capped font scaling, and core Frugalcial components"
```

---

### Task 8: Expo Router Screens (`SCR-01`–`SCR-05`) and Navigation Shell

**Files:**
- Create: `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `app/(tabs)/index.tsx`, `app/(tabs)/insights.tsx`, `app/(tabs)/settings.tsx`, `app/onboarding.tsx`, `app/add-transaction.tsx`
- Create: `src/native/androidBridge.ts` (typed wrapper with safe Web/non-Android fallback)
- Test: `app/__tests__/screens.test.tsx`

**Interfaces:**
- Consumes: `LedgerProvider`, `src/components/*`, `src/backup/*`, `src/native/androidBridge.ts`
- Produces: Complete `SCR-01` Onboarding (single-screen quota + presets + `Monthly ÷ 30` helper), `SCR-02` Home (TokenProgressBar, non-blocking `ask` rollover banner, Android 13+ Restricted Settings 2-step setup/health banner, 2-card cap + `+N pending` expander, 5s Undo snackbar, transaction list, `+` FAB), `SCR-03` Quick Add/Edit modal, `SCR-04` Insights & Safe Savings adjust/withdraw + drill-down modal, `SCR-05` Settings (`auto_log_high_confidence` default OFF, font scale/compact toggles, listener health + `muted_packages`, backup/Drive sync, rule sync, Saweria/Ko-fi + GitHub Issues links).

- [ ] **Step 1: Write failing screen behavior tests (`app/__tests__/screens.test.tsx`)**

Test:
- `OnboardingScreen` sets `Rp100.000` via preset chip and submits in 1 step with `save` rollover default.
- `HomeScreen` caps pending cards to 2 with `+1 pending` expander, shows non-blocking `ask` banner without blocking transaction feed, triggers 5-second Undo after Confirm/Ignore, and shows Android 13+ Restricted Settings 2-step unlock card when listener is disconnected on Android.
- `QuickAddModal` records a `Rp15.000` cash expense in 3 steps (`preset` -> `Save`) and renders past-day warning notice when editing yesterday's entry.
- `InsightsScreen` switches 7d/30d/Peak Hours and adjusts Safe Savings via `recordSavingsAdjustment`.
- `SettingsScreen` toggles `auto_log_high_confidence` (starts OFF), font scale, Compact Mode, and exposes Saweria/Ko-fi and GitHub Issues URLs cleanly.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest app/__tests__/screens.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `src/native/androidBridge.ts` and Expo Router screens (`app/**`)**

- [ ] **Step 4: Run tests and typecheck to verify green**

Run: `npx jest app/__tests__/screens.test.tsx && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add app src/native
git commit -m "feat(app): implement Expo Router screens SCR-01 through SCR-05 and Android bridge wrapper"
```

---

### Task 9: Native Android Kotlin Module & Expo Config Plugin

**Files:**
- Create: `plugins/withFrugalcialAndroid.ts` (or `.js`), `plugins/android/FrugalcialDbHelper.kt`, `plugins/android/FrugalcialParser.kt`, `plugins/android/FrugalcialNotificationListenerService.kt`, `plugins/android/FrugalcialNotificationActionReceiver.kt`, `plugins/android/FrugalcialNotificationModule.kt`, `plugins/android/FrugalcialPackage.kt`
- Test: `plugins/__tests__/androidPlugin.test.ts`

**Interfaces:**
- Consumes: `src/parser/defaultRules.json`, SQLite v1.1 DDL, `app.json` config plugin hook
- Produces: Complete Expo Config Plugin wiring AndroidManifest (`BIND_NOTIFICATION_LISTENER_SERVICE`, `POST_NOTIFICATIONS`, `BroadcastReceiver`, `tools:node="remove"` for `com.google.android.gms.permission.AD_ID`), native Kotlin SQLite WAL capture/shade action pipeline (no HeadlessJS), `onListenerConnected`/`requestRebind`, `isIgnoringBatteryOptimizations`, and Android 13+ App Details Restricted Settings launcher.

- [ ] **Step 1: Write failing config-plugin & Kotlin parity tests (`plugins/__tests__/androidPlugin.test.ts`)**

Test:
- Config plugin injects `NotificationListenerService` service with `BIND_NOTIFICATION_LISTENER_SERVICE`, injects `FrugalcialNotificationActionReceiver`, adds `POST_NOTIFICATIONS`, strips `AD_ID` (`tools:node="remove"`), and registers `FrugalcialPackage` in `MainApplication`.
- Kotlin files contain required WAL/FK/timeout pragmas, `EXTRA_BIG_TEXT`, `FLAG_GROUP_SUMMARY`, `FLAG_ONGOING_EVENT`, 512-char truncation, 60-second `created_at_ms` dedup query, lazy `daily_budgets` upsert, `BroadcastReceiver` Confirm/Ignore handling, `requestRebind`, and `isIgnoringBatteryOptimizations`.
- Embedded/default Kotlin rule table matches `src/parser/defaultRules.json` package IDs and `tx_type` values.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest plugins/__tests__/androidPlugin.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `plugins/withFrugalcialAndroid.js` (and/or `.ts`) + all 6 Kotlin files under `plugins/android/`**

- [ ] **Step 4: Run tests and typecheck to verify green**

Run: `npx jest plugins/__tests__/androidPlugin.test.ts && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add plugins app.json
git commit -m "feat(android): implement Kotlin NotificationListenerService, shade BroadcastReceiver, and Expo Config Plugin"
```

---

### Task 10: Full Privacy, Security, Web WASM Export (`dist/`), and End-to-End Verification

**Files:**
- Create: `src/__tests__/privacyAndBuildAudit.test.ts`
- Verify: `npx jest`, `npx tsc --noEmit`, `npx expo export --platform web`

- [ ] **Step 1: Write privacy, zero-telemetry, and static export verification tests (`src/__tests__/privacyAndBuildAudit.test.ts`)**

Test:
- `app.json` has `updates.enabled === false` and `updates.checkAutomatically === 'NEVER'`.
- `public/_headers` and `vercel.json` both define `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`.
- `package.json` contains zero analytics/telemetry/ad SDKs (no Firebase, Sentry, Segment, Mixpanel, Amplitude, AppsFlyer, Facebook SDK, AdMob).
- Source tree contains zero `toISOString().slice(0, 10)` or `strftime('%H'` anti-patterns.

- [ ] **Step 2: Run full Jest suite, TypeScript strict check, and Expo static Web export**

Run:
- `npx jest`
- `npx tsc --noEmit`
- `npx expo export --platform web --output-dir dist`
Verify `dist/_headers` exists and inspect `dist/` assets for zero telemetry URLs.

- [ ] **Step 3: Commit**

```bash
git add src/__tests__/privacyAndBuildAudit.test.ts
git commit -m "test: add privacy, COOP/COEP header, and anti-pattern regression guards"
```
