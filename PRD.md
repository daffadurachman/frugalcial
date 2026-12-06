
# Frugalcial product requirements document

## 1. Document overview

| Field | Value |
| --- | --- |
| Product name | Frugalcial |
| Document version | 1.1 |
| Product category | Open-source personal finance and behavioral budgeting application |
| Document status | v1.1 (architecture, Option A Web stack, and SQLite schema locked) |
| Maintainers | Daffa and Azzizah (two-person team, Yogyakarta, Indonesia) |

### Executive summary

Frugalcial is an open-source, zero-telemetry personal finance application for Indonesian users. It addresses two behaviors that cause standard expense trackers to fail: users abandon manual transaction logging because of high entry friction, and middle-to-low income earners often spend impulsively right after receiving income. Frugalcial replaces retrospective spreadsheets with an AI-usage-style daily spending quota bar that counts down from 100% as spending happens. On Android, an on-device notification listener parses bank and e-wallet transaction alerts automatically with a 1-tap fallback card. All transaction data stays local-first in SQLite, with optional end-to-end encrypted (E2EE) or user-owned Google Drive sync so the developers never hold plaintext financial records.

### Product vision

Give Indonesian users a private, low-effort way to control daily spending without surrendering financial history to commercial data collectors.

### Product purpose

Reduce daily overspending by turning abstract monthly budgets into a visible, real-time daily allowance, while cutting transaction logging time down to near zero on Android and a few seconds on Web.

### Problem statement

1. Commercial finance apps in Indonesia and many closed-source personal finance apps collect sensitive user data without offering clear product improvements or verifiable privacy guarantees.
2. Users across age groups drop manual expense tracking quickly because opening an app and filling forms for every small purchase takes too much effort.
3. Middle-to-low income users frequently allocate new income to immediate purchases, leading to monthly deficits ("besar pasak daripada tiang").
4. Standard expense charts are retrospective; users see that they overspent only after the money is gone.

### Proposed solution

Build a hybrid Android and Web/PWA application using React Native (Expo) with the Hermes engine and local SQLite storage. Pair automatic Android notification parsing with a 100% daily "spending token" progress bar that updates after each transaction, resets at midnight according to user rollover preferences, and flags peak spending hours and days through simple charts.

## 2. Background and context

### Origin of the idea

Frugalcial started as a collaborative open-source project by two developers based in Yogyakarta (Daffa and Azzizah). The initial concept targeted young Indonesian adults with limited financial literacy, along with a secondary idea to support older adults through a separate classic interface modeled after BCA mobile banking.

### Problems discussed in previous conversations

During scoping, the founders raised three core pain points: widespread distrust of closed-source apps demanding unnecessary user data, behavioral friction causing Indonesian users to abandon manual expense logging, and impulsive post-payday spending. The founders also noted that reading mobile banking data directly is technically hard because mobile operating systems restrict cross-app access.

### Existing solutions and workflows

Users currently choose between three imperfect workflows:

| Existing approach | How users use it | Limitation discussed |
| --- | --- | --- |
| Commercial tracker apps | Manual entry or paid bank aggregators | Closed source, telemetry, unnecessary personal data collection |
| Bank e-statements and m-banking | Checking balance after purchases | Fragmented across banks and e-wallets; no daily spending brake |
| Spreadsheets or notes | Typing income and expenses by hand | High daily friction; most users stop updating within days |

### Why this product is needed

No widely used local tool combines zero-telemetry open-source code, automatic transaction capture across Indonesian banks and e-wallets without a commercial aggregator, and a live spending quota bar modeled on familiar AI usage meters.

### Relevant decisions from previous discussions

| Decision ID | Topic | Confirmed outcome | Status |
| --- | --- | --- | --- |
| DEC-01 | Platform and capture strategy | Hybrid: Android primary (local notification listener across banks/e-wallets) plus Web/PWA secondary (fast manual input and dashboard) | Confirmed |
| DEC-02 | Tech stack | React Native / Expo (TypeScript) running Hermes engine | Confirmed |
| DEC-03 | Target audience and UI v1 | Single primary segment (young adults / early workers) with one modern UI and lightweight font/compact accessibility toggles; defer classic m-BCA UI | Confirmed |
| DEC-04 | Data storage and sync | Local-first SQLite with optional E2EE sync or direct sync to user's own Google Drive; zero plaintext developer server | Confirmed |
| DEC-05 | Anti-impulsive mechanism | AI usage meter metaphor (100% daily quota dropping with purchases) plus real-time limit warnings and spending peak chart | Confirmed |
| DEC-06 | Midnight quota rollover | User chooses whether unused daily quota moves to Safe Savings or accumulates into the next day | Confirmed |
| DEC-07 | Parser resilience | Rule-based regex per package plus generic keyword/currency heuristic fallback and 1-tap confirmation card | Confirmed |
| DEC-08 | Sustainability and feedback | Open-source, non-commercial, Rp0 operating cost; profile page holds Saweria/Ko-fi donation links and GitHub Issues feedback link | Confirmed |

## 3. Goals and objectives

### Primary goals

1. Eliminate manual entry friction on Android by capturing bank and e-wallet transaction notifications locally on the device.
2. Curb impulsive spending by showing remaining daily allowance as a live 100% usage meter and alerting users when spending approaches the daily limit.
3. Guarantee verifiable user privacy through open-source code, zero telemetry, and local-first storage without a developer-operated plaintext database.

### Secondary goals

1. Support Web/PWA usage for fast manual logging and spending review.
2. Provide spending peak charts so users can spot the days and hours when they overspend most often.
3. Keep infrastructure and maintenance costs at Rp0 so a two-person team can maintain the project long term.

### Business and sustainability objectives

Because Frugalcial is non-commercial (DEC-08), sustainability objectives focus on zero fixed server spend, transparent open-source governance, and voluntary community support via donation links and user-submitted parser rules or feedback.

### User objectives

Users want to know immediately how much money is safe to spend today, log expenses across multiple Indonesian banks and e-wallets without typing every receipt, and keep sensitive financial records off third-party servers.

### Measurable success criteria and Key Performance Indicators (KPIs)

All numerical targets below are **Provisional** because zero telemetry prevents automatic server-side analytics. Measurement relies on opt-in user surveys, local testing benchmarks, and public repository metrics.

| Metric ID | KPI | Provisional target | Measurement method |
| --- | --- | --- | --- |
| KPI-01 | Notification parse accuracy (top 5 Indonesian providers) | 100% on pinned sample corpus; at least 90% on unseen real-world payloads | Automated unit test suite on pinned corpus + community payload evaluation |
| KPI-02 | Manual transaction entry speed | Under 8 seconds from app open to saved entry | Internal usability testing (Android and Web) |
| KPI-03 | Cold start to visible token bar | Under 1.5 seconds on mid-range Android devices | Local profiling on Android hardware |
| KPI-04 | Operating cost | Rp0 per month | Infrastructure audit (no paid backend servers) |
| KPI-05 | Telemetry leakage | 0 outbound analytics or tracking requests | Network packet inspection during QA |
| KPI-06 | Community feedback and rules | At least 5 community-verified bank regex rules post-v1 | GitHub pull requests and issue tracker |

## 4. Target users and personas

### Persona 1: Young Indonesian early-career worker (primary v1 target)

| Attribute | Detail |
| --- | --- |
| User type | University student or early-career worker (ages 19 to 35, middle-to-low income) |
| Background | Uses multiple Indonesian digital payment channels daily (BCA, BRI, Mandiri, GoPay, DANA, QRIS). Familiar with modern mobile apps and AI quota/usage bars. |
| Goals | Stop running out of money before the end of the month, know the safe spending limit for today, and save leftover daily allowance. |
| Pain points | Forgets to record cashless micro-transactions (coffee, snacks, QRIS stalls), dislikes filling long forms, and distrusts apps requiring phone numbers or bank credentials. |
| Needs | Automatic capture from bank notifications, an instant visual indicator of remaining daily budget, and simple peak-spending feedback. |
| Expected interaction | Checks the token progress bar before buying snacks or ordering food, taps "Confirm" or "Ignore" on occasional uncertain notification pop-ups, and reviews weekly spending peaks. |

### Persona 2: Privacy-conscious tech user (secondary v1 target, provisional)

| Attribute | Detail |
| --- | --- |
| User type | Software developer, researcher, or open-source advocate using Android and desktop Web |
| Background | Audits permissions and network traffic before trusting financial software. Willing to submit regex rules or bug reports on GitHub. |
| Goals | Track personal spending with complete local data ownership and optional encrypted backup to personal cloud storage. |
| Pain points | Closed-source apps lock data in proprietary clouds and embed third-party analytics SDKs. |
| Needs | Auditable open-source repository, local SQLite storage, encrypted export or personal Google Drive sync, and clean Web/PWA access. |
| Expected interaction | Installs Android APK or uses PWA, configures Google Drive backup, and submits bank notification patterns or feedback via GitHub Issues. |

### Persona 3: Older adult / parent user (deferred to post-v1)

| Attribute | Detail |
| --- | --- |
| User type | Adult over 39 years old accustomed to legacy Indonesian banking interfaces |
| Background | Comfortable with straightforward, high-contrast, low-animation screens similar to classic BCA mobile banking. |
| Goals | Monitor daily household cashflow without navigating complex charts or gestures. |
| Pain points | Small fonts, cluttered dashboards, and gesture-heavy modern interfaces cause confusion. |
| Needs | Large typography, simplified classic layout, and minimal navigation depth. |
| Expected interaction | Out of scope for v1 dedicated UI; partially supported in v1 only through basic font-size and compact-mode accessibility toggles. |

## 5. Product scope

### In scope (v1)

1. React Native / Expo (TypeScript) codebase targeting Android (primary) and Web/PWA (secondary).
2. Daily spending token system ("AI Usage Bar") showing remaining daily quota as a percentage and IDR value.
3. User-configurable midnight reset behavior: Safe Savings mode vs Accumulate mode.
4. Android on-device notification listener with rule-based regex parser and generic heuristic fallback across Indonesian banks and e-wallets.
5. 1-tap confirmation card for low-confidence or generic parsed notifications.
6. Fast manual expense and income entry (available on Android and Web).
7. Local SQLite persistence with encrypted file export/import and optional client-side Google Drive backup.
8. Spending peak bar chart showing highest spending hours and days.
9. Accessibility toggles (font size scaling and compact display mode).
10. Settings and profile screen containing Saweria/Ko-fi donation links and GitHub Issues feedback link.

### Out of scope (v1)

1. Dedicated dual-UI design system (classic m-BCA interface and age-gated onboarding at age 39).
2. Automatic notification capture on iOS or Web browsers (blocked by OS security boundaries).
3. Commercial Open Banking API integrations (SNAP BI, Brick, Finantier, or paid aggregators).
4. Developer-hosted backend servers, user registration databases, or plaintext cloud storage.
5. Telemetry, crash reporting SDKs that transmit user identifiers, or behavioral analytics trackers.
6. Automated bill splitting, investment portfolio tracking, or loan/credit card installment calculators.

### MVP scope

The MVP includes only P0 and selected P1 features required to close the core anti-impulsive loop: setting a daily allowance, viewing the 100% usage bar, logging spending manually or via Android notifications with 1-tap fallback, midnight rollover choice, basic spending peak chart, local SQLite persistence, and P1 local encrypted `.frugalcial` export/import. Optional Google Drive `appDataFolder` E2EE sync and remote JSON regex updates are P2 (Phase 4).

### Future development possibilities (post-v1)

