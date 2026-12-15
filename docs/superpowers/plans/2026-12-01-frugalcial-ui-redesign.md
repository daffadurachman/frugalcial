# Frugalcial Botanical Pocket Ledger UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign all 5 screens (`SCR-01`–`SCR-05`), core components, and the navigation shell in `.worktrees/v1-mvp` to implement the approved **Botanical Pocket Ledger** design system (Forest & Matcha palette, offline `Plus Jakarta Sans` + `Inter` fonts, `< 2s` Hero Pocket Card, `< 5s` custom `000` numeric keypad, zero-migration Habit Loop, and consistent Bahasa Indonesia UI copy).

**Architecture:** All UI changes stay strictly above the existing `BudgetLedger` seam and `SCHEMA_VERSION = 1` SQLite schema (zero DDL migrations, full `.frugalcial` v1 backup compatibility). Habit Loop read models (`DateStrip` 5-day status, non-punitive 7-day controlled-days ratio, 14-day botanical Spending Pulse, and recent rollover celebration) are computed inside `createBudgetLedger` from existing `daily_budgets`, `transactions`, and `savings_ledger` rows, with lightweight opt-in booleans persisted in `app_settings`. Visual tokens live exclusively in `src/ui/theme.ts` and `src/ui/categories.ts`, consumed by redesigned components and screens across mobile (`< 768px`) and desktop Web (`>= 768px`).

**Tech Stack:** React Native 0.88 / Expo SDK 58 (TypeScript strict mode, Hermes), Expo Router, `expo-sqlite`, `expo-font`, `@expo-google-fonts/plus-jakarta-sans`, `@expo-google-fonts/inter`, `expo-haptics`, `lucide-react-native`, `react-native-safe-area-context`, `react-native-svg`, Zod, Jest (`jest-expo` + `@testing-library/react-native`).

**Spec:** Approved 5-section Frugalcial UX/UI Audit & Redesign Recommendations (this session), [DESIGN.md](../../../../DESIGN.md), and [PRD.md](../../../PRD.md) (v1.1).

## Global Constraints

- Zero telemetry, zero ad SDKs (`AD_ID` blocked), `expo-updates` disabled, zero network calls for fonts (all Google Fonts bundled statically offline via `@expo-google-fonts/*`).
- Zero SQLite schema migration: `SCHEMA_VERSION` stays `1`, existing 7 tables and 5 indexes stay untouched, and v1 `.frugalcial` backups created prior to this redesign must restore cleanly.
- Exclusive Forest & Matcha Light Mode palette (no legacy `#1D4ED8` blue, navy, purple, or Dark Mode in v1; no raw hex strings in screen/component stylesheets outside `src/ui/theme.ts`).
- Exact palette tokens: Deep Pine `#12271D`, Pine Surface `#1B3528`, Fresh Matcha `#A8DF7A`, Matcha Pill `#B5E68B`, Matcha Edge `#93CE66`, Matcha Soft `#E4F4D6`, Sage Canvas `#EDF3E8`, Pure White `#FFFFFF`, Sage Mist `#E4ECDE`, Sage Hairline `#D7E2CF`, Ink Primary `#12271D`, Ink Secondary `#4E6155`, On-Dark `#FFFFFF` / `#B7C8BE`.
- Semantic quota status bands (WCAG AA `>= 4.5:1`): `Aman` (`> 50%`: bar `#A8DF7A`, badge `#E4F4D6`, text `#164223`), `Waspada` (`> 20%..<= 50%`: bar `#E6A82E`, badge `#FDF1D6`, text `#6E4600`), `Hampir Habis` (`> 0%..<= 20%`, 1% display floor: bar `#E06D3B`, badge `#FDE8DF`, text `#7A2809`), `Overbudget` (`<= 0%`: bar `#D64545`, badge `#FDE4E4`, text `#7F1D1D`).
- Typography: `Plus Jakarta Sans` (`600`, `700`) for headings/titles/labels; `Inter` (`400`, `500`, `600`, `700`) with `fontVariant: ['tabular-nums']` for all IDR amounts, percentages, and body/metadata. Format IDR in `id-ID` dot grouping (`Rp72.000`).
- Copy standard: 100% Bahasa Indonesia throughout UI, explicitly preserving approved product terms `Safe Savings` and `Overbudget` (plus Android OS system menu names `App Info`, `Notification Access`, `Allow restricted settings`, and `QRIS` / `.frugalcial` / `Saweria` / `Ko-fi` / `GitHub Issues`).
- Accessibility & layout floor: `>= 48dp` touch targets on Android (`>= 44dp` on Web, `gap >= 8dp`), effective font scale capped at `min(osScale * appScale, 1.5)`, `TransactionRow` wraps at `>= 1.2x`, `ConfirmationCard` buttons stack vertically on `< 380dp` at `>= 1.35x`, bottom scroll clearance `>= 96dp` above floating nav.

## Review Focus

