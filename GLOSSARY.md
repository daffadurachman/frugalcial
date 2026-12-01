# Frugalcial Domain Glossary

Domain vocabulary for Frugalcial personal daily budgeting, spending quota tracking, and Indonesian payment capture.

## Language

**Daily Quota**:
The user-configured base allowance in whole Indonesian Rupiah allocated for one calendar day before any carried-over balance.
_Avoid_: Daily budget, allowance limit, token cap

**Effective Allocation**:
The total spending room available for a calendar day, equal to the Daily Quota plus any positive Carryover Amount from the previous unresolved day.
_Avoid_: Total budget, adjusted allocation

**Carryover Amount**:
Unused positive allowance brought forward into today when the user's Rollover Policy is set to accumulate.
_Avoid_: Surplus, rollover debt, leftover bonus

**Computed Spend**:
The live sum of confirmed expense entries recorded against a calendar day, never stored as a separate mutable total.
_Avoid_: Spent counter, cached spend

**Quota Band**:
One of four contiguous visual warning states (`normal`, `caution`, `critical`, `depleted`) determined by the percentage of Effective Allocation still remaining.
_Avoid_: Health tier, color level

**Rollover Policy**:
The rule (`save`, `accumulate`, or `ask`) deciding whether positive unused allowance at midnight moves into Safe Savings or becomes tomorrow's Carryover Amount.
_Avoid_: Reset mode, midnight rule

**Safe Savings**:
The cumulative ledger of rolled-over daily leftovers plus any manual adjustments or withdrawals recorded by the user.
_Avoid_: Vault, savings account, piggy bank

**Ledger Entry**:
A single confirmed, pending, or ignored expense or income record attributed to a local calendar day and local hour.
_Avoid_: Record, log item, receipt

**Pending Capture**:
An automatically detected bank or e-wallet notification held for 1-tap user confirmation before affecting Computed Spend.
_Avoid_: Draft transaction, queue item

**Parser Rule**:
A provider-scoped pattern extracting an expense or income amount from a payment notification while ignoring promotional alerts.
_Avoid_: Bank template, scraper rule

**Muted Package**:
An application identifier silenced by the user so future notifications from it are discarded automatically.
_Avoid_: Blacklisted app, blocked source

**Encrypted Snapshot**:
A passphrase-protected backup artifact containing the user's complete local financial state for offline export or personal cloud storage.
_Avoid_: Dump file, plaintext export