1. Classic UI theme modeled after legacy Indonesian m-banking for older users.
2. Community-maintained regex rule marketplace or automated rule sync from GitHub.
3. Proactive pre-spending warnings tied to detected peak spending hours (e.g., "You usually overspend between 19:00 and 21:00").
4. Multi-wallet balance reconciliation and income-triggered automatic daily quota recalculation.
5. Self-hosted E2EE sync server option (Docker/PostgreSQL) for power users who prefer not to use Google Drive.

### Features that should not be implemented yet

Do not build custom authentication servers, user profiles on developer infrastructure, multi-currency forex engines, AI LLM cloud chat assistants, or dual-UI theme switching during v1. Each adds operational cost, privacy risk, or maintenance overhead for a two-person team.

## 6. Functional requirements

### FR-001: Daily spending quota setup and AI usage bar

| Attribute | Specification |
| --- | --- |
| Feature ID | FR-001 |
| Feature name | Daily spending quota setup and AI usage bar |
| Description | Allows the user to configure a daily spending allowance in IDR and displays remaining allowance as a percentage bar from 100% down to 0%, modeled after AI token usage meters. |
| Purpose | Convert budgeting into an instant visual limit that discourages impulsive spending before purchase. |
| User role | All users (Android and Web) |
| Preconditions | App is initialized and local SQLite database is migrated. |
| Main workflow | 1. User opens the app for the first time or taps "Set daily quota". 2. User enters base daily allowance (e.g., `Rp100.000`, using quick presets or optional monthly ÷ 30 helper). 3. System stores `base_allocation` in `daily_budgets` for today's branded local calendar date (`LocalDate` `YYYY-MM-DD`, never UTC `toISOString()`). 4. Effective daily allocation is `base_allocation + carryover_amount`; `spent` is computed live via indexed `COALESCE(SUM(amount), 0)` over `transactions` (`type = 'expense' AND confirmed = 1`). 5. Home screen renders the usage bar at 100% with remaining `id-ID` IDR amount (`Rp100.000`) and updates immediately after each confirmed expense. |
| Alternative workflows | User updates base allowance mid-day: system updates `base_allocation` while preserving today's `carryover_amount` and computed `spent`. When `carryover_amount > 0`, the bar displays the breakdown (e.g., `Rp100.000 + Rp20.000 sisa kemarin`). If `spent > effective_allocation`, percentage clamps at 0% and displays overspend magnitude + badge (e.g., `115% terpakai — Over by Rp15.000`). |
| Expected behavior | Remaining percentage follows `max(0, ((effective_allocation - spent) / effective_allocation) * 100)`. Contiguous half-open visual bands: normal (`> 50%`), caution (`> 20%` to `<= 50%`), critical (`> 0%` to `<= 20%`, displaying a `1%` floor while `remaining > 0`), depleted (`<= 0%`, when `remaining <= 0`). All UI figures use `id-ID` dot formatting (`Rp100.000`) and `tabular-nums`. |
| Error handling | Reject zero, negative, or non-numeric allocations with inline validation message: "Enter a daily quota greater than Rp0." |
| Acceptance criteria | Given a base allocation of Rp100.000 and a confirmed Rp25.000 expense, the bar displays 75% and Rp75.000 remaining within 100 ms. Given Rp99.600 spent, the bar displays 1% (critical, not depleted). Given Rp120.000 spent, the bar displays 0% and "120% terpakai — Over by Rp20.000". |
| Priority | P0 |

### FR-002: Midnight quota reset and user-selected rollover

| Attribute | Specification |
| --- | --- |
| Feature ID | FR-002 |
| Feature name | Midnight quota reset and user-selected rollover |
| Description | Resets the daily spending quota at 00:00 device local time and applies the user's chosen policy to any unused positive balance from the previous day. |
| Purpose | Let users decide whether leftover daily allowance locks into savings or carries over into tomorrow's spending room (DEC-06). |
| User role | All users |
| Preconditions | At least one prior `daily_budgets` record exists and system clock crosses `00:00` local time (or app opens on a new calendar date). |
| Main workflow | 1. System detects current local calendar date (`LocalDate`) differs from latest unresolved `daily_budgets.date`. 2. System computes `leftover = max(0, (previous.base_allocation + previous.carryover_amount) - computed_spent(previous.date))`. 3. If user preference is `save`, system inserts `leftover` into `savings_ledger` (`entry_type = 'rollover'`, guarded by partial unique index `idx_savings_rollover_once`) and creates today's row with `base_allocation`, `carryover_amount = 0`. 4. If user preference is `accumulate`, system creates today's row with `base_allocation`, `carryover_amount = leftover`. 5. If user preference is `ask`, system renders a non-blocking top banner on Home (never a blocking modal) letting the user pick Save or Carry Over while allowing immediate manual entry. |
| Alternative workflows | Any background or foreground write (Kotlin listener or Expo JS) lazily upserts today's `daily_budgets` row (`rollover_resolved = 0`) if missing—and `transactions` carries no FK to `daily_budgets`—so post-midnight background alerts never fail before app open. If the app was not opened for multiple consecutive days, rollover settles only the latest unresolved active date so missed days do not inflate phantom savings. Users can log signed `adjustment` or `withdrawal` entries in `savings_ledger` from `SCR-04` to correct Safe Savings after missed cash logs. If previous day was overspent (`leftover == 0`), today starts fresh at `base_allocation` (`carryover_amount = 0`). |
| Expected behavior | Rollover calculation executes idempotently once per calendar date (`rollover_resolved = 1` + `idx_savings_rollover_once`), so restarting the app never double-counts savings or carryover. |
| Error handling | If device timezone or clock moves backward (date earlier than latest record), do not trigger a reset and display a non-blocking clock notice. |
| Acceptance criteria | With `save` mode, Rp20.000 leftover adds exactly Rp20.000 (`entry_type = 'rollover'`) to Safe Savings once and today starts at base quota. With `accumulate` mode, today starts at `base_allocation` + `carryover_amount = Rp20.000`. With `ask` mode, non-blocking Home banner executes selection once and dismisses cleanly. |
| Priority | P0 |

### FR-003: Fast manual transaction logging

| Attribute | Specification |
| --- | --- |
| Feature ID | FR-003 |
| Feature name | Fast manual transaction logging |
| Description | Provides a minimal form accessible in one tap from the home screen to record expenses or income manually. |
| Purpose | Guarantee full usability on Web/PWA, cover cash purchases (warung, parking, street food), and act as backup if notification capture misses an alert. |
| User role | All users (Android and Web) |
| Preconditions | App is open on Home screen. |
| Main workflow | 1. User taps the primary "+" action button. 2. Numeric keypad opens focused on the Amount field with quick IDR preset chips (`+5rb`, `+10rb`, `+15rb`, `+25rb`, `+50rb`). 3. User enters amount (default type: Expense, default category: `jajan`), optionally adds a short note or selects Income. 4. User taps Save. 5. Ledger service lazily ensures today's `daily_budgets` row exists and inserts into `transactions` with `source_app = 'MANUAL'`, `source_package = NULL`, `budget_date` (`LocalDate`), `local_hour`, `created_at_ms`, and `confirmed = 1`. 6. Live computed spend updates the daily usage bar immediately if type is Expense. |
| Alternative workflows | User logs an Income entry: stored in `transactions` with `type = 'income'`; does not deduct from daily spending quota (optional prompt to adjust base daily quota). Editing or deleting a today transaction immediately updates computed daily spend and resets `FR-006` threshold latches if remaining rises back above the threshold. Editing or deleting a past-day transaction updates historical analytics only and displays a notice that already-settled `savings_ledger` / rollover values are not retroactively rewritten (adjustable manually on `SCR-04`). |
| Expected behavior | Saving a manual expense completes locally in under 100 ms with no network dependency. |
| Error handling | Empty or zero amount disables Save button and shows inline validation. Database write failure rolls back UI state and displays an error toast with retry option. |
| Acceptance criteria | User can record a Rp15.000 cash expense in 3 steps or fewer (open `+` -> enter amount/chip -> tap Save) in under 8 seconds (`KPI-02`). Deleting a today transaction restores computed spend and updates the usage bar accurately. |
| Priority | P0 |

### FR-004: Android notification listener and multi-bank parser

| Attribute | Specification |
| --- | --- |
| Feature ID | FR-004 |
| Feature name | Android notification listener and multi-bank parser |
| Description | Listens locally to Android status-bar notifications from banking and e-wallet apps, extracts transaction amount and merchant/source using regex rules or generic heuristics, and logs or queues the transaction. |
| Purpose | Remove manual entry friction across Indonesian banking and e-wallet apps (BCA, Mandiri, BRI, GoPay, DANA, and others) without requiring bank logins or servers. |
| User role | Android users who explicitly grant Notification Access permission |
| Preconditions | Android device; user has enabled Android `NotificationListenerService` permission for Frugalcial in OS settings. |
| Main workflow | 1. Native Kotlin `NotificationListenerService` captures `(package_name, title, EXTRA_BIG_TEXT ?? EXTRA_TEXT, EXTRA_SUB_TEXT, notification_key, post_time_ms)` directly in native code without waking HeadlessJS. 2. Native filter discards `FLAG_GROUP_SUMMARY` and `FLAG_ONGOING_EVENT` notifications, skips SMS packages (excluded in v1) and packages in `muted_packages`, and truncates text to 512 chars. 3. Native parser checks active `parser_rules` matching `package_name` (multiple rules per app supported via `rule_id` PK) and normalizes IDR amounts deterministically (stripping trailing `[.,]\d{2}` decimal cents before removing thousand separators; extracting named `(?<amount>...)` group). 4. Native writer deduplicates via a sliding 60-second SQLite query on `idx_tx_dedup (source_package, amount, created_at_ms)` (`ABS(created_at_ms - ?) <= 60000`) over a WAL connection (`PRAGMA journal_mode=WAL; busy_timeout=5000`), lazily ensuring today's `daily_budgets` row exists. 5. By default (`auto_log_high_confidence = false`, resolving `OQ-02`), high-confidence debit matches insert with `confirmed = 0` and trigger a 1-tap confirmation card/actionable notification (`FR-005`). If the user explicitly opts in (`auto_log_high_confidence = true` in Settings), high-confidence debit matches insert with `confirmed = 1`, compute updated daily spend in Kotlin, and trigger local quota threshold alerts (`FR-006`). 6. Raw notification text is persisted locally only if `store_raw_payload` is enabled. |
| Alternative workflows | Package has no dedicated rule: native generic Indonesian heuristic matches `Rp`/`IDR` combined with debit keywords (`berhasil`, `pembayaran`, `transfer ke`, `QRIS`, `debit`, `tarik tunai`), excludes balance and credit keywords (`saldo`, `sisa`, `limit`, `masuk`, `diterima`, `top up berhasil`, `refund`, `cashback`), and always inserts `confirmed = 0` (`FR-005`). |
| Expected behavior | Runs fully offline in native Kotlin even when the React Native UI is swiped away or killed. Supports updating `parser_rules` via an optional manual sync from the public GitHub raw JSON rules file (`API-001`) while preserving `muted_packages`. |
| Error handling | Static ReDoS validator rejects nested quantifiers, backreferences, and lookarounds before saving rules; malformed rules skip safely to generic heuristics. Listener health tracks `onListenerConnected()`/`onListenerDisconnected()`, calls `requestRebind()` on foreground, and checks `PowerManager.isIgnoringBatteryOptimizations()`. On Android 13+ sideloaded APKs, a Home setup card guides users through the 2-step Restricted Settings unlock (`App Info -> ⋮ -> Allow restricted settings` -> `Notification Access`). |
| Acceptance criteria | Pinned sample corpus (BCA, Mandiri, BRI, GoPay, DANA—including `Rp35.000,00`, `IDR 35,000.00`, and multi-amount `Saldo` payloads) parses exact IDR integers with 100% accuracy in automated tests. Unknown bank notifications containing "Pembayaran QRIS Rp35.000 berhasil" queue a pending 1-tap confirmation with amount `35000`. Promotional ("Diskon Rp50.000") and incoming credit ("Transfer masuk Rp500.000 berhasil") alerts never auto-deduct. |
| Priority | P0 |