1. **Keypad `000` edge cases & `MAX_IDR_AMOUNT` overflow:** Pressing `0` or `000` when amount is empty must remain empty/`Rp0` (never `"000"`), and repeated presses past `999_999_999_999` must clamp/ignore cleanly without NaN or scientific notation; pinned in Task 6.
2. **Non-blocking offline font bootstrap:** If `useFonts` is still loading or fails in Jest/Web/Android, `RootLayout` must still render screens immediately with fallback sans fonts instead of hanging on a blank screen (`KPI-03 < 1.5s`); pinned in Task 1.
3. **Backward-compatible v1 `.frugalcial` backup restore:** Restoring an older v1 snapshot whose `app_settings` lacks `peak_reminder_enabled` and `privacy_mask_enabled` must parse with `false` defaults and zero migration errors; pinned in Task 2.
4. **WIB `00:30` local-date strip & non-punitive 7-day ratio:** An expense recorded at `00:30` WIB (`UTC+7`) must mark today's `DateStrip` slot (never yesterday UTC), and 1 `Overbudget` day out of 7 tracked days must compute `controlled: 6, tracked: 7` (never reset to 0); pinned in Task 2.
5. **360dp @ `1.35x` font scale & floating-nav overlap:** `ConfirmationCard` must still stack vertically at `360dp` @ `1.35x`, `TransactionRow` must wrap cleanly at `>= 1.2x` with `minHeight >= 44`, and `ScrollView` content on Home/Analitik/Setelan must reserve `>= 96dp` bottom padding; pinned in Tasks 3, 4, and 5.

---

### Task 1: Sync `DESIGN.md`, Bundle Offline Google Fonts, Upgrade Semantic Tokens & Category Metadata

**Files:**
- Modify: `/home/daffadurachman/project-daffa/frugalcial/DESIGN.md`
- Modify: `.worktrees/v1-mvp/package.json`
- Modify: `.worktrees/v1-mvp/src/ui/theme.ts`
- Create: `.worktrees/v1-mvp/src/ui/categories.ts`
- Modify: `.worktrees/v1-mvp/app/_layout.tsx`
- Test: `.worktrees/v1-mvp/src/ui/__tests__/theme.test.ts`

**Interfaces:**
- Produces in `src/ui/theme.ts`:
  - `COLORS` (full Forest & Matcha semantic map: `pineDeep`, `pineSurface`, `matchaBright`, `matchaPill`, `matchaEdge`, `matchaSoft`, `sageCanvas`, `surfaceWhite`, `surfaceMuted`, `borderSage`, `inkPrimary`, `inkSecondary`, `inkOnDark`, `inkOnDarkMuted`, `pulse0`..`pulse4`, `stateNormalText`, `stateCautionBar`/`Bg`/`Text`, `stateCriticalBar`/`Bg`/`Text`, `stateDepletedBar`/`Bg`/`Text`, plus backward-safe semantic aliases mapped strictly to Botanical tokens until all screens migrate)
  - `FONTS`: `{ headingSemiBold, headingBold, bodyRegular, bodyMedium, bodySemiBold, bodyBold }`
  - `SPACING`, `RADIUS` (`xs: 8`, `sm: 12`, `md: 16`, `lg: 22`, `xl: 28`, `pill: 9999`), `ELEVATION`, `QUOTA_BAND_TOKENS`, `PULSE_RAMP`, `TABULAR_NUMS`
- Produces in `src/ui/categories.ts`:
  - `CategoryMeta`: `{ readonly id: TransactionCategory; readonly label: string; readonly iconName: 'Coffee' | 'Utensils' | 'Bike' | 'Receipt' | 'Package' }`
  - `CATEGORY_LIST: readonly CategoryMeta[]`
  - `getCategoryMeta(category: TransactionCategory): CategoryMeta`

- [ ] **Step 1: Sync `/home/daffadurachman/project-daffa/frugalcial/DESIGN.md` with approved redesign decisions**

Update `DESIGN.md` frontmatter and sections to reflect:
- Typography pairing: `Plus Jakarta Sans` (`600`/`700` headings/labels) + `Inter` (`400`/`500`/`600`/`700` body & `tabular-nums` IDR figures), bundled offline via `@expo-google-fonts/*`.
- Quota band labels: `Aman`, `Waspada`, `Hampir Habis`, `Overbudget` (`Overbudget RpX` instead of `Over by RpX`).
- `SCR-03` custom built-in numeric keypad with `000` key, real-time quota impact preview, and sticky bottom CTA; non-punitive 7-day controlled-days ratio on `SCR-02` & `SCR-04`.

- [ ] **Step 2: Install offline font & haptics packages in `.worktrees/v1-mvp`**

Run in `.worktrees/v1-mvp`:
```bash
npm install expo-font expo-haptics @expo-google-fonts/plus-jakarta-sans @expo-google-fonts/inter
```
Verify `privacyAndBuildAudit.test.ts` passes (zero telemetry/ad SDKs introduced).

- [ ] **Step 3: Write the failing unit test (`src/ui/__tests__/theme.test.ts`)**

```ts
import { describe, expect, test } from '@jest/globals';
import { COLORS, FONTS, PULSE_RAMP, QUOTA_BAND_TOKENS, RADIUS } from '../theme';
import { CATEGORY_LIST, getCategoryMeta } from '../categories';

describe('Botanical Pocket Ledger theme & category metadata', () => {
  test('uses exclusive Forest & Matcha palette with zero legacy #1D4ED8 blue', () => {
    expect(COLORS.pineDeep).toBe('#12271D');
    expect(COLORS.matchaBright).toBe('#A8DF7A');
    expect(COLORS.sageCanvas).toBe('#EDF3E8');
    expect(COLORS.surfaceWhite).toBe('#FFFFFF');
    expect(Object.values(COLORS)).not.toContain('#1D4ED8');
    expect(RADIUS.xl).toBe(28);
    expect(RADIUS.pill).toBe(9999);
    expect(PULSE_RAMP).toEqual(['#EFF2EE', '#8AB874', '#4C7A47', '#264C34', '#12271D']);
  });

  test('maps contiguous quota bands to approved Bahasa Indonesia & Overbudget labels', () => {
    expect(QUOTA_BAND_TOKENS.normal).toMatchObject({ label: 'Aman', barColor: '#A8DF7A', badgeBg: '#E4F4D6', badgeText: '#164223' });
    expect(QUOTA_BAND_TOKENS.caution).toMatchObject({ label: 'Waspada', barColor: '#E6A82E', badgeBg: '#FDF1D6', badgeText: '#6E4600' });
    expect(QUOTA_BAND_TOKENS.critical).toMatchObject({ label: 'Hampir Habis', barColor: '#E06D3B', badgeBg: '#FDE8DF', badgeText: '#7A2809' });
    expect(QUOTA_BAND_TOKENS.depleted).toMatchObject({ label: 'Overbudget', barColor: '#D64545', badgeBg: '#FDE4E4', badgeText: '#7F1D1D' });
  });

  test('exports offline Plus Jakarta Sans + Inter font keys and Title Case category metadata', () => {
    expect(FONTS.headingBold).toBe('PlusJakartaSans_700Bold');
    expect(FONTS.bodyBold).toBe('Inter_700Bold');
    expect(CATEGORY_LIST.map((c) => c.label)).toEqual(['Jajan', 'Makan', 'Transport', 'Tagihan', 'Lainnya']);
    expect(getCategoryMeta('jajan').iconName).toBe('Coffee');
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run in `.worktrees/v1-mvp`: `npx jest src/ui/__tests__/theme.test.ts`
Expected: FAIL (`categories` module not found, `COLORS.pineDeep` undefined).

- [ ] **Step 5: Implement `src/ui/theme.ts`, `src/ui/categories.ts`, and offline font bootstrap in `app/_layout.tsx`**

- Rewrite `src/ui/theme.ts` with exact Botanical tokens, `FONTS`, `ELEVATION`, `PULSE_RAMP`, `QUOTA_BAND_TOKENS`, and keep existing `COLORS.bgCanvas` -> `#EDF3E8`, `COLORS.accent` -> `#12271D` transitional aliases pointing to Botanical tokens so intermediate tasks stay green while screens migrate one by one.
- Create `src/ui/categories.ts` with `CATEGORY_LIST` and `getCategoryMeta`.
- Update `app/_layout.tsx` to call `useFonts({ PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold })` **non-blockingly** (always render `<Stack>` immediately so cold-start never stalls and Jest renders cleanly even before font promise resolves), with `contentStyle: { backgroundColor: COLORS.sageCanvas }` and `headerShown: false` on `add-transaction` (since `SCR-03` renders its own Botanical sheet header).

- [ ] **Step 6: Run tests and typecheck**

Run in `.worktrees/v1-mvp`: `npx jest src/ui/__tests__/theme.test.ts src/__tests__/privacyAndBuildAudit.test.ts && npx tsc --noEmit`
Expected: PASS and exit 0.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json src/ui/theme.ts src/ui/categories.ts src/ui/__tests__/theme.test.ts app/_layout.tsx
git commit -m "feat(ui): add Botanical Pocket Ledger tokens, offline Google Fonts, and category metadata"
```

---

### Task 2: Zero-Migration Habit Loop Data Layer (`getHabitSummary` & Opt-In Settings)

**Files:**
- Modify: `.worktrees/v1-mvp/src/domain/types.ts`
- Modify: `.worktrees/v1-mvp/src/domain/schemas.ts`
- Modify: `.worktrees/v1-mvp/src/ledger/budgetLedger.ts`
- Modify: `.worktrees/v1-mvp/src/ui/LedgerProvider.tsx`
- Test: `.worktrees/v1-mvp/src/ledger/__tests__/habitSummary.test.ts`

**Interfaces:**
- Consumes: `toLocalDate`, `addDaysLocalDate`, `computeQuotaMetrics`, `app_settings`, `daily_budgets`, `transactions`, `savings_ledger`
- Produces in `src/domain/types.ts`:
  - `AppSettings` additions: `readonly privacy_mask_enabled: boolean; readonly peak_reminder_enabled: boolean;`
  - `DayStripItem`: `{ readonly date: LocalDate; readonly isToday: boolean; readonly isFuture: boolean; readonly status: 'none' | 'controlled' | 'overbudget'; readonly spent: number; readonly effectiveAllocation: number | null }`
  - `PulseDayDatum`: `{ readonly date: LocalDate; readonly spent: number; readonly level: 0 | 1 | 2 | 3 | 4 }`
  - `HabitSummary`: `{ readonly fiveDayStrip: readonly DayStripItem[]; readonly controlledDaysLast7: number; readonly trackedDaysLast7: number; readonly pulse14Days: readonly PulseDayDatum[]; readonly recentSavedRollover: { readonly sourceDate: LocalDate; readonly amount: number } | null }`
- Produces in `BudgetLedger` & `LedgerContextValue`:
  - `getHabitSummary(now?: Date): Promise<HabitSummary>`
  - `habitSummary: HabitSummary | null` on `LedgerContextValue`

- [ ] **Step 1: Write the failing test (`src/ledger/__tests__/habitSummary.test.ts`)**

Test all 4 invariants (including Review Focus #3 and #4):
1. `SCHEMA_VERSION` stays `1`; `parseAppSettingsKV({})` defaults `privacy_mask_enabled: false` and `peak_reminder_enabled: false`; restoring a legacy v1 `.frugalcial` snapshot lacking both keys succeeds cleanly.
2. Given 7 tracked days where 6 days have `spent <= effectiveAllocation` and 1 day is `Overbudget` (`spent > effectiveAllocation`), `getHabitSummary` returns `controlledDaysLast7 === 6` and `trackedDaysLast7 === 7` (non-punitive — does not reset to `0`).
3. `fiveDayStrip` returns exactly 5 consecutive local dates `[today-3, today-2, today-1, today, today+1]`; an expense logged at `2026-12-01T00:30:00+07:00` marks `2026-12-01` (`isToday: true`) rather than yesterday UTC, and `today+1` has `isFuture: true, status: 'none'`.
4. `pulse14Days` returns 14 ordered days mapped to botanical intensity `0..4`, and `recentSavedRollover` surfaces today's settled `rollover` entry from `savings_ledger` when yesterday had positive leftover.

- [ ] **Step 2: Run test to verify it fails**

Run in `.worktrees/v1-mvp`: `npx jest src/ledger/__tests__/habitSummary.test.ts`
Expected: FAIL (`getHabitSummary` does not exist).

- [ ] **Step 3: Implement settings defaults and `getHabitSummary` inside `budgetLedger.ts` + expose via `LedgerProvider.tsx`**

- Add `privacy_mask_enabled` and `peak_reminder_enabled` (both default `false`) to `AppSettings`, `AppSettingsSchema`, `parseAppSettingsKV`, and `serializeAppSettingsKV`.
- Implement `getHabitSummary(now = new Date())` using read-only indexed queries over `daily_budgets`, `transactions (confirmed = 1 AND type = 'expense')`, and `savings_ledger (entry_type = 'rollover')`. Derive `pulse14Days` levels (`0` when `spent === 0`, `1..4` by ratio `spent / effectiveAllocation` or relative to `maxSpent` if no budget row).
- Hydrate `habitSummary` inside `LedgerProvider.hydrateFromLedger`.

- [ ] **Step 4: Run ledger & backup tests + typecheck**

Run in `.worktrees/v1-mvp`: `npx jest src/ledger/__tests__ src/backup/__tests__ && npx tsc --noEmit`
Expected: PASS and exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/domain/types.ts src/domain/schemas.ts src/ledger/budgetLedger.ts src/ui/LedgerProvider.tsx src/ledger/__tests__/habitSummary.test.ts
git commit -m "feat(ledger): compute zero-migration habit summary, 5-day strip, and 14-day pulse"
```