### FR-005: 1-tap confirmation card for uncertain transactions

| Attribute | Specification |
| --- | --- |
| Feature ID | FR-005 |
| Feature name | 1-tap confirmation card for uncertain transactions |
| Description | Displays a compact confirmation card (both as a local actionable notification or top banner in-app) for all detected bank/e-wallet transactions by default (`auto_log_high_confidence = false`), or for medium/low-confidence alerts when the user opts into auto-deduct. |
| Purpose | Prevent bank message format changes or promo spam from silently corrupting the daily spending bar. |
| User role | Android users |
| Preconditions | FR-004 queued a transaction record with `confirmed = 0`. |
| Main workflow | 1. App (or actionable Android notification) shows pending card with `[App]`, formatted amount (`Rp50.000`), truncated 1-line merchant/text snippet, date badge (if cross-day), and two buttons: "Confirm" and "Ignore". 2. Tapping "Confirm" sets `confirmed = 1` (via ledger service in-app or native Kotlin `BroadcastReceiver` from the Android shade when killed), recalculating live spend and removing the card. 3. Tapping "Ignore" sets `confirmed = -1` without altering quota. 4. In-app Confirm or Ignore displays a 5-second Undo snackbar that reverses the status cleanly. |
| Alternative workflows | User taps the amount on the card to edit a misparsed number or switch type to `Income` before confirming. User can mute `source_package` directly into `muted_packages` from the card. Confirming a cross-day pending card (received before midnight) prompts whether to count it against today's quota or record it on its original date without silently mutating settled `savings_ledger`. Home caps visible pending cards to 2 with a "+N pending" expander. |
| Expected behavior | Pending cards remain visible until resolved and do not alter the 100% usage bar until confirmed (`confirmed = 1`). |
| Error handling | Native shade `BroadcastReceiver` writes directly to SQLite WAL (`busy_timeout = 5000`); when the app returns to foreground, UI state reconciles from SQLite without duplicating deductions. |
| Acceptance criteria | Confirming a pending Rp50.000 card deducts exactly Rp50.000 once; tapping Undo within 5 seconds restores the card and prior quota. Ignoring sets `confirmed = -1` leaving spend unchanged, and muting writes `source_package` into `muted_packages`. |
| Priority | P0 |

### FR-006: Real-time daily quota warnings

| Attribute | Specification |
| --- | --- |
| Feature ID | FR-006 |
| Feature name | Real-time daily quota warnings |
| Description | Triggers local device notifications and in-app visual alerts when daily spending crosses warning thresholds (locked v1.1: `<=20%` remaining and `<=0%` remaining). |
| Purpose | Deliver timely behavioral friction right when impulsive spending occurs. |
| User role | All users (local push on Android; in-app banner on Web) |
| Preconditions | A confirmed expense updates today's computed daily spend (from Kotlin background path or TS foreground path). |
| Main workflow | 1. Budget engine computes remaining percentage from live `SUM(amount)` after a confirmed expense. 2. If remaining crosses at or below 20% for the first time today, trigger a local warning notification ("20% daily quota left: Rp20.000 remaining"). 3. If remaining hits `<= 0%`, trigger a depleted alert ("Daily quota reached. Extra spending today goes over budget"). |
| Alternative workflows | User disables push warnings in Settings; alerts appear only inside the app UI. If deleting/editing a transaction or increasing `base_allocation` lifts remaining percentage back above `> 20%` or `> 0%`, the corresponding daily alert latch (`last_alert_date_20` / `last_alert_date_0`) resets so a genuine later drop still warns the user. |
| Expected behavior | Each threshold alert fires at most once per breach cycle per calendar day to avoid notification fatigue while still re-arming after accidental entry deletions. |
| Error handling | If Android notification posting permission (Android 13+ `POST_NOTIFICATIONS`) is denied, degrade gracefully to in-app banners without crashing. |
| Acceptance criteria | Crossing from 30% to 15% remaining triggers exactly one low-quota alert. A second expense dropping from 15% to 5% does not repeat the 20% alert. |
| Priority | P1 |

### FR-007: Spending peak analytics chart

| Attribute | Specification |
| --- | --- |
| Feature ID | FR-007 |
| Feature name | Spending peak analytics chart |
| Description | Visualizes confirmed expenses over time using bar charts grouped by day of week (last 7 or 30 days) and by hour of day, highlighting the peak spending slot. |
| Purpose | Help users identify when they are most vulnerable to impulsive purchases and review weekly patterns. |
| User role | All users |
| Preconditions | At least one confirmed expense exists in `transactions`. |
| Main workflow | 1. User navigates to the Insights tab. 2. App queries indexed local SQLite aggregations grouped by `budget_date` and by `local_hour` (avoiding SQLite `strftime('%H')` UTC offset shifts on WIB/WITA/WIT timestamps). 3. Chart renders bars with the highest-spending bar visibly emphasized and labeled with `id-ID` IDR total. 4. User taps a bar to view the underlying transactions from that day or hour window. |
| Alternative workflows | User toggles between "7 days", "30 days", and "Peak hours" views. If no data exists, display an informative empty state explaining that charts populate after the first confirmed expense. |
| Expected behavior | Aggregations run locally via `idx_tx_budget_filter` and `idx_tx_hour` on both Android and Web (`expo-sqlite` Web WASM). |
| Error handling | Large transaction histories paginate drill-down lists to avoid UI lag. |
| Acceptance criteria | Given 5 confirmed transactions across 3 days with peak spend of Rp140.000 on Friday, Friday's bar is marked as the peak and tapping it lists only Friday's confirmed expenses; hourly bars match WIB/WITA/WIT local hour accurately. |
| Priority | P1 |

### FR-008: Local encrypted backup and optional Google Drive sync

| Attribute | Specification |
| --- | --- |
| Feature ID | FR-008 |
| Feature name | Local encrypted backup and optional Google Drive sync |
| Description | Enables users to export/import an encrypted snapshot of their local SQLite data and optionally sync encrypted backups to their personal Google Drive `appDataFolder` via client-side OAuth. |
| Purpose | Protect user financial history against phone loss or reinstall while upholding zero developer access to plaintext data (DEC-04). |
| User role | All users (optional opt-in) |
| Preconditions | User navigates to Settings > Backup & Sync and creates a local encryption passphrase. |
| Main workflow | 1. User enters a passphrase to derive a 256-bit key locally via one locked cross-platform envelope: canonical versioned JSON v1 snapshot + PBKDF2-HMAC-SHA256 (`>= 210,000` iterations, 16-byte random salt) + AES-256-GCM (12-byte random IV), implemented with `react-native-quick-crypto` (Android) and Web Crypto API (Web). 2. For local export (P1), app writes an encrypted `.frugalcial` file to user-selected device storage. 3. For Google Drive sync (P2), user signs in via client-side Google OAuth (`drive.appdata` scope only; full-page OAuth redirect flow on Web—no popups due to `COOP: same-origin`) and uploads the ciphertext directly to Google Drive via manual on-demand sync on Web (due to 1-hour SPA access tokens without refresh tokens). 4. On restore, user enters the passphrase; app decrypts in memory, validates the JSON schema + `schema_version` with Zod, saves an automatic pre-restore local backup, and atomically replaces local SQLite tables. |
| Alternative workflows | User skips cloud sync completely and operates 100% offline. If local and cloud backups differ, prompt user to choose "Keep local" or "Replace with cloud" (atomic snapshot replace only in v1; multi-device merge by ID is deferred to post-v1, resolving `OQ-03`). |
| Expected behavior | Passphrase never leaves the device. Google Drive receives only ciphertext. Developers have no server in the sync path. |
| Error handling | Wrong passphrase or corrupted Zod payload returns a clear decryption/validation error without modifying current local data. Offline sync attempts queue cleanly and display "Last synced" timestamp. |
| Acceptance criteria | Exported `.frugalcial` file contains zero readable JSON/SQL plaintext strings and decrypts identically between Android and Web. Restoring with the correct passphrase reproduces exact budgets, transactions, muted packages, and Safe Savings. |
| Priority | P1 (Local encrypted `.frugalcial` export/import), P2 (Optional Google Drive `appDataFolder` sync) |

### FR-009: Accessibility controls, donation links, and feedback channel

| Attribute | Specification |
| --- | --- |
| Feature ID | FR-009 |
| Feature name | Accessibility controls, donation links, and feedback channel |
| Description | Settings screen providing lightweight UI accessibility toggles (font scale and compact mode), rollover preferences, parser rule updates, voluntary donation links (Saweria/Ko-fi), and a direct feedback link (GitHub Issues). |
| Purpose | Support readable typography without maintaining two separate UIs in v1 (DEC-03) and keep the open-source project sustainable at zero cost (DEC-08). |
| User role | All users |
| Preconditions | User opens Settings/Profile tab. |
| Main workflow | 1. User toggles font size (Normal `1.0x`, Large `1.2x`, Extra Large `1.35x`, capped at `<= 1.5x` effective scale with OS font scaling), Compact Mode, rollover mode, or `Auto-deduct verified bank alerts` (`auto_log_high_confidence`, default `false`); settings validate via Zod and persist in `app_settings`. 2. User taps "Support Frugalcial" to open external browser link to Saweria or Ko-fi. 3. User taps "Send Feedback / Report Bank Format" to open GitHub Issues (with pre-filled issue template URL). |
| Alternative workflows | User taps "Update Bank Parser Rules" to fetch the versioned open-source regex JSON file from GitHub (`API-001`), run Zod schema + static ReDoS validation, and upsert `parser_rules` without modifying `muted_packages`. |
| Expected behavior | External links open in the system browser without embedding tracking parameters. |
| Error handling | Offline click on external links or rule update displays a clear offline message without losing local settings. |
| Acceptance criteria | Changing font scale up to Extra Large (`<= 1.5x` effective cap) increases typography across Home and Insights without clipping buttons or `TransactionRow` on 360 dp screens. Donation and GitHub feedback links open valid URLs cleanly. |
| Priority | P1 (Accessibility and Rollover settings), P2 (Remote parser rule refresh) |

## 7. User stories and user flows

### User stories