---

### Task 3: Redesign Core Components (`TokenProgressBar`, `DateStrip`, `ConfirmationCard`, `TransactionRow`)

**Files:**
- Modify: `.worktrees/v1-mvp/src/components/TokenProgressBar.tsx`
- Create: `.worktrees/v1-mvp/src/components/DateStrip.tsx`
- Modify: `.worktrees/v1-mvp/src/components/ConfirmationCard.tsx`
- Modify: `.worktrees/v1-mvp/src/components/TransactionRow.tsx`
- Modify: `.worktrees/v1-mvp/src/components/__tests__/components.test.tsx`

**Interfaces:**
- Consumes: `COLORS`, `FONTS`, `RADIUS`, `SPACING`, `QUOTA_BAND_TOKENS`, `TABULAR_NUMS`, `getCategoryMeta`, `DayStripItem`
- Produces:
  - `TokenProgressBarProps`: `{ snapshot: QuotaSnapshot; fontScale: number; savingsBalance?: number; privacyMasked?: boolean; onTogglePrivacy?: () => void; onPressExpense?: () => void; onPressIncome?: () => void }`
  - `DateStripProps`: `{ items: readonly DayStripItem[]; controlledDaysLast7: number; trackedDaysLast7: number; fontScale: number }`
  - `ConfirmationCard` (same prop signature; Indonesian labels `Konfirmasi`, `Abaikan`, `⋮` overflow revealing `Ubah nominal`, `Tandai Pemasukan`, `Bisukan notifikasi app ini`)
  - `TransactionRow` (same prop signature; `40dp` category icon badge, `Otomatis`/`Manual` pill, `minHeight: 56` normal / `48` compact)

- [ ] **Step 1: Update & extend `src/components/__tests__/components.test.tsx` for the redesigned components**

Pin:
- `TokenProgressBar`: renders peeking strip status + percentage (`Aman`, `79%`), `Rp95.000` hero figure, carryover caption, `Safe Savings` mini badge, privacy mask toggle hiding nominal as `Rp ••••••`, `120% terpakai — Overbudget Rp20.000` when depleted, and triggers `onPressExpense` / `onPressIncome`.
- `DateStrip`: renders 5 day pills, highlights `isToday` with `#B5E68B`, and renders `"5 dari 7 hari terakhir sesuai kuota"` when `trackedDaysLast7 > 0`.
- `ConfirmationCard`: renders `Konfirmasi` & `Abaikan` (not English `Confirm`/`Ignore`), preserves `flexDirection: 'column'` stack at `360dp` @ `1.35x`, keeps mute/edit collapsed until `testID="confirmation-overflow-btn"` (`⋮`) is pressed, and keeps cross-day choices `Masuk kuota hari ini` / `Catat di YYYY-MM-DD`.
- `TransactionRow`: renders category icon badge + Title Case label fallback (`Jajan`), `Otomatis` / `Manual` source badge, wraps cleanly at `>= 1.2x`, and keeps `minHeight >= 48` in Compact Mode (`>= 44` minimum floor).

- [ ] **Step 2: Run component test to verify it fails**

Run in `.worktrees/v1-mvp`: `npx jest src/components/__tests__/components.test.tsx`
Expected: FAIL on updated assertions (`Overbudget Rp20.000`, `Konfirmasi`, `Rp ••••••`, `DateStrip`).

- [ ] **Step 3: Implement `TokenProgressBar.tsx`, `DateStrip.tsx`, `ConfirmationCard.tsx`, and `TransactionRow.tsx`**

- **`TokenProgressBar.tsx`:** Layered Forest Pocket Card — peeking `#A8DF7A` top strip (`22dp` top radius) tucked behind `#12271D` notched pocket container (`28dp` radius, subtle `1px dashed rgba(255,255,255,0.20)` inner inset frame, `12dp` centered SVG pocket notch via `react-native-svg`), `32dp` matcha privacy-eye button, `20sp` `Rp` + `36sp` Bold Hero figure, `10dp` rounded progress bar on `#1B3528` track, breakdown caption in `#B7C8BE`, and two `48dp` pill buttons (`↓ Pemasukan` in `#1B3528`, `↑ Pengeluaran` in `#FFFFFF`).
- **`DateStrip.tsx`:** 5 equal-width vertical day pills (`Sen`..`Min` Indonesian short weekdays + day number), active day filled `#B5E68B` with `#93CE66` border, `6dp` status dot (`#164223` controlled / `#D64545` overbudget) on past tracked days, plus subtle 1-line `"X dari Y hari terakhir sesuai kuota"` summary when `trackedDaysLast7 > 0`.
- **`ConfirmationCard.tsx`:** `#FFFFFF` `22dp` card with `4dp` `#A8DF7A` left accent strip, header row (`sourceApp` + cross-day badge + `20sp` Bold amount), 1-line truncated snippet, pill actions `Konfirmasi` (`#12271D`) & `Abaikan` (outlined `#D7E2CF`), plus compact `⋮` overflow menu (`testID="confirmation-overflow-btn"`) revealing inline edit (`Pengeluaran`/`Pemasukan` + nominal) and `Bisukan notifikasi app ini`.
- **`TransactionRow.tsx`:** Left `40dp` circular `#E4ECDE` Lucide category icon, middle title (`note || getCategoryMeta(category).label`) + subline (`Manual` / `Otomatis` pill + `sourceApp` + `HH:00`), right `tabular-nums` signed IDR (`-RpX` in `#12271D`, `+RpX` in `#164223`).

- [ ] **Step 4: Run component tests and typecheck**

Run in `.worktrees/v1-mvp`: `npx jest src/components/__tests__/components.test.tsx && npx tsc --noEmit`
Expected: PASS and exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/components/TokenProgressBar.tsx src/components/DateStrip.tsx src/components/ConfirmationCard.tsx src/components/TransactionRow.tsx src/components/__tests__/components.test.tsx
git commit -m "feat(ui): redesign TokenProgressBar pocket card, DateStrip, ConfirmationCard, and TransactionRow"
```

---

### Task 4: Floating Pill Navigation + Detached `+` FAB + Responsive Web Rail (`(tabs)/_layout.tsx`)

**Files:**
- Create: `.worktrees/v1-mvp/src/components/FloatingNavShell.tsx`
- Modify: `.worktrees/v1-mvp/app/(tabs)/_layout.tsx`
- Test: `.worktrees/v1-mvp/src/components/__tests__/floatingNavShell.test.tsx`

**Interfaces:**
- Consumes: `COLORS`, `FONTS`, `RADIUS`, `SPACING`, `ELEVATION`, `useSafeAreaInsets`
- Produces:
  - `FloatingNavPillProps`: `{ activeRoute: 'index' | 'insights' | 'settings'; onSelectTab: (route: 'index' | 'insights' | 'settings') => void; onPressAdd: () => void }`
  - `DesktopSideRailProps`: `{ activeRoute: 'index' | 'insights' | 'settings'; onSelectTab: (route: 'index' | 'insights' | 'settings') => void; onPressAdd: () => void }`

- [ ] **Step 1: Write the failing test (`src/components/__tests__/floatingNavShell.test.tsx`)**

Test:
- `FloatingNavPill` renders 3 tabs (`Kuota`, `Analitik`, `Setelan`) + detached `+` FAB (`accessibilityLabel="Catat transaksi baru"`), highlights active tab with `#E4F4D6`, and invokes `onSelectTab` / `onPressAdd`.
- `DesktopSideRail` renders `Frugalcial` wordmark, `+ Catat` primary pill button (`#12271D`), and 3 stacked tab items.

- [ ] **Step 2: Run test to verify it fails**

Run in `.worktrees/v1-mvp`: `npx jest src/components/__tests__/floatingNavShell.test.tsx`
Expected: FAIL (`FloatingNavShell` not found).

- [ ] **Step 3: Implement `FloatingNavShell.tsx` and wire it into `app/(tabs)/_layout.tsx`**

- On mobile (`width < 768`): pass `tabBar={(props) => <FloatingNavPill ... />}` to Expo Router `<Tabs>` so the floating `#FFFFFF` `60dp` pill + detached `56x56dp` `#12271D` `+` FAB (`12dp` gap) floats cleanly over all 3 tabs with `elevation-2` shadow and bottom safe-area inset.
- On desktop (`width >= 768`): render `DesktopSideRail` (`220dp` `#FFFFFF` rail with `#D7E2CF` right border, top `#12271D` `+ Catat` pill CTA) beside `<Slot />`.