| Story ID | User story | Relevant feature | Acceptance criteria | Expected result |
| --- | --- | --- | --- | --- |
| US-001 | As a young worker, I want to set a daily spending quota and see it drop from 100% like an AI usage bar, so that I stop buying impulsive snacks once my quota gets low. | FR-001, FR-006 | Setting Rp100.000 shows 100%; logging Rp30.000 updates bar to 70%; hitting <=20% sends one warning. | Live quota bar reflects exact remaining percentage and `id-ID` IDR value. |
| US-002 | As an Android user, I want my BCA, Mandiri, BRI, GoPay, and DANA payment notifications captured locally with 1-tap confirmation (and optional auto-deduct opt-in), so that I do not abandon tracking due to manual typing. | FR-004 | Supported bank notifications parse amount locally in Kotlin while backgrounded and queue 1-tap cards by default (`auto_log_high_confidence = false`), or auto-deduct if opted in. | Transaction captured locally with correct amount, `source_package`, and zero manual typing. |
| US-003 | As an Android user, I want a 1-tap confirmation card whenever a bank notification format is unfamiliar, so that promo messages or broken regex rules do not ruin my daily balance. | FR-005 | Unmatched bank alerts create a pending card with snippet preview; tapping Confirm deducts quota; tapping Ignore discards it (with 5-second Undo). | High accuracy even when banks change notification wording. |
| US-004 | As a budget-conscious user, I want to decide whether unused daily allowance goes into Safe Savings or carries over to tomorrow, so that the app matches my saving habit. | FR-002 | Midnight reset respects `save`, `accumulate`, or non-blocking `ask` preference without duplicating amounts. | Unused quota transitions cleanly at 00:00. |
| US-005 | As a Web/PWA user or cash buyer, I want to add a manual transaction in seconds, so that cash warung purchases still count against my daily quota. | FR-003 | Manual entry takes 3 steps or fewer (<8 seconds) and updates the bar offline. | Cash expenses immediately reduce remaining daily quota. |
| US-006 | As an impulsive spender, I want to see a chart of my highest spending days and hours, so that I recognize my danger periods and adjust my habits. | FR-007 | Insights tab highlights peak day and peak hour and shows matching transactions on tap. | Clear view of overspending windows. |
| US-007 | As a privacy-focused user, I want to back up my encrypted data to my own Google Drive or local file, so that I never lose history when switching phones and never expose plaintext data to developers. | FR-008 | Backup file is encrypted with user passphrase before upload; restore reproduces all records. | Zero developer server dependency with portable user backups. |
| US-008 | As a user who appreciates the free app, I want easy links to donate or report broken bank formats, so that I can support development and help improve parser coverage. | FR-009 | Settings screen exposes Saweria/Ko-fi and GitHub Issues links clearly. | Direct community feedback and donation path. |

### Main user journey and automatic capture flow

```mermaid
flowchart TD
    A[User pays via QRIS / Transfer / E-Wallet] --> B[Bank App posts Android Notification]
    B --> C[Native Kotlin NotificationListenerService captures EXTRA_BIG_TEXT]
    C --> C2{Ongoing / Group Summary / Muted / SMS / 60s Dup?}
    C2 -->|Yes| K[Discard notification]
    C2 -->|No| D{Matches active parser_rules debit regex?}
    D -->|Yes, high confidence| D2{auto_log_high_confidence = true?}
    D2 -->|Yes, user opted in| E[Insert SQLite WAL tx confirmed=1]
    D2 -->|No, v1 default false| L[Insert SQLite WAL pending tx confirmed=0]
    E --> F[Compute live SUM spend and Usage %]
    F --> G{Crossed <=20% or <=0% threshold?}
    G -->|Yes| H[Fire local quota alert]
    G -->|No| I[Reconcile UI on foreground]
    D -->|No| J{Matches generic Rp/IDR + debit keywords and excludes saldo/credit?}
    J -->|No, likely promo or credit| K
    J -->|Yes, uncertain| L
    L --> M[Show 1-Tap Confirmation Card / Actionable Notification]
    M -->|Confirm via UI or Kotlin BroadcastReceiver| E
    M -->|Ignore via UI or Kotlin BroadcastReceiver| N[Set confirmed=-1 and offer 5s Undo]
```

### Midnight rollover decision flow

```mermaid
flowchart TD
    A[LocalDate changes past 00:00 local time] --> B[Compute leftover = max 0, prev_base + prev_carryover - computed_spent]
    B --> C{leftover > 0?}
    C -->|No| D[Upsert today row: base_allocation, carryover_amount=0]
    C -->|Yes| E{Check user rollover_mode}
    E -->|save| F[Insert savings_ledger entry_type=rollover via unique index]
    F --> D
    E -->|accumulate| G[Upsert today row: base_allocation, carryover_amount=leftover]
    E -->|ask| H[Show non-blocking Home banner: Save or Carry Over?]
    H -->|User selects Save| F
    H -->|User selects Carry Over| G
```

## 8. UI/UX requirements

### Design principles

1. Speed first: primary screen communicates remaining daily quota in under 2 seconds.
2. Low cognitive load: avoid multi-level accounting menus, double-entry jargon, or dense financial tables on the Home screen.
3. Honest states: clearly distinguish confirmed spending, pending 1-tap confirmations, and Safe Savings.
4. Accessible without bloat: one clean modern interface with scalable typography and compact spacing toggles rather than two competing design systems in v1.

### Visual direction

A full brand identity (custom hex palette, typography pairing, illustrations) has not been finalized in prior discussions and remains open for design. Confirmed direction: modern, clean, interactive UI tailored for young Indonesian users, featuring a prominent usage progress bar inspired by AI quota meters (color/state transitions as quota depletes). Avoid heavy visual clutter so the accessibility font-scale mode stays legible.

### Layout structure and navigation system

Bottom tab bar on mobile (responsive side navigation rail on desktop Web) with three primary destinations plus one primary floating or centered action button for quick manual entry:

1. Home (Daily Token Bar, pending 1-tap cards, today's transaction feed).
2. Insights (Spending peak bar charts by day and hour, Safe Savings total).
3. Settings (Daily quota config, rollover mode, Android notification listener status, accessibility toggles, encrypted backup/Google Drive sync, donation and feedback links).

### Page and screen inventory

| Screen ID | Screen name | Platform | Primary elements |
| --- | --- | --- | --- |
| SCR-01 | Onboarding / Quick Setup | Android, Web | Single-screen daily quota input with preset chips (`Rp50rb`, `Rp100rb`, `Rp150rb`) + optional `Monthly ÷ 30` helper; defaults rollover to `save` (Android permission + Restricted Settings wizard deferred to Home setup card) |
| SCR-02 | Home Dashboard | Android, Web | AI Usage Token progress bar (100% to 0% with `base + carryover` / overspend badge), non-blocking `ask` rollover banner, Android 13+ setup/health banner, pending 1-tap confirmation stack (capped at 2 visible + `+N pending` expander), today's transaction list, quick "+" button |
| SCR-03 | Quick Add / Edit Modal | Android, Web | Numeric keypad, preset chips (`+5rb`, `+10rb`, `+15rb`, `+25rb`, `+50rb`), Expense/Income switch, quick category chips (`jajan`, `makan`, `transport`, `tagihan`, `lainnya` - provisional), optional short note |
| SCR-04 | Insights & Spending Peaks | Android, Web | 7-day / 30-day bar chart with highlighted peak day, `local_hour` hourly spending peak chart, Safe Savings summary card with "Adjust / Withdraw" action, drill-down transaction modal |
| SCR-05 | Settings & Profile | Android, Web | Base quota editor, rollover mode selector, `Auto-deduct verified bank alerts` toggle (default OFF), font size and compact toggles, Android listener live connection health (`onListenerConnected` + battery check) and `muted_packages` list, local/Google Drive E2EE backup, Saweria/Ko-fi and GitHub Issues links |

### Reusable UI components

1. `TokenProgressBar`: animated horizontal or segmented meter showing percentage remaining (`tabular-nums`), `id-ID` IDR balance, `base + carryover` breakdown when accumulated, overspend percentage bar when depleted, and WCAG AA (>=4.5:1) threshold status badge.
2. `ConfirmationCard`: compact dismissible card displaying detected app name, `id-ID` formatted IDR amount, truncated 1-line merchant/text snippet, cross-day date badge, inline edit + `Income` toggle, Confirm/Ignore buttons (stacked vertically below 380 dp at `1.35x` scale), and 5-second Undo snackbar.
3. `TransactionRow`: compact list item showing category icon/label, source badge (`BCA`, `GoPay`, `MANUAL`), timestamp, and `tabular-nums` `id-ID` IDR amount; wraps cleanly to 2 lines when effective font scale is `>= 1.2x`.
4. `SpendingPeakChart`: interactive bar chart supporting `budget_date` and `local_hour` aggregation and tap-to-inspect highlight.
5. `QuickAmountInput`: `id-ID` IDR-formatted numeric input with shortcut chips (`+5rb`, `+10rb`, `+15rb`, `+25rb`, `+50rb`).

### Responsive behavior

1. Mobile Android (360 dp to 430 dp width): single-column vertical layout with thumb-reachable bottom navigation and bottom-sheet quick-add modal.
2. Web/PWA desktop (768 px and wider): centered max-width content column (e.g., 720 px to 960 px) or two-column dashboard pairing the Token Bar with today's transaction feed and Insights chart.

### Interface states

| State | Expected UI behavior |
| --- | --- |
| Loading | Lightweight skeleton placeholders for SQLite reads (typically under 100 ms); spinner with progress indicator only during backup encryption/decryption or Google Drive sync. |
| Empty | Home (no expenses today): "100% quota available. Spending will appear here automatically or when logged." Insights (no history): explain that peak charts appear after the first confirmed expense. |
| Error | Non-blocking inline messages for validation errors; persistent warning banner on Home if Android Notification Access is revoked or OEM disconnects the listener (`onListenerDisconnected`); toast notification with Retry for backup/sync failures. |
| Success | Instant progress bar animation and subtle haptic feedback on Android when a transaction confirms; confirmation toast on backup export or rule sync. |

### Accessibility considerations

1. Built-in font scale toggle (Normal `1.0x`, Large `1.2x`, Extra Large `1.35x`) capped against OS font scaling at `min(osScale * appScale, 1.5)` (or explicit app-scale override) so stacked scaling never clips 360 dp layouts.
2. Compact Mode toggle reducing decorative spacing while explicitly exempting interactive `minHeight: 44` / `44x44 dp` touch targets.
3. Threshold states must combine WCAG AA (`>= 4.5:1`) contrast color changes with text labels or icons (e.g., "Low quota", "Over budget") and `tabular-nums` alignment on all IDR and percentage counters.
4. Minimum interactive touch target of 44x44 dp on mobile for Confirm/Ignore buttons and numeric keypad keys; `TransactionRow` wraps to 2 lines at `>= 1.2x` and `ConfirmationCard` buttons stack vertically below 380 dp at `1.35x`.

## 9. Technical requirements

### Confirmed technologies vs recommendations

| Layer | Technology | Status | Notes |
| --- | --- | --- | --- |
| Mobile & Web Framework | React Native / Expo (TypeScript) | Confirmed (DEC-02) | Single codebase targeting Android and Web/PWA |
| JavaScript Engine | Hermes | Confirmed (DEC-02) | Bytecode-compiled mobile JS engine aligning with fast runtime preference |
| Local Database | `expo-sqlite` (SQLite) | Confirmed (DEC-04) | Local-first primary persistence on Android |
| Android Notification Capture | Native Kotlin `NotificationListenerService`, parser, SQLite WAL writer, and shade `BroadcastReceiver` via Expo Config Plugin | Locked (DEC-01, DEC-07) | Runs fully in native Kotlin without HeadlessJS; requires Expo Development Build (`expo prebuild`/Gradle), cannot run in Expo Go |
| Web Storage Adapter | `expo-sqlite` Web WASM (OPFS) — **Option A Locked** | Locked (v1.1) | Single SQLite codebase across Android and Web; requires `COOP: same-origin` + `COEP: require-corp` response headers (Cloudflare Pages / Vercel only; GitHub Pages dropped) |
| Schema & Runtime Validation | Zod (or Valibot) + TS discriminated unions & branded `LocalDate`/`IdrAmount` | Locked (v1.1) | Validates `app_settings`, `API-001` JSON rules, and `FR-008` restore payloads at runtime boundaries |
| State Management | Zustand or React Context + deep `BudgetRepository` reactive hooks | Recommendation | UI reads/writes solely through one ledger seam (no direct SQLite calls in UI components) |
| Charting Library | `react-native-gifted-charts` or `victory-native` (Skia/SVG) | Recommendation | Must verify clean Web + Android compatibility before Sprint 3 |
| Local Encryption | `react-native-quick-crypto` (Android) + Web Crypto API (Web) | Locked (v1.1) | One cross-platform binary envelope: canonical JSON v1 + PBKDF2-HMAC-SHA256 (`>=210,000` iter, 16B salt) + AES-256-GCM (12B IV) |
| Cloud Sync Storage | Google Drive REST API (`appDataFolder`, client-side OAuth redirect flow) | Locked option (DEC-04) | No developer backend; Web uses redirect OAuth (compatible with `COOP: same-origin`) and manual on-demand sync |
| Parser Rule Distribution | Versioned JSON manifest hosted in public GitHub repository | Confirmed direction (DEC-07) | Validated with Zod + static ReDoS check before upserting `parser_rules` |
| Styling | NativeWind (Tailwind) or React Native `StyleSheet` with theme tokens | Recommendation | StyleSheet or NativeWind v4 supports responsive Web + Android cleanly |

### Platform and environment requirements

1. Frontend: React Native (Expo SDK latest stable), TypeScript strict mode, Expo Router for unified mobile/web navigation (recommended). Explicitly disable `expo-updates` remote checks in `app.json` and strip `AD_ID` permission via config plugin to pass `NFR-005`/`QA-07`.
2. Backend: None for v1. Zero developer-hosted servers, databases, or APIs.
3. Authentication and authorization: No Frugalcial user accounts. Optional Google Sign-In OAuth occurs strictly client-side to authorize access solely to `drive.appdata`. Web uses full-page OAuth redirect flow (not popups, because `COOP: same-origin` severs `window.opener`) with manual on-demand sync (SPA access tokens expire in ~1 hour with no refresh token). Production launch requires Google OAuth brand verification to lift the 100-user / 7-day Testing cap; forks/F-Droid builds document supplying a custom OAuth Client ID (Android SHA-1 binding).
4. File storage: Local device app sandbox for SQLite DB (Android connections open with `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;`); user-selected directory via Android Storage Access Framework / Web File API for manual `.frugalcial` encrypted exports.
5. Deployment environment: Android signed APK distribution via GitHub Releases (immediate, Rp0, with Android 13+ Restricted Settings unlock guide) and optionally Google Play Store; Web/PWA hosted statically on **Cloudflare Pages or Vercel free tier (Rp0)** configured with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` (**GitHub Pages is unsupported** due to lack of custom response headers).
6. Development environment: Node.js LTS, Expo CLI, Android SDK / JDK / Kotlin toolchain (for local native builds and physical hardware testing of `NotificationListenerService` + `BroadcastReceiver`), Git/GitHub.

## 10. System architecture

### High-level architecture

Frugalcial uses a pure client-side, local-first architecture. All transaction capture, parsing, budget calculations, and chart aggregations execute on the user's device. External network calls happen only when the user explicitly initiates one of three actions: fetching updated open-source regex rules from GitHub, syncing encrypted backups to their personal Google Drive, or opening donation/feedback links in the browser.

### Main system components and responsibilities

| Component | Platform | Responsibility |
| --- | --- | --- |
| UI Layer (Expo / React Native) | Android, Web | Renders Token Bar, quick manual input, confirmation cards, peak charts, and settings; calls only the deep `BudgetLedger` seam (zero direct SQLite access) |
| Deep Budget & Ledger Module (`budgetLedger`) | Shared (TS) | Single deep seam encapsulating quota math, lazy `daily_budgets` creation, idempotent midnight rollover (`RolloverResult` union), Safe Savings ledger, Zod-validated `app_settings`, and branded `LocalDate`/`IdrAmount` |
| Local SQLite Driver (`database`) | Shared (`expo-sqlite` native + Web WASM) | Opens DB with WAL/FK/timeout pragmas on Android and OPFS WASM on Web; runs schema v1.1 migrations, indexed reads, and atomic writes |
| Native Android Capture & Shade Module (Kotlin) | Android native | Runs `NotificationListenerService`, extracts `EXTRA_BIG_TEXT`, filters `FLAG_GROUP_SUMMARY`/`FLAG_ONGOING_EVENT`/`muted_packages`/SMS, runs ReDoS-safe regex/heuristic + IDR normalizer, writes directly to SQLite WAL, posts local threshold alerts, and handles shade Confirm/Ignore `BroadcastReceiver` (no HeadlessJS) |
| Shared Parser & Rule Validator (`notificationParser`) | Shared (TS / Node tests) | Validates GitHub JSON rules with Zod + static ReDoS AST check and mirrors Kotlin parser rules for fast Jest corpus testing |
| Crypto & Backup Service (`backupService`) | Shared | Serializes canonical JSON v1 snapshot, encrypts/decrypts via PBKDF2-HMAC-SHA256 (`>=210k`) + AES-256-GCM, handles local `.frugalcial` export/replace and Google Drive redirect OAuth upload/download |
| Rule Sync Client | Shared | Downloads, checks manifest integrity/ReDoS safety, and upserts `parser_rules` without mutating `muted_packages` |

### Architecture diagram

```mermaid
flowchart TB
    subgraph Device["User Device (Android Primary / Web Secondary)"]
        UI["React Native / Expo UI<br/>(Home, Insights, Settings)"]
        Budget["Deep Budget & Ledger Seam<br/>(Quota %, Rollover, Zod Settings, Alerts)"]
        Repo["Local SQLite Layer<br/>(Android WAL / expo-sqlite Web WASM)"]
        Kotlin["Android Native Kotlin Module<br/>(NotificationListenerService + Parser +<br/>Shade BroadcastReceiver)"]
        Crypto["Backup & Crypto Service<br/>(JSON v1 + PBKDF2-SHA256 + AES-256-GCM)"]

        UI --> Budget
        Budget --> Repo
        Kotlin <-->|Direct SQLite WAL + 5s busy_timeout| Repo
        UI --> Crypto
        Crypto <--> Repo
    end

    subgraph External["Optional Zero-Cost External Endpoints (User-Initiated)"]
        GH["GitHub Versioned JSON<br/>(Public Parser Rules + ReDoS Check)"]
        GDrive["User Google Drive<br/>(appDataFolder Redirect OAuth Ciphertext)"]
        Links["Browser Links<br/>(Saweria / Ko-fi / GitHub Issues)"]
    end

    Budget -.->|Manual rule refresh| GH
    Crypto -.->|Optional E2EE sync| GDrive
    UI -.->|External browser| Links
```

## 11. Data requirements

### Locked SQLite v1.1 DDL (single source of truth)

All 7 tables and 5 indexes below apply identically across Android native SQLite and Web `expo-sqlite` WASM (Option A). Android connections (both Kotlin `NotificationListenerService`/`BroadcastReceiver` and Expo JS) MUST execute the three connection pragmas on every open.

```sql
-- Android: run on EVERY connection open (Kotlin + Expo JS)
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE daily_budgets (
  date TEXT PRIMARY KEY,
  base_allocation INTEGER NOT NULL CHECK(base_allocation > 0),
  carryover_amount INTEGER NOT NULL DEFAULT 0 CHECK(carryover_amount >= 0),
  rollover_mode TEXT NOT NULL DEFAULT 'save' CHECK(rollover_mode IN ('save', 'accumulate', 'ask')),
  rollover_resolved INTEGER NOT NULL DEFAULT 0 CHECK(rollover_resolved IN (0, 1))
);

CREATE TABLE transactions (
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

CREATE TABLE parser_rules (
  rule_id TEXT PRIMARY KEY,
  package_name TEXT NOT NULL,
  display_name TEXT NOT NULL,
  tx_type TEXT NOT NULL CHECK(tx_type IN ('expense', 'income')),
  regex_pattern TEXT NOT NULL,
  ignore_pattern TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0, 1)),
  rule_version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE muted_packages (
  package_name TEXT PRIMARY KEY,
  muted_at TEXT NOT NULL
);

CREATE TABLE savings_ledger (
  id TEXT PRIMARY KEY,
  source_date TEXT NOT NULL,
  entry_type TEXT NOT NULL CHECK(entry_type IN ('rollover', 'adjustment', 'withdrawal')),
  amount INTEGER NOT NULL,
  created_at_ms INTEGER NOT NULL
);

CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE sync_metadata (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  provider TEXT CHECK(provider IN ('google_drive', 'local_only')),
  last_synced_at TEXT,
  remote_file_id TEXT,
  schema_version INTEGER NOT NULL
);

CREATE INDEX idx_tx_budget_filter ON transactions(budget_date, confirmed, type);
CREATE INDEX idx_tx_hour ON transactions(confirmed, type, local_hour);
CREATE INDEX idx_tx_dedup ON transactions(source_package, amount, created_at_ms);
CREATE INDEX idx_rules_pkg ON parser_rules(package_name);
CREATE UNIQUE INDEX idx_savings_rollover_once ON savings_ledger(source_date) WHERE entry_type = 'rollover';
```

### Main entities and schema notes

1. **`daily_budgets`:** Stores `base_allocation` and `carryover_amount` separately so mid-day quota edits never erase accumulated leftovers. Deliberately omits denormalized `spent`; live daily spend is computed via `COALESCE(SUM(amount), 0)` over `idx_tx_budget_filter`.
2. **`transactions`:** Deliberately omits `FOREIGN KEY -> daily_budgets(date)` so post-midnight native Kotlin inserts never fail before app open (writers still lazily upsert today's `daily_budgets` row). Adds `source_package` (enabling `FR-005` mute-from-card), `local_hour` (`0–23`, preventing SQLite `strftime('%H')` UTC shift on WIB/WITA/WIT timestamps), and `created_at_ms` (enabling sliding 60-second dedup via `idx_tx_dedup`). TS domain layer maps rows into discriminated unions (`ManualTransaction | NotificationTransaction`, `status: 'confirmed' | 'pending' | 'ignored'`).
3. **`parser_rules`:** Keyed by `rule_id` with non-unique indexed `package_name` (`idx_rules_pkg`) so one banking app supports multiple templates (QRIS, transfer, VA, debit) and explicit `tx_type` (`'expense' | 'income'`).
4. **`muted_packages`:** Separates user-muted `package_name`s from `parser_rules` so remote rule updates (`API-001`) never overwrite user mutes.
5. **`savings_ledger`:** Supports signed `amount` for `adjustment` and `withdrawal` while enforcing rollover idempotency via partial unique index `idx_savings_rollover_once` on `(source_date) WHERE entry_type = 'rollover'`.
6. **`app_settings`:** Validated and deserialized exclusively through a typed Zod/Valibot settings adapter covering `base_daily_allocation`, `rollover_mode`, `auto_log_high_confidence` (default `false`), `font_scale`, `compact_mode`, `alerts_enabled`, `store_raw_payload`, `last_alert_date_20`, and `last_alert_date_0`.
7. **`sync_metadata`:** Singleton row (`id = 1`) tracking `'google_drive' | 'local_only'`, `last_synced_at`, `remote_file_id`, and `schema_version`.

### Entity relationship diagram

```mermaid
erDiagram
    daily_budgets ||..o{ transactions : "logical budget_date (lazy upsert)"
    daily_budgets ||..o{ savings_ledger : "source_date (unique rollover)"
    parser_rules ||..o{ transactions : "logical source_package"

    daily_budgets {
        TEXT date PK
        INTEGER base_allocation
        INTEGER carryover_amount
        TEXT rollover_mode
        INTEGER rollover_resolved
    }

    transactions {
        TEXT id PK
        INTEGER amount
        TEXT type
        TEXT source_app
        TEXT source_package
        TEXT raw_payload
        TEXT category
        TEXT note
        INTEGER confirmed
        TEXT budget_date
        INTEGER local_hour
        INTEGER created_at_ms
    }

    parser_rules {
        TEXT rule_id PK
        TEXT package_name
        TEXT display_name
        TEXT tx_type
        TEXT regex_pattern
        TEXT ignore_pattern
        INTEGER is_active
        INTEGER rule_version
    }

    muted_packages {
        TEXT package_name PK
        TEXT muted_at
    }

    savings_ledger {
        TEXT id PK
        TEXT source_date
        TEXT entry_type
        INTEGER amount
        INTEGER created_at_ms
    }

    app_settings {
        TEXT key PK
        TEXT value
    }

    sync_metadata {
        INTEGER id PK
        TEXT provider
        TEXT last_synced_at
        TEXT remote_file_id
        INTEGER schema_version
    }
```

### Data validation, lifecycle, and access permissions

1. Currency values are stored as 64-bit integers representing whole Indonesian Rupiah (`IdrAmount` branded type; zero floating-point drift). Local calendar dates use a branded `LocalDate` (`YYYY-MM-DD`) formatter built from local year/month/day components (never `toISOString().slice(0, 10)`).
2. `transactions` with `confirmed = -1` (ignored notifications) can be purged automatically after 7 days (provisional); 60-second duplicate suppression queries `idx_tx_dedup` over `created_at_ms`.
3. Optional user toggle clears `raw_payload` immediately after parsing if the user does not want raw banking notification text kept on disk.
4. All database files live inside the OS private application sandbox with no world-readable permissions; encrypted `.frugalcial` exports require an explicit user passphrase before leaving the sandbox.

## 12. API requirements

Frugalcial has **no developer-operated backend API** in v1 (DEC-04). All core operations run through local TypeScript service modules against SQLite. The interfaces below are **Recommendations** for the two optional external read/sync endpoints used directly by the client application.

### API-001: Public parser rules fetch (Recommended)

| Field | Specification |
| --- | --- |
| Endpoint | `GET [https://raw.githubusercontent.com/](https://raw.githubusercontent.com/){org}/frugalcial-rules/main/rules.v1.json` |
| Authentication | None (public read-only open-source file) |
| Request parameters | Optional `If-None-Match` ETag header to skip unchanged downloads |
| Response structure (200 OK) | Versioned JSON manifest containing `schema_version`, `updated_at`, optional `sha256`/signature metadata, and `rules` array (`rule_id`, `package_name`, `display_name`, `tx_type`, `regex_pattern`, `ignore_pattern`, `rule_version`) validated via Zod + static ReDoS check before upserting `parser_rules` (preserving `muted_packages`) |
| Error responses | `304 Not Modified` (keep local rules); `404` / `5xx` / timeout / Zod or ReDoS rejection (show non-blocking toast, retain existing local rules) |

### API-002: User Google Drive E2EE backup upload (Recommended)

| Field | Specification |
| --- | --- |
| Endpoint | `POST [https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart](https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart)` (create) or `PATCH [https://www.googleapis.com/upload/drive/v3/files/](https://www.googleapis.com/upload/drive/v3/files/){fileId}?uploadType=media` (update) |
| Authentication | Client-side OAuth 2.0 Bearer token restricted strictly to `[https://www.googleapis.com/auth/drive.appdata](https://www.googleapis.com/auth/drive.appdata)` (full-page OAuth redirect flow on Web to stay compatible with `COOP: same-origin`; manual on-demand sync on Web due to 1-hour SPA token lifetime) |
| Request body | Binary ciphertext envelope: fixed version header + PBKDF2-HMAC-SHA256 (`>=210,000` iter) + 16B random salt + 12B random IV + AES-256-GCM ciphertext of canonical versioned JSON v1 snapshot (zero plaintext fields) |
| Response structure (200 OK) | Google Drive file resource returning `id` and `modifiedTime` |
| Error responses | `401 Unauthorized` (prompt user to re-authenticate Google session); `403 Quota Exceeded` (notify user Google Drive is full); network failure (keep local data untouched and flag sync pending) |

### API-003: User Google Drive E2EE backup download (Recommended)

| Field | Specification |
| --- | --- |
| Endpoint | `GET [https://www.googleapis.com/drive/v3/files/](https://www.googleapis.com/drive/v3/files/){fileId}?alt=media` |
| Authentication | Client-side OAuth 2.0 Bearer token (`drive.appdata` scope) |
| Response structure (200 OK) | Encrypted binary snapshot decrypted strictly in device memory, Zod-validated against `schema_version`, and applied as an atomic snapshot replace (after saving a local pre-restore fallback; no v1 merge-by-ID) |
| Error responses | `404 Not Found` (notify user no cloud backup exists yet); decryption auth-tag mismatch or schema validation error (display "Incorrect passphrase" / "Incompatible backup" and abort restore without modifying local DB) |

## 13. Non-functional requirements

All numeric benchmarks below are **Provisional** targets to be validated on mid-range Android hardware during Phase 4.

| ID | Category | Requirement | Status |
| --- | --- | --- | --- |
| NFR-001 | Performance | Cold start to interactive Home screen and rendered Token Bar in under 1.5 seconds on a mid-range Android device (4 GB RAM) | Provisional |
| NFR-002 | Performance | Local transaction insert and Token Bar recalculation complete in under 100 ms | Provisional |
| NFR-003 | Performance | Background notification regex evaluation completes in under 50 ms per notification without draining battery noticeably | Provisional |
| NFR-004 | Security | Backup encryption uses one locked cross-platform envelope: canonical JSON v1 + PBKDF2-HMAC-SHA256 (`>= 210,000` iterations, 16-byte random salt) + AES-256-GCM (12-byte unique random IV per export) | Locked (v1.1) |
| NFR-005 | Privacy | Zero third-party analytics, crash-reporting trackers, or ad SDKs bundled; `expo-updates` remote checks disabled and `AD_ID` permission stripped; zero outbound plaintext transactions | Confirmed |
| NFR-006 | Reliability | Midnight rollover (`idx_savings_rollover_once`) and 60-second `created_at_ms` dedup are idempotent; Android SQLite WAL + `busy_timeout = 5000` prevents concurrent Kotlin/JS write lock failures | Locked (v1.1) |
| NFR-007 | Availability | 100% of core v1 features (quota bar, manual logging, Android auto-capture, charts) operate fully offline | Confirmed |
| NFR-008 | Maintainability | Parser regex rules live in `parser_rules`/JSON outside compiled native code so bank text changes do not require rebuilding binaries | Confirmed |
| NFR-009 | Usability | Manual expense entry completes in 3 steps or fewer (<8 seconds from Home); 1-tap confirmation cards require a single tap with 5-second Undo | Provisional |
| NFR-010 | Accessibility | Capped effective font scaling (`<= 1.5x`) stays unclipped on 360 dp screens; `tabular-nums`, WCAG AA >=4.5:1 status contrast, and 44x44 dp touch targets immune to Compact Mode | Locked (v1.1) |
| NFR-011 | Compatibility | Android 10 (API 29) and newer for native builds; modern Chromium/Firefox/Safari browsers for Web/PWA | Provisional |
| NFR-012 | Scalability | Local SQLite handles at least 50,000 transaction rows (over 10 years of heavy daily use) with indexed Insights queries returning in under 300 ms | Provisional |

## 14. Business logic and constraints

### Core business rules

1. Effective quota & percentage formula: `effective_allocation = base_allocation + carryover_amount`, `spent = COALESCE(SUM(amount), 0)` for `type = 'expense' AND confirmed = 1`, `remaining_percent = max(0, ((effective_allocation - spent) / effective_allocation) * 100)`. Visual bands are contiguous: normal `>50%`, caution `>20%..<=50%`, critical `>0%..<=20%` (display `1%` floor while `remaining > 0`), depleted `<=0%`.
2. Only rows in `transactions` with `type = 'expense'` and `confirmed = 1` count toward live computed daily spend.
3. Income records (`type = 'income'`) do not increase `base_allocation` automatically unless the user manually changes their daily quota; they are tracked for cashflow context.
4. Rollover applies only to positive unused balances (`effective_allocation - spent > 0`). Overspending (`spent > effective_allocation`) resets cleanly to `carryover_amount = 0` at midnight without negative debt penalty tomorrow; users may manually add `adjustment`/`withdrawal` entries to `savings_ledger` on `SCR-04`.
5. Default capture mode (`auto_log_high_confidence = false`, resolving `OQ-02`) queues ALL detected notifications as `confirmed = 0` for 1-tap confirmation; users may opt in to auto-deduct high-confidence `parser_rules` matches in Settings. Generic heuristic matches never auto-deduct (`confirmed = 0`).

### Validation rules

1. All IDR amounts must be whole integers strictly greater than 0 and capped at `Rp999.999.999.999`. The shared IDR parser strips trailing `[.,]\d{2}` decimal cents before stripping thousand separators, and extracts named `(?<amount>...)` groups while excluding `saldo`/`sisa`/`limit` values.
2. Remote parser JSON rules (`API-001`), `app_settings`, and backup restores (`FR-008`) must pass strict Zod/Valibot runtime validation. Because JS `RegExp` and JVM `Pattern` lack native execution timeouts, ReDoS protection uses a static AST/syntax validator banning nested quantifiers, backreferences, and lookarounds plus a 512-character notification text cap before matching.
3. Backup restore verifies `schema_version` compatibility, validates JSON payload structure, and writes a pre-restore local snapshot before replacing active SQLite tables.

### Dependencies and technical constraints

1. Expo Managed Workflow (`Expo Go`) cannot execute custom Kotlin `NotificationListenerService`, `BroadcastReceiver`, or `react-native-quick-crypto`. The team must use Expo Development Builds (`expo prebuild` / local Gradle build or EAS free tier).
2. Android 13+ blocks sideloaded GitHub Releases APKs from toggling `NotificationListenerService` with a "Restricted setting" lock; onboarding/Home must walk users through `App Info -> ⋮ -> Allow restricted settings` before opening Notification Access.
3. Android OEMs (Xiaomi MIUI/HyperOS, Oppo ColorOS, Vivo Funtouch, Samsung OneUI) aggressively kill background services while leaving OS permission flags `true`. The app tracks `onListenerConnected`/`onListenerDisconnected`, calls `requestRebind()` on foreground, checks `isIgnoringBatteryOptimizations()`, and guides users to disable battery optimization.
4. Option A Web storage (`expo-sqlite` Web WASM / OPFS) requires HTTP headers `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`, mandating **Cloudflare Pages or Vercel** (GitHub Pages is unsupported) and full-page OAuth redirect flow instead of popups.
5. iOS and Web browsers do not permit third-party apps to read notifications from other apps. Auto-capture is strictly an Android capability.
6. Google Play Store reviews `BIND_NOTIFICATION_LISTENER_SERVICE` strictly; GitHub Releases signed APKs provide an immediate launch path. Google Cloud OAuth Testing mode caps at 100 users / 7-day token expiry (requiring Google OAuth brand verification for production), and F-Droid/fork APKs require a user-supplied OAuth Client ID due to Android SHA-1 binding.

### Operational constraints

1. Two-person engineering team (Daffa and Azzizah) working without external funding.
2. Target Rp0 monthly infrastructure cost.

### Known limitations and edge cases

| Edge case | System behavior |
| --- | --- |
| User pays in cash at a street stall (angkringan/warung) | No bank notification exists; user logs quickly via FR-003 manual entry |
| Bank app emits duplicate or retried push alerts within seconds (including across minute boundaries) | Sliding 60-second query on `idx_tx_dedup (source_package, amount, created_at_ms)` suppresses duplicates; SMS packages are excluded from v1 capture |
| Bank notification includes both transaction amount and account balance (`Transaksi Rp25.000. Saldo Rp1.250.000`) | Named `(?<amount>...)` rules and generic negative-context filtering (`saldo`, `sisa`, `limit`) prevent capturing account balance as spend |
| Bank sends a promo or incoming credit alert (`Diskon Rp50.000`, `Transfer masuk Rp500.000`) | `ignore_pattern` and generic credit-keyword filter (`masuk`, `diterima`, `top up berhasil`, `refund`, `cashback`, `diskon`, `promo`, `voucher`) suppress false expenses; default `auto_log_high_confidence = false` prevents silent auto-deduction |
| User confirms a yesterday-dated pending card after midnight | Cross-day card shows date badge and asks whether to apply to today's quota or log to its original date without silently mutating settled `savings_ledger` |
| User edits or deletes a past-day transaction from Insights | Updates historical charts/records only and notifies user that settled Safe Savings/rollover is not retroactively rewritten (manually adjustable on `SCR-04`) |
| User transfers money between two of their own accounts (e.g., BCA to GoPay top-up) | Queues for 1-tap review (`auto_log_high_confidence = false`), allowing instant Ignore, "Mark as Income", or `muted_packages` mute |
| User changes device timezone while traveling | Daily boundaries follow current local `LocalDate` and `local_hour`; backward date shifts skip rollover to avoid corruption |
| User forgets backup encryption passphrase | Zero-knowledge E2EE means developers cannot recover the passphrase; UI warns users clearly during backup setup |

## 15. Testing and quality assurance

### Testing strategy

1. Unit testing (Jest): budget percentage math (contiguous intervals + `1%` critical floor), midnight rollover (`save`, `accumulate`, non-blocking `ask`, multi-day gaps), IDR decimal/thousand normalizer, static ReDoS validator, Zod boundary schemas, regex parser corpus against real anonymized Indonesian payloads, and JSON v1 PBKDF2/AES-256-GCM encryption round-trips.
2. Integration testing: SQLite v1.1 migration execution (7 tables + 5 indexes + Android WAL/FK/timeout pragmas), computed `SUM(amount)` consistency, 60-second `created_at_ms` dedup across minute boundaries, partial unique rollover index (`idx_savings_rollover_once`), and remote JSON rule upsert preserving `muted_packages`.
3. End-to-end and UI testing: manual transaction entry flow on Android and Web (`expo-sqlite` WASM with COOP/COEP headers), 1-tap confirmation + 5-second Undo reconciliation, `local_hour` hourly chart accuracy in WIB/WITA/WIT, capped `1.5x` font-scale layout checks on 360 dp viewports, and empty/error states.
4. Device/hardware testing (Android): physical Android 13+ sideloaded APK test across at least two OEM skins verifying Restricted Settings 2-step unlock, native Kotlin `NotificationListenerService` + shade `BroadcastReceiver` when app is swiped away, and `onListenerConnected`/`requestRebind` recovery.
5. Security and privacy testing: static dependency & manifest audit verifying zero telemetry SDKs, `expo-updates` disabled, and `AD_ID` permission stripped; proxy/packet capture (mitmproxy) confirming zero background network calls; binary inspection of exported `.frugalcial` files confirming zero readable plaintext and cross-platform Android <-> Web decryption parity.
6. Performance testing: seed SQLite with 10,000+ mock transactions and benchmark indexed Insights queries (`idx_tx_budget_filter`, `idx_tx_hour`) and Home startup time.

### Critical test scenarios

| Test ID | Feature | Scenario | Expected outcome |
| --- | --- | --- | --- |
| QA-01 | FR-001 | Set quota Rp100.000, log Rp25.000, then Rp74.600, then Rp15.400 | Bar moves 100% -> 75% -> 1% critical (Rp400 left) -> 0% with "115% terpakai — Over by Rp15.000" badge |
| QA-02 | FR-002 | End day with Rp30.000 left; simulate midnight in `save` mode, then restart app twice | Safe Savings increases by Rp30.000 (`entry_type='rollover'`) exactly once (`idx_savings_rollover_once`); today starts at base quota |
| QA-03 | FR-004 | Feed 25 sample notifications (BCA, Mandiri, BRI, GoPay, DANA incl. `Rp35.000,00`, `IDR 35,000.00`, `Saldo Rp1.250.000`, 5 promos, 5 incoming credits) | All valid debit alerts parse exact IDR integer (100% corpus accuracy) and queue `confirmed=0` by default; zero promos or incoming credits auto-deduct |
| QA-04 | FR-004/005 | Deliver duplicate GoPay notification 5 seconds apart crossing a minute boundary (`12:05:58` and `12:06:03`) while app is swiped away | Native Kotlin listener creates exactly one pending transaction (`idx_tx_dedup`) with no FK crash |
| QA-05 | FR-005 | Tap "Ignore" on a Rp50.000 pending card, test 5s Undo, then mute `source_package` | Undo restores card cleanly; Ignore sets `confirmed=-1` with spend unchanged; mute inserts `source_package` into `muted_packages` |
| QA-06 | FR-008 | Export encrypted `.frugalcial` JSON v1 backup on Android, attempt Web restore with wrong passphrase, then right passphrase | Wrong passphrase aborts cleanly without touching local DB; right passphrase atomically restores exact budgets, transactions, `muted_packages`, and Safe Savings |
| QA-07 | NFR-005 | Run app offline and online for 10 minutes with network proxy active | Zero outbound HTTP requests (`expo-updates` off, no `AD_ID`) unless user manually taps rule update, Drive sync, or external links |

## 16. Development roadmap

No fixed calendar deadlines were confirmed beyond rough sprint sizing discussed earlier (approximately 1 to 3 days per initial MVP sprint). Phases below are sequenced by technical dependencies.

### Phase 1: Foundation

| Attribute | Detail |
| --- | --- |
| Deliverables | Expo TypeScript repository setup (`expo-updates` disabled, `AD_ID` stripped), Expo Router navigation shell (Home, Insights, Settings), SQLite v1.1 schema migrations (all 7 tables + 5 indexes + Android WAL/FK/timeout pragmas), Option A Web WASM setup with COOP/COEP headers for Cloudflare Pages/Vercel, Zod boundary schemas, branded `LocalDate`/`IdrAmount` & `id-ID` `formatIdr` utilities, Jest test harness |
| Dependencies | Local Node.js, Android SDK / Kotlin toolchain setup |
| Priority | P0 |
| Completion criteria | App boots cleanly on both Android dev build and Web browser (`expo-sqlite` WASM); all 7 SQLite tables, 5 indexes, and unit tests pass with zero errors |

### Phase 2: Core MVP

| Attribute | Detail |
| --- | --- |
| Deliverables | Deep `budgetLedger` seam + `TokenProgressBar` UI (`FR-001`, contiguous bands + `base + carryover` / overspend badge), idempotent midnight rollover with non-blocking `ask` banner (`FR-002`), fast manual transaction entry and edit/delete (`FR-003`), native Kotlin `NotificationListenerService` + parser + SQLite WAL writer + shade `BroadcastReceiver` + Android 13+ Restricted Settings Home setup card (`FR-004`, default `auto_log_high_confidence = false`), 1-tap confirmation card with snippet preview, `Income` switch, `muted_packages`, and 5s Undo (`FR-005`) |
| Dependencies | Phase 1 complete; Expo Development Build configured for native Kotlin code |
| Priority | P0 |
| Completion criteria | All P0 acceptance criteria pass on a physical Android 13+ sideloaded device (including swiped-away capture + minute-boundary dedup); Web build supports full manual tracking and quota bar |

### Phase 3: Additional features

| Attribute | Detail |
| --- | --- |
| Deliverables | Real-time <=20% and <=0% local quota alerts with delete-rearm latch (`FR-006`), Spending Peak `budget_date` and `local_hour` bar charts + Safe Savings Adjust/Withdraw (`FR-007`, `FR-002`), capped font-scale (`<=1.5x`) and Compact Mode (44 dp touch immunity), `auto_log_high_confidence` toggle, Saweria/Ko-fi donation links, GitHub Issues feedback link (`FR-009`), local encrypted `.frugalcial` JSON v1 export/import using PBKDF2-HMAC-SHA256 (`>=210k`) + AES-256-GCM (`FR-008` P1) |
| Dependencies | Phase 2 core data flow stable |
| Priority | P1 |
| Completion criteria | Peak chart matches WIB/WITA/WIT local hours; alerts fire once per breach cycle; Android <-> Web encrypted `.frugalcial` round-trip passes QA-06 |

### Phase 4: Optimization and release

| Attribute | Detail |
| --- | --- |
| Deliverables | Optional client-side Google Drive `appDataFolder` E2EE sync using Web redirect OAuth and atomic snapshot replace (`FR-008` P2), Google OAuth production brand verification + fork Client ID docs, public GitHub JSON parser rules sync with Zod + static ReDoS check (`API-001`), OEM `onListenerConnected`/`requestRebind` battery tips, privacy/network audit (`QA-07`), signed Android APK release on GitHub Releases, static Web/PWA deploy to **Cloudflare Pages or Vercel** with `COOP: same-origin` + `COEP: require-corp` headers |
| Dependencies | Phase 3 complete; Google Cloud OAuth client ID + Cloudflare/Vercel free-tier project configured |
| Priority | P2 (sync/rules) and Release Gate |
| Completion criteria | Zero telemetry verified via packet capture; signed APK installs and unlocks Restricted Settings on Android 13+ test hardware; Web/PWA live on Cloudflare/Vercel at Rp0 hosting cost |

## 17. Risks and mitigation

| Risk ID | Category | Risk description | Mitigation strategy |
| --- | --- | --- | --- |
| RSK-01 | Technical / Integration | Indonesian banks and e-wallets change notification wording without warning, breaking regex rules | Decouple multi-rule `parser_rules` (`rule_id` PK) into versioned GitHub JSON, validate with Zod + static ReDoS check, backstop with generic Rp/IDR heuristic (excluding `saldo`/credits), and default to 1-tap confirmation (`auto_log_high_confidence = false`) |
| RSK-02 | Technical / OS | Android OEM battery savers (MIUI, ColorOS, OneUI) kill the background listener while OS permission flag stays `true` | Track `onListenerConnected()`/`onListenerDisconnected()`, call `requestRebind()` on foreground, check `PowerManager.isIgnoringBatteryOptimizations()`, and show in-app battery guide + live status |
| RSK-03 | Compliance / Distribution | Google Play Store delays `NotificationListenerService` review, Android 13+ locks sideloaded APKs with Restricted Settings, and Android SHA-1 OAuth breaks F-Droid/fork builds | Ship signed APKs on GitHub Releases first with an in-app 2-step Android 13+ Restricted Settings unlock guide on Home, and document user-supplied OAuth Client ID for F-Droid/forks |
| RSK-04 | Product / UX | Bank-to-e-wallet top-ups (e.g., BCA transfer to GoPay) get counted as expenses, inflating daily spend | Default `auto_log_high_confidence = false` routes alerts through 1-tap `ConfirmationCard` with snippet preview, Ignore + 5s Undo, "Mark as Income", and `muted_packages` mute |
| RSK-05 | Technical / Cross-platform | `expo-sqlite` Web WASM requires COOP/COEP headers that break GitHub Pages and OAuth popups | Locked Option A: host exclusively on Cloudflare Pages or Vercel with `COOP: same-origin` + `COEP: require-corp` headers and use full-page OAuth redirect flow (no popups) |
| RSK-06 | Security | Users lose their encryption passphrase and cannot decrypt their Google Drive backup | Display an explicit warning during backup setup explaining zero-knowledge encryption and offering a printable/copyable recovery note prompt |
| RSK-07 | Operational | Two-person team faces maintenance burnout keeping dozens of bank regex rules up to date | Start with top 5 Indonesian providers (BCA, Mandiri, BRI, GoPay, DANA), document a simple JSON PR template + ReDoS test suite on GitHub, and link directly from the app's feedback button |

## 18. Open questions and assumptions

### A. Provisional & locked assumptions

1. **ASM-01 (Currency):** v1 operates exclusively in Indonesian Rupiah (IDR) stored as whole 64-bit integers (`IdrAmount`), displayed in `id-ID` dot format (`Rp50.000`).
2. **ASM-02 (Quota thresholds — Locked v1.1):** Visual bands are contiguous (`>50%` normal, `>20%..<=50%` caution, `>0%..<=20%` critical with `1%` floor while `remaining > 0`, `<=0%` depleted); push/banner warnings trigger at `<=20%` and `<=0%` (re-arming if edits lift remaining above threshold).
3. **ASM-03 (Overspending rollover):** Overspending today does not carry negative debt into tomorrow's daily quota; tomorrow resets to `carryover_amount = 0`.
4. **ASM-04 (Multi-day inactivity):** If a user does not open the app for several days, midnight rollover settles only the latest unresolved active date (`rollover_resolved = 0`) to avoid fabricating artificial savings.
5. **ASM-05 (Web database & hosting — Locked Option A):** Web/PWA uses `expo-sqlite` Web WASM (OPFS) hosted on Cloudflare Pages or Vercel with `COOP: same-origin` and `COEP: require-corp` headers (GitHub Pages dropped).
6. **ASM-06 (Default categories):** v1 ships with a small fixed starter list (`jajan`, `makan`, `transport`, `tagihan`, `lainnya`) before custom category management is added.
7. **ASM-07 (Encryption standard — Locked v1.1):** Local and Google Drive backups use one canonical binary envelope: JSON v1 snapshot + PBKDF2-HMAC-SHA256 (`>= 210,000` iterations, 16B salt) + AES-256-GCM (12B IV).
8. **ASM-08 (Initial distribution):** Signed Android APKs launch on GitHub Releases first (with in-app Android 13+ Restricted Settings unlock guide) to avoid Google Play Store review bottlenecks.
9. **ASM-09 (Default notification capture — Locked v1.1):** `auto_log_high_confidence` defaults to `false` (all captured bank alerts enter as `confirmed = 0` 1-tap cards until user explicitly enables auto-deduct in Settings).

### B. Open questions (prioritized by development impact)

| Priority | Question ID | Question | Impact / Resolution status |
| --- | --- | --- | --- |
| High | OQ-01 | Your original note about the spending peak chart cut off at *"titik dimana hari itu user spend pengeluaran paling banyak, maka kita..."*. What exact action should happen on peak spending days or hours (for example: show an automated weekly warning insight, proactively lower/remind quota on that day, or display the chart only)? | Open — shapes FR-007 UI and whether Phase 3 includes predictive alerts |
| Resolved | OQ-02 | Should high-confidence regex matches auto-deduct immediately in the background, or wait for 1-tap confirmation until opt-in? | **Resolved (v1.1):** Default `auto_log_high_confidence = false` (1-tap confirmation first; user may opt into auto-deduct in Settings) |
| Resolved | OQ-03 | For Phase 4 Google Drive sync (FR-008), full multi-device merge or single-device backup/restore first? | **Resolved (v1.1):** Atomic snapshot replace only in v1 (pre-restore local backup; defer multi-device merge to post-v1) |
| Medium | OQ-04 | Which exact Indonesian banks and e-wallets do you and Azzizah use daily so we can collect real notification text samples for the initial test corpus? | Open — required to write accurate initial regex rules in Sprint 2 |
| Medium | OQ-05 | Should `raw_payload` notification text be stored locally by default for easier bug reporting, or stripped immediately after amount extraction by default for stricter privacy? | Open — affects `store_raw_payload` default and privacy messaging |
| Low | OQ-06 | Do you have preferred visual styling (light/dark mode default, accent colors, or design reference) before building `TokenProgressBar`? | Open — influences styling tokens in Phase 1 and Phase 2 |

## 19. MVP definition and implementation checklist

Transfer this checklist directly to GitHub Issues, Linear, or an AI coding agent backlog.

| Req ID | Task description | Priority | Dependencies | Completion criteria |
| --- | --- | --- | --- | --- |
| FR-001 / NFR-011 | Initialize Expo TypeScript workspace (`blank-typescript`) with Expo Router, strict TS config, `expo-updates` disabled, `AD_ID` stripped, COOP/COEP Web config (Cloudflare/Vercel), and Jest test runner | P0 | None | `npm test`, Android dev build, and `expo-sqlite` Web WASM build succeed cleanly |
| FR-001 / FR-003 | Implement SQLite v1.1 driver + migrations (all 7 tables: `daily_budgets`, `transactions`, `parser_rules`, `muted_packages`, `savings_ledger`, `app_settings`, `sync_metadata`, 5 indexes, Android WAL/FK/timeout pragmas) and Zod boundary schemas | P0 | Workspace init | All 7 tables and 5 indexes migrate idempotently on Android + Web; CRUD and aggregation unit tests pass |
| FR-001 / FR-002 | Implement deep `budgetLedger` seam: computed `SUM(amount)` quota math, contiguous bands + `1%` floor, lazy `daily_budgets` upsert, branded `LocalDate`/`IdrAmount`, and idempotent midnight rollover (`save`, `accumulate`, non-blocking `ask`) | P0 | SQLite v1.1 driver | Unit tests cover 100%, 1% floor, overspend, carryover breakdown, and all 3 rollover modes |
| FR-001 | Build `TokenProgressBar.tsx` and Home screen layout displaying remaining percentage (`tabular-nums`), `id-ID` IDR balance, `base + carryover` / overspend badge, and today's transactions | P0 | `budgetLedger` | Bar updates within 100 ms; WCAG AA >=4.5:1 labels and 360 dp capped scaling verified |
| FR-003 | Build Quick Add/Edit transaction modal with numeric keypad, `id-ID` preset chips, Expense/Income toggle, and edit/delete recalculation (with past-day notice) | P0 | `budgetLedger` | Cash expense logged in 3 steps or fewer (<8 s); today edit/delete syncs live quota bar |
| FR-004 | Create native Kotlin Android module / Expo Config Plugin for `NotificationListenerService`, `EXTRA_BIG_TEXT` extraction, `FLAG_GROUP_SUMMARY`/`FLAG_ONGOING_EVENT`/SMS/`muted_packages` filters, Kotlin parser + IDR normalizer, SQLite WAL writer, shade `BroadcastReceiver`, and Android 13+ Restricted Settings Home setup card | P0 | Workspace init, SQLite v1.1 driver | Physical Android 13+ sideloaded device captures notifications while swiped away, deduplicates across minute boundaries, and handles shade actions without HeadlessJS |
| FR-004 | Build TS `notificationParser.ts` mirror + static ReDoS validator + IDR normalizer (`[.,]\d{2}` decimal strip, `saldo`/credit exclusions) and pinned 5-provider corpus test suite | P0 | SQLite v1.1 driver | Automated corpus passes 100% on BCA, Mandiri, BRI, GoPay, DANA (incl. decimals, `Saldo`, promos, credits) |
| FR-005 | Build `ConfirmationCard.tsx` and pending queue (2-card cap + expander, 1-line snippet, cross-day badge, inline edit + Income switch, `muted_packages` mute, 5s Undo snackbar) | P0 | Kotlin capture module, `budgetLedger` | Confirming deducts once; Undo reverses cleanly; ignoring sets `confirmed=-1`; mute persists across rule refreshes |
| FR-006 | Implement local notification warnings for `<=20%` and `<=0%` daily quota thresholds (Kotlin background + TS foreground) with delete/edit re-arm latch | P1 | `budgetLedger` | Each threshold fires once per breach cycle and re-arms if deletions lift remaining above threshold |
| FR-007 | Build Insights screen with 7-day, 30-day (`budget_date`), and hourly (`local_hour`) spending peak bar charts, Safe Savings Adjust/Withdraw, and tap-to-inspect drill-down | P1 | SQLite v1.1 driver | Peak day/hour match WIB/WITA/WIT local time accurately under 300 ms on 50k rows |
| FR-009 | Build Settings screen: base quota editor, rollover selector, `auto_log_high_confidence` toggle (default OFF), capped font-scale and Compact Mode (44 dp immunity), live listener health (`onListenerConnected` + battery check), `muted_packages`, Saweria/Ko-fi and GitHub Issues links | P1 | `app_settings` | All Zod-validated toggles persist across restarts; typography stays unclipped at `<=1.5x` on 360 dp |
| FR-008 | Build local encrypted `.frugalcial` export/import using canonical JSON v1 + PBKDF2-HMAC-SHA256 (`>=210k`) + AES-256-GCM (`react-native-quick-crypto` + Web Crypto) with atomic snapshot replace | P1 | SQLite v1.1 driver | Exported file has zero readable plaintext and round-trips identically between Android and Web (QA-06) |
| FR-008 / API-002 | Integrate optional client-side Google OAuth (redirect flow on Web) and Google Drive `appDataFolder` manual push/pull with atomic snapshot replace + Google OAuth production verification | P2 | Local encrypted backup | Encrypted snapshot uploads and restores across sessions with Rp0 backend |
| FR-004 / API-001 | Add manual "Update Bank Parser Rules" fetch from versioned GitHub JSON with Zod + static ReDoS validation upserting `parser_rules` without overwriting `muted_packages` | P2 | `notificationParser.ts` | Valid JSON updates rules safely; ReDoS/invalid JSON fails cleanly without touching local rules or mutes |
| NFR-005 / QA-07 | Run offline/online packet inspection audit, package signed release APK (GitHub Releases), and deploy static Web/PWA to Cloudflare Pages or Vercel with COOP/COEP headers | P1 | Core MVP + P1 features | Zero unauthorized network calls (`expo-updates` off, no `AD_ID`); APK works on Android 13+; Web WASM live at Rp0 |

## 20. Final product assessment

### Product readiness assessment

Frugalcial v1.1 is architecture- and schema-locked for Sprint 1–2 execution. Moving Android capture/shade actions into native Kotlin over SQLite WAL, locking Option A (`expo-sqlite` Web WASM on Cloudflare Pages/Vercel with COOP/COEP headers), defaulting capture to 1-tap confirm (`OQ-02 = false`), and consolidating on a single SQLite v1.1 DDL eliminate every Sprint 1–2 kill-switch blocker while keeping operating cost at Rp0.

### MVP feasibility

High feasibility on Android and Web using React Native / Expo (Hermes), provided the team initializes an Expo Development Build immediately (skipping Expo Go) and configures Cloudflare Pages/Vercel COOP+COEP headers on day one. Engineering complexity stays bounded inside two clean modules: the native Kotlin `NotificationListenerService` + SQLite WAL writer and the pinned Indonesian bank regex corpus.

### Top implementation priorities

1. Ship SQLite v1.1 migrations (7 tables, 5 indexes, WAL/FK pragmas), the deep `budgetLedger` seam, `TokenProgressBar.tsx`, and COOP/COEP Web boot in Sprint 1.
2. Build and hardware-test the native Kotlin `NotificationListenerService` + shade `BroadcastReceiver` + Android 13+ Restricted Settings setup card early on a physical phone while swiped away.
3. Collect real anonymized notification strings from your own banking and e-wallet apps (`OQ-04`) to lock the 100% pinned regex + IDR normalizer test corpus.

### Potential bottlenecks

1. Android 13+ sideloaded APK Restricted Settings friction and OEM battery killers (Xiaomi, Oppo, Vivo, Samsung) unbinding background listeners.
2. Google Play Store policy review for `NotificationListenerService` (bypassed initially via GitHub Releases APK distribution) and Google OAuth production verification in Phase 4.
3. Keeping native Kotlin regex/normalizer behavior 100% identical to the Jest TS parser corpus (mitigated by sharing one rule JSON fixture test suite across Kotlin and Jest).