- [ ] **Step 4: Run tests and typecheck**

Run in `.worktrees/v1-mvp`: `npx jest src/components/__tests__/floatingNavShell.test.tsx && npx tsc --noEmit`
Expected: PASS and exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/components/FloatingNavShell.tsx app/(tabs)/_layout.tsx src/components/__tests__/floatingNavShell.test.tsx
git commit -m "feat(nav): implement FloatingNavPill with detached FAB and Botanical desktop rail"
```

---

### Task 5: Redesign `SCR-02` Home Dashboard (`app/(tabs)/index.tsx`)

**Files:**
- Modify: `.worktrees/v1-mvp/app/(tabs)/index.tsx`
- Modify: `.worktrees/v1-mvp/app/__tests__/screens.test.tsx` (SCR-02 test cases)

**Interfaces:**
- Consumes: `TokenProgressBar`, `DateStrip`, `ConfirmationCard`, `TransactionRow`, `useLedger` (`snapshot`, `settings`, `habitSummary`, `savingsBalance`, `pendingCaptures`, `todayTransactions`, `undoBanner`, `lastAlert`, `updateSettings`)
- Produces: Home screen routing to `/add-transaction` with optional query params `{ type, presetAmount, presetCategory, presetNote }`

- [ ] **Step 1: Update `SCR-02` test cases in `app/__tests__/screens.test.tsx`**

Pin:
- Pending cap of 2 + `"+1 menunggu"` expander, `"Konfirmasi"`, and 5-second `"Urungkan"` snackbar.
- Empty state renders `"Kuota hari ini masih utuh 100%"`, `"+ Catat Pengeluaran"`, and 3 preset chips (`Jajan Rp10rb`, `Kopi Rp20rb`, `Makan Rp25rb`); pressing `Kopi Rp20rb` navigates to `/add-transaction` with preset params.
- Rollover celebration banner renders `"Kemarin hemat RpX — masuk Safe Savings!"` when yesterday settled positive rollover into `Safe Savings`.
- ScrollView `contentContainerStyle.paddingBottom >= 96` (Review Focus #5) and zero legacy English strings (`100% quota available`, `+1 pending`, `Undo`, `Confirm`).

- [ ] **Step 2: Run `SCR-02` tests to verify they fail**

Run in `.worktrees/v1-mvp`: `npx jest app/__tests__/screens.test.tsx -t "SCR-02"`
Expected: FAIL against old Home screen copy/structure.

- [ ] **Step 3: Redesign `app/(tabs)/index.tsx`**

Implement exact mobile-first vertical flow (and `>= 768px` 2-column grid with Hero+Pending left, Today's Activity right):
1. `52dp` Top Utility Header: `Frugalcial` + formatted Indonesian date (`Selasa, 1 Des`) on left; circular `40x40dp` Android listener health dot icon button (when `androidBridge?.isSupported`) + circular `Atur Kuota` icon button on right.
2. `DateStrip` fed by `habitSummary`.
3. Non-blocking banners: rollover celebration wash (`#E4F4D6`) when `habitSummary?.recentSavedRollover` is present (dismissible in state), `awaiting_ask` rollover banner (`#FFFFFF -> #E4F4D6` wash), Android 13+ Restricted Settings / OEM battery warning (`#FDF1D6` when disconnected), low-quota/overbudget alert banner, clock-skew notice.
4. `TokenProgressBar` Pocket Card wired to `savingsBalance`, `privacyMasked={settings.privacy_mask_enabled}`, `onTogglePrivacy={() => updateSettings({ privacy_mask_enabled: !settings.privacy_mask_enabled })}`, `onPressExpense`, and `onPressIncome`.
5. Pending `ConfirmationCard` stack (max 2 + `+N menunggu` pill).
6. `Aktivitas Hari Ini` section with either `TransactionRow` card group or actionable Botanical empty state (`"Kuota hari ini masih utuh 100%"`, `"+ Catat Pengeluaran"`, and quick chips `Jajan Rp10rb`, `Kopi Rp20rb`, `Makan Rp25rb`).
7. `#12271D` 5-second Undo Snackbar (`"Urungkan"` in `#A8DF7A`) positioned `bottom: 92` above `FloatingNavPill`, with `paddingBottom: 112` on `ScrollView` and old inline FAB removed.

- [ ] **Step 4: Run `SCR-02` tests and typecheck**

Run in `.worktrees/v1-mvp`: `npx jest app/__tests__/screens.test.tsx -t "SCR-02|onboarding" && npx tsc --noEmit`
Expected: PASS and exit 0.

- [ ] **Step 5: Commit**

```bash
git add app/(tabs)/index.tsx app/__tests__/screens.test.tsx
git commit -m "feat(home): redesign Dashboard Kuota with Pocket Card, DateStrip, and actionable empty state"
```

---

### Task 6: Redesign `SCR-03` Catat Transaksi `< 5 Detik` (`NumericKeypad`, `QuickAmountInput`, `app/add-transaction.tsx`)

**Files:**
- Create: `.worktrees/v1-mvp/src/components/NumericKeypad.tsx`
- Modify: `.worktrees/v1-mvp/src/components/QuickAmountInput.tsx`
- Modify: `.worktrees/v1-mvp/app/add-transaction.tsx`
- Modify: `.worktrees/v1-mvp/src/components/__tests__/components.test.tsx`
- Modify: `.worktrees/v1-mvp/app/__tests__/screens.test.tsx` (SCR-03 test cases)

**Interfaces:**
- Consumes: `COLORS`, `FONTS`, `RADIUS`, `SPACING`, `QUOTA_BAND_TOKENS`, `CATEGORY_LIST`, `computeQuotaMetrics`, `formatIdr`, `MAX_IDR_AMOUNT`, `expo-haptics`
- Produces:
  - `applyKeypadDigit(currentDigits: string, key: '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '000' | 'backspace' | 'clear'): string` (pure helper exported from `NumericKeypad.tsx`)
  - `NumericKeypadProps`: `{ onKeyPress: (key: KeypadKey) => void }`
  - `QuickAmountInputProps`: `{ value: string; onChangeValue: (nextDigits: string) => void; fontScale: number; quotaSnapshot?: QuotaSnapshot | null; txType?: TransactionType }`

- [ ] **Step 1: Write failing tests for `NumericKeypad`, `QuickAmountInput` impact preview, and `SCR-03` `< 5s` flow**

Pin (including Review Focus #1):
- `applyKeypadDigit('', '000') === ''`, `applyKeypadDigit('', '0') === ''`, `applyKeypadDigit('25', '000') === '25000'`, `applyKeypadDigit('25000', 'backspace') === '2500'`, `applyKeypadDigit('999999999999', '000') === '999999999999'` (never exceeds `MAX_IDR_AMOUNT`).
- `QuickAmountInput` renders live Hero `Rp25.000`, shows real-time quota preview `"Sisa kuota nanti: Rp50.000 (50%)"` (Waspada) and `"Akan Overbudget Rp25.000"` when exceeding remaining quota, and supports additive chips `+5rb`..`+50rb` + `Ulang`.
- `SCR-03` records `Rp25.000` in 3 taps (`2` -> `5` -> `000` -> `Simpan Pengeluaran`, or `+15rb` -> `Simpan Pengeluaran`), shows Title Case icon categories (`Jajan`, `Makan`, `Transport`, `Tagihan`, `Lainnya`), and respects route params `type` / `presetAmount` / `presetCategory` / `presetNote`.

- [ ] **Step 2: Run tests to verify they fail**

Run in `.worktrees/v1-mvp`: `npx jest src/components/__tests__/components.test.tsx app/__tests__/screens.test.tsx -t "QuickAmountInput|NumericKeypad|SCR-03"`
Expected: FAIL (`NumericKeypad` not found, `Simpan Pengeluaran` not found).

- [ ] **Step 3: Implement `NumericKeypad.tsx`, redesigned `QuickAmountInput.tsx`, and `app/add-transaction.tsx`**

- **`NumericKeypad.tsx`:** Pure `applyKeypadDigit` guard + 3×4 grid (`1–9`, `000`, `0`, `⌫` with `onLongPress` clear), `50dp` `#FFFFFF` keys with `16dp` radius and `#D7E2CF` hairline border, light haptic feedback wrapped in safe try/catch for Web/Jest.
- **`QuickAmountInput.tsx`:** Centered Hero `Rp` (`20sp Medium #4E6155`) + live-formatted digits (`36sp Inter Bold #12271D`, `tabular-nums`), real-time 1-line quota impact pill (only when `txType === 'expense'` and `numericValue > 0` and `quotaSnapshot` provided), single-row horizontal `ScrollView` of full-pill additive chips (`Ulang` when `> 0`, `+5rb`, `+10rb`, `+15rb`, `+25rb`, `+50rb`).
- **`app/add-transaction.tsx`:** Full-screen Botanical bottom-sheet layout (`maxWidth: 440` centered card on Web `>= 768px`, no vertical scroll needed on standard phones):
  1. Top bar: edit-mode delete icon button (left, `#D64545`), semantic segmented pill (`Pengeluaran` `#12271D` vs `Pemasukan` `#E4F4D6`/`#164223`), close `×` button (right).
  2. `QuickAmountInput` (Hero `Rp` + live quota impact + horizontal quick chips).
  3. 1-row horizontal `ScrollView` of 5 icon category pills (`CATEGORY_LIST`, default `Jajan`).
  4. Compact 1-line optional note `TextInput` (`placeholder="Catatan singkat (opsional, mis. Es kopi)"`) — hides keypad gracefully while note input is focused so OS keyboard never collides, then restores keypad on blur/submit.
  5. `NumericKeypad` + physical Web keyboard listener (`0–9`, `Backspace`, `Enter`) + sticky bottom `#12271D` full-pill CTA (`Simpan Pengeluaran` / `Simpan Pemasukan` / `Simpan Perubahan`, `minHeight: 52`, disabled `opacity: 0.45` when `<= 0`) with bottom safe-area padding.

- [ ] **Step 4: Run tests and typecheck**

Run in `.worktrees/v1-mvp`: `npx jest src/components/__tests__/components.test.tsx app/__tests__/screens.test.tsx -t "QuickAmountInput|NumericKeypad|SCR-03" && npx tsc --noEmit`
Expected: PASS and exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/components/NumericKeypad.tsx src/components/QuickAmountInput.tsx app/add-transaction.tsx src/components/__tests__/components.test.tsx app/__tests__/screens.test.tsx
git commit -m "feat(quick-add): redesign Catat Transaksi with 000 keypad, live quota preview, and sticky CTA"
```

---

### Task 7: Redesign `SCR-01` Onboarding, `SCR-04` Analitik (`SpendingPulseGrid` + Pre-Peak Reminder), and `SCR-05` Setelan + Full Verification

**Files:**
- Modify: `.worktrees/v1-mvp/app/onboarding.tsx`
- Modify: `.worktrees/v1-mvp/src/components/SpendingPeakChart.tsx`
- Create: `.worktrees/v1-mvp/src/components/SpendingPulseGrid.tsx`
- Modify: `.worktrees/v1-mvp/app/(tabs)/insights.tsx`
- Modify: `.worktrees/v1-mvp/app/(tabs)/settings.tsx`
- Modify: `.worktrees/v1-mvp/app/__tests__/screens.test.tsx`

**Interfaces:**
- Consumes: `COLORS`, `FONTS`, `RADIUS`, `SPACING`, `PULSE_RAMP`, `HabitSummary`, `AppSettings.peak_reminder_enabled`
- Produces:
  - `SpendingPeakChartProps` extension: optional `peakReminderEnabled?: boolean`, `onTogglePeakReminder?: (next: boolean) => void`
  - `SpendingPulseGridProps`: `{ days: readonly PulseDayDatum[]; controlledDaysLast7: number; trackedDaysLast7: number; fontScale: number }`

- [ ] **Step 1: Update `SCR-01`, `SCR-04`, and `SCR-05` tests in `app/__tests__/screens.test.tsx`**

Pin:
- `SCR-01`: invalid Rp0 shows Indonesian error `"Masukkan kuota harian lebih dari Rp0."`; presets & `Mulai Pantau Kuota` work identically.
- `SCR-04`: renders `Safe Savings` total & adjustment controls, `SpendingPeakChart` with peak bar `#12271D`, opt-in toggle `"Ingatkan 30 menit sebelum jam rawan boros"` persisting `peak_reminder_enabled: true`, and `SpendingPulseGrid` showing `"X dari Y hari terakhir sesuai kuota"`.
- `SCR-05`: renders 100% Indonesian labels (`"Potong kuota otomatis dari notifikasi terverifikasi"` with `testID="auto-deduct-switch"` default `false`, `"Perbarui Aturan Parser Bank"`, `"Mode Ringkas"`, `"Simpan ke Safe Savings"` / `"Akumulasi"` / `"Tanya Tiap Hari"` rollover pills, plus `Ekspor .frugalcial`, `Pulihkan .frugalcial`, `Saweria`, `Ko-fi`, `GitHub Issues`).

- [ ] **Step 2: Run `SCR-01`, `SCR-04`, `SCR-05` tests to verify they fail**

Run in `.worktrees/v1-mvp`: `npx jest app/__tests__/screens.test.tsx -t "SCR-01|SCR-04|SCR-05"`
Expected: FAIL on updated Indonesian labels & `SpendingPulseGrid`.

- [ ] **Step 3: Implement `onboarding.tsx`, `SpendingPeakChart.tsx`, `SpendingPulseGrid.tsx`, `insights.tsx`, and `settings.tsx`**

- **`onboarding.tsx`:** Sage Canvas `#EDF3E8`, centered `Frugalcial` header badge, single `#FFFFFF` `22dp` card, Forest & Matcha preset pills (`#E4F4D6` active with `#12271D` border), Indonesian validation `"Masukkan kuota harian lebih dari Rp0."`, `#12271D` full-pill CTA `Mulai Pantau Kuota`.
- **`SpendingPeakChart.tsx`:** Peak bar `#12271D`, non-peak bars `#B5E68B`, `8dp` rounded bar tracks on `#E4ECDE`, inline `#E4F4D6` peak-hour insight strip with opt-in Switch `"Ingatkan 30 menit sebelum jam rawan boros"`.
- **`SpendingPulseGrid.tsx`:** 14-day botanical heatmap pill grid using `PULSE_RAMP` (`#EFF2EE`..`#12271D`) + non-punitive `"X dari Y hari terakhir sesuai kuota"` badge.
- **`insights.tsx`:** Header `Analitik`, full-pill period filters (`7 Hari`, `30 Hari`, `Per Jam`), Botanical `Safe Savings` card, `SpendingPeakChart` wired to `settings.peak_reminder_enabled`, `SpendingPulseGrid` wired to `habitSummary`, `paddingBottom: 112`.
- **`settings.tsx`:** Header `Setelan`, grouped `#FFFFFF` `22dp` cards, 100% Indonesian UI copy (preserving `Safe Savings`, `Overbudget`, Android OS labels, and `.frugalcial`/community links), Forest & Matcha pill toggles & switches, `paddingBottom: 112`.

- [ ] **Step 4: Run complete test suite, TypeScript strict check, and Web export**

Run in `.worktrees/v1-mvp`:
```bash
npm test && npm run typecheck && npm run export:web
```
Expected: All Jest suites PASS (including `privacyAndBuildAudit.test.ts` and `androidPlugin.test.ts`), `tsc --noEmit` exits 0, and `expo export --platform web` builds `dist/` cleanly with zero errors.

- [ ] **Step 5: Commit & refresh knowledge graph**

```bash
git add app/onboarding.tsx app/(tabs)/insights.tsx app/(tabs)/settings.tsx src/components/SpendingPeakChart.tsx src/components/SpendingPulseGrid.tsx app/__tests__/screens.test.tsx
git commit -m "feat(ui): complete Botanical redesign for Onboarding, Analitik, and Setelan in full Indonesian"
```
Then run `graphify update .` at repo root if code files were updated on the active branch.
