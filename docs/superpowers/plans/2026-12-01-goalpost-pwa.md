# Goalpost PWA (app, local-first) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the installable Goalpost PWA: every v1 screen, all money logic, and template-based roasts, with all data on the phone and no server.

**Architecture:** A React + TypeScript single-page app built with Vite. Dexie (IndexedDB) is the single source of truth. All money rules live in pure, unit-tested functions under `src/domain/`: weeks, allowance, carry-over, streak, goals, pace and roasts. Screens read through `dexie-react-hooks` and call those functions, never re-implementing rules. Plan 2 adds the Cloudflare Worker (Gemini, Web Push, cron). This plan leaves `src/sync/` as a seam and ships the template roast as the always-available fallback.

**Tech Stack:** Vite 6, React 18, TypeScript 5 (strict), react-router-dom 6, Dexie 4 + dexie-react-hooks, vite-plugin-pwa (Workbox), date-fns 4, Vitest + @testing-library/react + fake-indexeddb, Cloudflare Pages.

**Spec:** `docs/superpowers/specs/2026-11-30-money-tracker-design.md` · Product: `PRODUCT.md` · Designs: `docs/design/screens/*.dc.html` (visual reference, open in a browser).

**Out of this plan (Plan 2, `docs/superpowers/plans/…-goalpost-worker.md`, written after this ships):** Cloudflare Worker, Gemini roast, Web Push, cron notifications, server token, weekly-summary sync.

## Global Constraints

- Currency DT only. Store every amount as an **integer number of millimes** (1 DT = 1000). Display whole DT, except where the user typed decimals (then up to 3).
- Weeks run **Monday 00:00 to Sunday 23:59, local time**.
- Weekly allowance = monthly budget × 7 / days_in_month, pro-rated per day when a week spans two months.
- Week results are **derived from transactions, never stored**. Exception: `videoPlayed` per week is stored and never reset.
- Spends flagged **outside weekly budget** (reason `emergency` | `bill`) never count against the allowance and never trigger a video or roast.
- Leftover does **not** roll over. Overspend carries into the next week's allowance, and any remainder carries further.
- Milestones: 10, 25, 50, 75, 90, 100 %.
- Emergency abuse threshold default: 4 per calendar month (outside-budget spends of either reason).
- Starting balances count toward goal progress but **not** toward pace.
- Pace = average monthly transfers to the goal over the last 3 full months. Fall back to the goal's share of planned savings when there is less than one full month of history.
- **Harsh copy never appears in the logging flow** (Add transaction screen, categories sheet).
- Tones: `gentle` | `direct` | `brutal`, default `direct`. Brutal guardrails (spec §5): attack spending only, no identity insults, no slurs, no hopelessness, never mock emergencies, never name a real person.
- Visual: follow `docs/design/README.md`. Inter (self-hosted via `@fontsource/inter`), tabular numerals, line icons only (inline SVG, 2px stroke), spend red `#DC2626`, income/savings green `#047857`, accent `#10B981`.
- Videos: `public/videos/manifest.json` lists up to 5 files, which are streamed and not precached. v1 ships 2 short placeholder MP4s.
- No secrets in the repo. Stable ids (`crypto.randomUUID()`) plus `createdAt`/`updatedAt` on every record (needed for future sync).

## Review Focus

1. **A spend at Sunday 23:59 or Monday 00:00**: it must land in the correct week, including across a month boundary (Task 3 test `weekOf boundaries`).
2. **Editing a past week after its video played**: totals recompute, but the video neither replays nor un-plays (Task 4 test `editing past week keeps videoPlayed`).
3. **An overspend bigger than next week's allowance**: the allowance shows 0, not a negative number, and the rest carries further (Task 4 test `carry-over cascades`).
4. **Keypad edge input** ("0", ".", "12.", "12.505", 7+ digits): there are no float errors, Save is disabled at 0, and at most 3 decimals and 6 integer digits are allowed (Task 7 test `amount input rules`).
5. **First launch with no history, or a pace of 0**: the projected date shows "—" with "Add savings to see a date", never "Invalid Date" or Infinity (Task 5 test `no pace gives null date`).

---

## File Structure

```
src/
  main.tsx, App.tsx              router + tab shell
  styles/tokens.css, global.css  colours, type, radii from docs/design/README.md
  ui/                            Icon.tsx (line icon set), Card.tsx, Chip.tsx, Sheet.tsx, Switch.tsx, BigNumber.tsx, TabBar.tsx
  db/schema.ts                   Dexie db + record types
  db/repo.ts                     typed write helpers (addTransaction, updateTransaction, …)
  domain/money.ts                millimes <-> DT parse/format
  domain/weeks.ts                week boundaries, allowance
  domain/weekResults.ts          per-week spent / carry / leftover / tax / streak
  domain/goals.ts                saved, pace, projected date, goal-days, milestones
  domain/categories.ts           recency ordering
  domain/roast.ts                template roasts per tone
  domain/videos.ts               which week needs a video, pick a video
  domain/backup.ts               export/import validation
  screens/                       Home, AddTransaction, History, Goals, GoalDetail, SavingsAction, Review, Overspend, Budget, Settings, Onboarding
  sync/README.md                 seam for Plan 2 (no code)
public/videos/                   manifest.json + placeholders
tests/                           mirrors src/domain and screens
```

---

### Task 1: Scaffold, design tokens and tab shell

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/styles/tokens.css`, `src/styles/global.css`, `src/ui/Icon.tsx`, `src/ui/TabBar.tsx`, `src/ui/Card.tsx`, `src/ui/Chip.tsx`, `src/ui/Switch.tsx`, `src/ui/Sheet.tsx`, `src/ui/BigNumber.tsx`, `vitest.config.ts`, `tests/setup.ts`
- Test: `tests/App.test.tsx`

**Interfaces:**
- Produces: routes `/` Home, `/add` AddTransaction, `/history`, `/goals`, `/goals/:id`, `/goals/:id/:action` (`add|withdraw|reconcile`), `/review/:weekStart?`, `/overspend/:weekStart`, `/budget`, `/settings`, `/onboarding`. `<TabBar active="home|goals|review|budget" />` with the centre + linking to `/add`. `<Icon name="home|goals|review|budget|plus|back|search|edit|gear|car|alert|check|close|chevron-down|delete" />`. `Sheet({open, onClose, title, children})`.

- [ ] **Step 1:** Scaffold with `npm create vite@latest . -- --template react-ts`. Add the dependencies named in Tech Stack plus `@fontsource/inter`. Configure `vite-plugin-pwa` with `registerType: 'autoUpdate'`, the manifest (name "Goalpost", short_name "Goalpost", display `standalone`, theme `#F4F5F7`, background `#F4F5F7`, 192/512 icons and a 180 apple-touch-icon), and `globIgnores: ['videos/**']`.
- [ ] **Step 2:** Write `tokens.css` as CSS variables taken from `docs/design/README.md`: `--page #F4F5F7, --card #FFF, --ink #111827, --muted #6B7280, --faint #9CA3AF, --rule #F0F1F3, --line #E5E7EB, --accent #10B981, --accent-text #047857, --accent-soft #ECFDF5, --spend #DC2626, --loss-text #B42318, --loss-soft #FEE4E2, --amber #B45309, --radius-card 24px, --shadow-card 0 2px 8px rgba(17,24,39,.05)`. Also set `font-variant-numeric: tabular-nums` on body, `::selection` with the accent soft colour, and `viewport-fit=cover` with safe-area padding.
- [ ] **Step 3: Write the failing test** `tests/App.test.tsx`: `renders tab bar with Home, Goals, Review, Budget and a "Log a spend" link to /add`. Assert with `getByRole('link', {name: 'Log a spend'})` and `toHaveAttribute('href', '/add')`.
- [ ] **Step 4:** Run `npx vitest run tests/App.test.tsx`. Expected: FAIL.
- [ ] **Step 5:** Implement `App.tsx` routes (placeholder screen components that render their title) and `TabBar`. Copy the markup and styles from `docs/design/screens/Main.dc.html` `<nav>`.
- [ ] **Step 6:** Run `npx vitest run`, then `npm run build`. Expected: PASS, and the build emits `sw.js`.
- [ ] **Step 7:** Commit: `feat: scaffold Goalpost PWA shell and design tokens`.

### Task 2: Data model (Dexie)

**Files:**
- Create: `src/db/schema.ts`, `src/db/repo.ts`, `src/domain/money.ts`
- Test: `tests/db/repo.test.ts`, `tests/domain/money.test.ts`

**Interfaces:**
- Produces (types in `schema.ts`):
  - `Transaction { id; kind: 'spend'|'income'; amount: number /*millimes*/; categoryId: string; at: string /*ISO local datetime*/; note?: string; outside?: 'emergency'|'bill'; splurge?: boolean; fixedCostId?: string; createdAt; updatedAt }`
  - `SavingsEntry { id; goalId: string|null /*null = unassigned*/; type: 'start'|'transfer'|'withdrawal'|'adjust'|'sweep'|'tax'; amount: number /*signed millimes*/; at: string; reason?: string; emergency?: boolean; weekStart?: string; createdAt; updatedAt }`
  - `Goal { id; name; target: number; isMain: boolean; savingsShare: number /*0-100*/; createdAt; updatedAt; archivedAt?: string }`
  - `Category { id; name; kind: 'spend'|'income'; lastUsedAt?: string; createdAt; updatedAt }`
  - `FixedCost { id; name; amount: number; dueDay: number /*1-31*/; createdAt; updatedAt }`
  - `BudgetChange { id; monthlyBudget: number; effectiveFrom: string /*YYYY-MM-DD*/; reason?: string; createdAt }`
  - `Settings { id: 'settings'; plannedMonthlySavings: number; tone: 'gentle'|'direct'|'brutal'; overspendTax: { on: boolean; percent: number }; splurgeAmount: number; emergencyLimit: number; notify: { reviewTime: '08:00'; midweek: 'Wed 19:00'; dailyReminder: boolean; dailyTime: '21:00' }; onboarded: boolean }`
  - `WeekMeta { weekStart: string /*YYYY-MM-DD Monday*/; videoPlayed: boolean; lastVideo?: string; settledAt?: string }`
  - `db` (Dexie) tables: `transactions (id, at, kind, categoryId)`, `savings (id, goalId, at, type)`, `goals (id)`, `categories (id, kind, lastUsedAt)`, `fixedCosts (id)`, `budgetChanges (id, effectiveFrom)`, `settings (id)`, `weekMeta (weekStart)`.
  - `repo.addTransaction(t: Omit<Transaction,'id'|'createdAt'|'updatedAt'>): Promise<string>` (also bumps the category's `lastUsedAt`), `repo.updateTransaction(id, patch)`, `repo.deleteTransaction(id)`, `repo.addSavings(e)`, `repo.addCategory(name, kind): Promise<string>`, `repo.getSettings(): Promise<Settings>` (creates defaults on first call), `repo.seedDefaults()`.
  - `money.parseDT(input: string): number | null` → millimes; `money.formatDT(m: number, opts?: {sign?: boolean}): string`, e.g. `"−14 DT"`, `"+600 DT"`, `"12,300 DT"`.
- Defaults: settings `plannedMonthlySavings 600000`, tone `direct`, tax `{on:false, percent:15}`, splurge `80000`, emergencyLimit `4`, dailyReminder `true`. Spend categories: Eating out, Dates, Groceries, Transport, Going out, Other. Income categories: Salary, Freelance, Bonus, Other.

- [ ] **Step 1: Write the failing tests:** `parseDT("14")===14000`, `parseDT("12.5")===12500`, `parseDT(".")===null`, `parseDT("0")===0`, `formatDT(-14000,{sign:true})==="−14 DT"` (U+2212 minus), `formatDT(12300000)==="12,300 DT"`. Also `addTransaction bumps category lastUsedAt` and `getSettings creates defaults once` (with `fake-indexeddb/auto` in `tests/setup.ts`).
- [ ] **Step 2:** Run `npx vitest run tests/db tests/domain/money.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `schema.ts`, `repo.ts` and `money.ts` per the Interfaces above.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add Dexie data model and money helpers`.

### Task 3: Weeks and allowance

**Files:**
- Create: `src/domain/weeks.ts`
- Test: `tests/domain/weeks.test.ts`

**Interfaces:**
- Consumes: `BudgetChange`.
- Produces: `weekStartOf(at: string | Date): string` (Monday, YYYY-MM-DD), `weekDays(weekStart): string[]` (7 dates), `budgetOn(date: string, changes: BudgetChange[]): number` (latest `effectiveFrom <= date`, else 0), `baseAllowance(weekStart, changes): number` (millimes, sum over the 7 days of `budgetOn(day) / daysInMonth(day)`, rounded to the nearest millime).

- [ ] **Step 1: Write the failing tests:**
  - `weekOf boundaries`: `weekStartOf('2026-11-29T23:59')==='2026-11-23'`, `weekStartOf('2026-11-30T00:00')==='2026-11-30'`, `weekStartOf('2026-12-06T23:59')==='2026-11-30'`.
  - `allowance in one month`: budget 520000 from 2026-11-01 → `baseAllowance('2026-11-16')===121333`.
  - `allowance across months`: same budget → `baseAllowance('2026-11-30')` = 520000/30 + 6×520000/31 = `117978`.
  - `budget raise mid-week uses per-day value`: a change to 620000 effective 2026-11-19 → `baseAllowance('2026-11-16')` = 3×17333.33 + 4×20666.67 = `134667`.
- [ ] **Step 2:** Run `npx vitest run tests/domain/weeks.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement using date-fns (`startOfISOWeek`, `getDaysInMonth`). Treat all dates as local wall-clock time and never convert to UTC.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: week boundaries and pro-rated weekly allowance`.

### Task 4: Week results engine (carry-over, leftover, tax, streak, splurge)

**Files:**
- Create: `src/domain/weekResults.ts`
- Test: `tests/domain/weekResults.test.ts`

**Interfaces:**
- Consumes: `weekStartOf`, `baseAllowance`, `Transaction`, `SavingsEntry`, `Settings`, `WeekMeta`.
- Produces:
  - `WeekResult { weekStart; base: number; carryIn: number /*>=0 debt from previous weeks*/; allowance: number /*max(0, base - carryIn)*/; spent: number /*counted spends only*/; splurgeUsed: number; left: number /*allowance - spent, may be negative*/; over: number /*max(0,-left)*/; leftover: number /*max(0,left) for closed weeks*/; carryOut: number; taxOwed: number; swept: number; closed: boolean; videoPlayed: boolean; byCategory: {categoryId: string; amount: number}[]; outsideCount: number }`
  - `computeWeeks(input: { transactions; savings; budgetChanges; settings; weekMeta; firstWeek: string; today: string }): WeekResult[]` (oldest → newest, through the current week)
  - `streak(results: WeekResult[]): number` (consecutive closed weeks with `over === 0`, counting back from the most recent closed week)
- Rules: `carryOut = over + max(0, carryIn - base)`. A spend with `splurge: true` counts up to `settings.splurgeAmount` as `splurgeUsed` and not as spent; the excess counts as spent. `taxOwed = round(over × percent/100)` when tax is on and the week is closed, minus any `type:'tax'` savings entries with that `weekStart`. `swept` = sum of `type:'sweep'` entries for that `weekStart`. `closed = weekStart < weekStartOf(today)`.

- [ ] **Step 1: Write the failing tests** (budget 520000 from 2026-10-01; Nov weeks base 121333):
  - `under budget week leaves leftover`: spends 112000 → `left 9333, leftover 9333, carryOut 0`.
  - `over budget carries into next week`: week A spent 166000 → `over 44667`; week B `carryIn 44667, allowance 76666`.
  - `carry-over cascades`: week A spent 400000 → week B `allowance 0`, `carryOut` from B = 278667 − 121333 + B's own over.
  - `outside spends are ignored`: a 300000 emergency spend leaves `spent` unchanged and gives `outsideCount 1`.
  - `editing past week keeps videoPlayed`: `weekMeta` has `videoPlayed: true` for week A; after the week A spend changes to an under-budget amount, `results[A].videoPlayed === true` and `over === 0`.
  - `splurge absorbs up to splurgeAmount`: a 100000 splurge spend with splurgeAmount 80000 → `splurgeUsed 80000`, spent +20000.
  - `tax only when on and closed`.
  - `streak counts consecutive under weeks`: [over, under, under, under, current] → 3.
- [ ] **Step 2:** Run `npx vitest run tests/domain/weekResults.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `computeWeeks` as one forward pass over the weeks from `firstWeek` (the earliest transaction's or the onboarding date's Monday) to the current week.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: derived week results with carry-over, tax, splurge and streak`.

### Task 5: Goals, pace, projected date, goal-days, milestones, categories order

**Files:**
- Create: `src/domain/goals.ts`, `src/domain/categories.ts`
- Test: `tests/domain/goals.test.ts`, `tests/domain/categories.test.ts`

**Interfaces:**
- Produces:
  - `goalSaved(goalId, savings): number` (sum of all entry amounts for the goal)
  - `goalPace(goal, savings, settings, today): number` (millimes per month)
  - `projectedDate(goal, saved, pace, today): string | null` (YYYY-MM; null when pace ≤ 0)
  - `goalDays(amount: number, pace: number): number` (`round(amount / (pace/30))`; 0 when pace ≤ 0)
  - `milestones(saved, target): {pct: 10|25|50|75|90|100; reached: boolean}[]`, `nextMilestone(saved, target): number | null`
  - `paybackRemaining(goalId, savings): number` (emergency withdrawals not yet refilled by later sweeps)
  - `orderByRecency(cats: Category[]): Category[]` (`lastUsedAt` desc, never-used last in creation order)
  - `splurgesAvailable(goals: Goal[], transactions: Transaction[]): number` (count of celebrated milestones across goals − count of spends with `splurge: true`, floor 0; `Goal.celebrated` arrives in Task 9, so treat a missing field as `[]`)
- Pace rule: the average of `transfer|sweep|tax` entries (positive amounts only) for the goal over the last 3 full calendar months that have any data. Excludes `start` and `adjust`. Withdrawals do not reduce pace. With fewer than 1 full month of data: `settings.plannedMonthlySavings × goal.savingsShare / 100`.

- [ ] **Step 1: Write the failing tests:**
  - `start balance counts toward saved, not pace`.
  - `pace averages last 3 full months`: transfers of 600000, 600000 and 660000 in Aug, Sep and Oct, today 2026-11-15 → 620000.
  - `pace falls back to planned share`.
  - `projected date`: target 30000000, saved 12300000, pace 620000 → months = ceil(17700000/620000) = 29 → from 2026-11 → `'2029-04'`. (The design shows sample data; the test pins the formula.)
  - `no pace gives null date`: pace 0 → `projectedDate === null`, `goalDays(46000, 0) === 0`.
  - `goal-days`: `goalDays(46000, 620000) === 2`.
  - `milestones reached at 41%`: 10 and 25 reached; next is 50.
  - `orderByRecency puts the latest used first and new categories after used ones`.
  - `splurgesAvailable`: 2 celebrated milestones and 1 splurge spend → 1.
- [ ] **Step 2:** Run `npx vitest run tests/domain/goals.test.ts tests/domain/categories.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement per the Interfaces above.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: goal pace, projected date, goal-days, milestones, category recency`.

### Task 6: Home screen

**Files:**
- Create: `src/screens/Home.tsx`, `src/screens/home/WeekChart.tsx`, `src/hooks/useWeeks.ts`
- Test: `tests/screens/Home.test.tsx`

**Interfaces:**
- Consumes: `computeWeeks`, `goalSaved`, `goalPace`, `projectedDate`, `goalDays`, `streak`.
- Produces: `useWeeks(): { results: WeekResult[]; current: WeekResult; loading: boolean }` (a live query over all tables).

Layout = `docs/design/screens/Main.dc.html`. Top to bottom:
- "Left this week", BigNumber `left` / allowance, 7-segment day bar (elapsed days filled), and one line: `On track · {per-day} DT a day till Sunday` while `left/remaining days ≥ 0`, otherwise `{over} DT over`.
- The main goal card links to `/goals/:id`: %, bar, `saved / target DT`, projected `MMM yyyy`, and the current week's goal-days delta (`+Nd` in loss red if over, `−Nd` in accent text if leftover so far).
- `WeekChart`: the last 8 weeks, bars ≤ 20px wide with 4px top radius, a limit hairline at the current week's allowance, over weeks `#E5484D` with a `+X` label, the current week `#A7F3D0`, and a `title` tooltip per bar.
- Spends grouped by day (Today, Yesterday, then date), each group with a total, and a "See all spends" link to `/history`.
- Empty states: no goal → a card "Set your first goal" linking to `/onboarding`; no spends → "Nothing logged today."

- [ ] **Step 1: Write the failing tests:** seeded db (budget 520000, spends 82000 this week) → shows "38"; an over-budget current week shows "DT over" and no negative BigNumber; with no goals it shows "Set your first goal".
- [ ] **Step 2:** Run `npx vitest run tests/screens/Home.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: home screen with week, goal card, weekly chart and day list`.

### Task 7: Add transaction (+ categories sheet)

**Files:**
- Create: `src/screens/AddTransaction.tsx`, `src/screens/add/Keypad.tsx`, `src/screens/add/CategorySheet.tsx`, `src/domain/amountInput.ts`
- Test: `tests/domain/amountInput.test.ts`, `tests/screens/AddTransaction.test.tsx`

**Interfaces:**
- Produces: `pressKey(current: string, key: '0'-'9'|'.'|'back'): string`.
- Consumes: `repo.addTransaction`, `repo.addCategory`, `orderByRecency`, `useWeeks`.

Behaviour (design: `QuickAdd.dc.html`):
- Spend/Income segmented control. Amount starts at "0".
- The chips show the top 5 by recency, then "Other ▾" (or the selected category's name when it is not in the top 5), which opens `CategorySheet`: a "New category" field with Add (disabled when blank or a case-insensitive duplicate), then all categories with relative last-used times.
- The outside-budget switch reveals Emergency/Bill. Optional note.
- For a counted spend: a bar with the grey already-spent part and the red part for this spend, and the copy `{pct}% of this week's budget · {n} DT left after` or `· {n} DT over`. Otherwise a plain line: "Won't touch your weekly money" (outside) or "Logged as income".
- "Use rich night" switch, shown only while an unlocked splurge is unused.
- Save: red `#DC2626` for a spend, `#047857` for income, grey and disabled at 0. Label `Save {amount} DT` or `Add {amount} DT`. After saving income, a sheet asks "Put some of this toward {main goal}?" with amount buttons 10%/25%/Custom/Not now; a choice creates a `transfer` entry. After saving, navigate to `/`.
- No roast, video or red warning copy on this screen (Global Constraints).

- [ ] **Step 1: Write the failing tests:**
  - `amount input rules`: `pressKey('0','0')==='0'`, `pressKey('0','5')==='5'`, `pressKey('12','.')==='12.'`, `pressKey('12.',  '.')==='12.'`, `pressKey('12.505','1')==='12.505'`, `pressKey('999999','1')==='999999'`, `pressKey('7','back')==='0'`.
  - Screen: `save is disabled at 0`; `logging 14 DT to Eating out saves 14000 millimes and returns home`; `adding a new category selects it and puts it first`; `outside spend hides the budget bar`.
- [ ] **Step 2:** Run `npx vitest run tests/domain/amountInput.test.ts tests/screens/AddTransaction.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: fast add-transaction screen with recency categories`.

### Task 8: History (filter, edit, delete)

**Files:**
- Create: `src/screens/History.tsx`, `src/screens/EditTransaction.tsx` (reuses the AddTransaction form in edit mode via the `?edit=:id` query)
- Test: `tests/screens/History.test.tsx`

Behaviour (`History.dc.html`): filter tabs All/Spends/Income/Savings (Savings lists `SavingsEntry` rows). Grouped by week with `spent / allowance DT`. Emergency and Bill tags. Tapping a row opens edit; edit has Delete with a confirm sheet. A search icon filters by note or category name.

- [ ] **Step 1: Write the failing tests:** `filters to income only`; `editing an amount updates the week total`; `delete asks for confirmation then removes`.
- [ ] **Step 2:** Run `npx vitest run tests/screens/History.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: history with filters, edit and delete`.

### Task 9: Goals list, goal detail and savings actions

**Files:**
- Create: `src/screens/Goals.tsx`, `src/screens/GoalDetail.tsx`, `src/screens/SavingsAction.tsx`, `src/screens/goal/SavedChart.tsx`
- Test: `tests/screens/GoalDetail.test.tsx`, `tests/screens/SavingsAction.test.tsx`

Behaviour (`Goal.dc.html`):
- Goals list: each goal with % and date, a "Make main" action, and "New goal".
- Detail: BigNumber saved / target with milestone ticks, then "{pct}% · next milestone {n}%" and "{remaining} to go".
- "You get there" card with `MMM yyyy`, the week delta, and the one-sentence explanation `At your pace of about {pace} DT a month, based on the last 3 months.` (or `…based on your planned savings.` when using the fallback). Null date → "—" and "Add savings to see a date".
- SavedChart: cumulative saved by month for the last 6 months, a 2px accent line with a 10% area, the end value labelled, and withdrawal months marked with a red dot and "−X".
- Add savings / Withdraw buttons and a history list.
- `/goals/:id/withdraw` requires a reason and the emergency choice. Emergency withdrawals offer "Pay it back from leftovers" (stored as a flag on the entry). Detail shows `Paid back X of Y` while `paybackRemaining > 0`.
- `/reconcile` takes the real account balance and writes an `adjust` entry to the unassigned pool for the difference. A "Move from unassigned" action exists when that pool is above 0.
- When a save crosses a milestone, show a celebration sheet "{pct}% of {goal}. Rich night unlocked: {splurge} DT" (no confetti asset, just a large check icon).

- [ ] **Step 1: Write the failing tests:** `withdraw requires a reason`; `emergency withdrawal lowers saved and shows payback`; `reconcile writes the difference as adjust to unassigned`; `crossing 50% shows the milestone sheet once`.
- [ ] **Step 2:** Run `npx vitest run tests/screens/GoalDetail.test.tsx tests/screens/SavingsAction.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement. Milestone "shown once" is stored as `Goal.celebrated: number[]`. Add that field to the `Goal` type in `schema.ts` as a Dexie schema version 2 migration, defaulting to `[]`.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: goals, goal detail, savings actions and milestones`.

### Task 10: Budget screen and fixed costs

**Files:**
- Create: `src/screens/Budget.tsx`, `src/screens/budget/FixedCostSheet.tsx`, `src/domain/budgetCheck.ts`
- Test: `tests/domain/budgetCheck.test.ts`, `tests/screens/Budget.test.tsx`

**Interfaces:**
- Produces: `budgetCheck({avgIncome, fixed, budget, savings}): {unassigned: number; ok: boolean}`, `avgIncome3m(transactions, today): number`.

Behaviour (`Budget.dc.html`):
- BigNumber monthly budget with Edit. Edit takes the new amount and an optional reason and writes a `BudgetChange` effective today.
- "About {weekly} DT a week".
- The "Where {income} DT goes" split bar with a legend, plus `It adds up. {n} DT unassigned.` or, when negative, `{n} DT short. Something has to give.` in loss red.
- Planned savings and per-goal split (shares must total 100, validated).
- Fixed costs with a status: `Paid · {date}` when a transaction with that `fixedCostId` exists this month, `Due in N days` (amber, ≤ 5 days), or `Due {d MMM}`. Tapping an unpaid cost → "Mark paid" creates a spend transaction with `outside: 'bill'` and `fixedCostId`.
- A Categories link to a list where categories can be renamed or deleted (deleting reassigns their transactions to Other).

- [ ] **Step 1: Write the failing tests:** `budgetCheck(1850000,585000,520000,600000) → unassigned 145000 ok true`; `negative shows short message`; `mark paid creates a bill spend outside the weekly budget`.
- [ ] **Step 2:** Run `npx vitest run tests/domain/budgetCheck.test.ts tests/screens/Budget.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: budget screen, fixed costs and categories management`.

### Task 11: Template roasts and the weekly review / settle flow

**Files:**
- Create: `src/domain/roast.ts`, `src/screens/Review.tsx`
- Test: `tests/domain/roast.test.ts`, `tests/screens/Review.test.tsx`

**Interfaces:**
- Produces: `RoastFacts { weekLabel; spent; allowance; over; leftover; topCategory: {name; amount}; goalName; goalDays: number /*+ later, − sooner*/; streak; overWeeksThisMonth; emergenciesThisMonth; emergencyLimit; }`, `buildFacts(result: WeekResult, …): RoastFacts`, `templateRoast(facts: RoastFacts, tone: Tone, seed: number): string`.
- Produces for Plan 2: `RoastFacts` is exactly the payload the Worker will send to Gemini.

Behaviour (`Review.dc.html`):
- `/review` shows the most recent closed week (or `/review/:weekStart`).
- Header `Week {n} review`, date range and tone chip. A verdict icon in a tinted square (alert or check), `{over} DT over` in loss red or `{leftover} DT saved` in accent text, and `{spent} of {allowance} DT spent`.
- The roast card, then "Where it went" (top 4 categories as bars: ink colour when over, accent when under). "What it means" rows: next week's budget, the goal date ±days and the streak.
- Abuse line when `emergenciesThisMonth > emergencyLimit`, e.g. `{n} "emergencies" this month.`
- **Settle actions** for a closed week: leftover → button `Move {leftover} DT to {goal}` (creates a `sweep` entry for that `weekStart`, refilling payback first). Tax owed → `Pay {tax} DT overspend tax` (creates a `tax` entry). Over → `Got it`.
- On first open on/after Monday, Home redirects once to `/review/:lastClosedWeek` if it has an unswept leftover or unpaid tax (tracked with `WeekMeta.settledAt`).
- Templates: at least 4 variants each for over/under × gentle/direct/brutal, chosen with `seed` = weekStart day number. The brutal copy follows the voice in the design (`Haha. … Winners stack money. You're stacking receipts.` / `Wow, {leftover} whole DT saved. Should we throw you a parade?`) and the guardrails in Global Constraints.

- [ ] **Step 1: Write the failing tests:**
  - `brutal over roast mentions the real numbers`: contains `facts.over` and `topCategory.name`.
  - `no template mentions emergencies as failure`: for every tone and outcome with `emergenciesThisMonth = 2` (under the limit), the text does not match `/emergenc/i`.
  - `guardrail words never appear`: across all templates, none match `/never make it|worthless|stupid|ugly|kill/i`.
  - Screen: `sweep creates a sweep entry and hides the button`; `tax button appears only when tax is on and owed`.
- [ ] **Step 2:** Run `npx vitest run tests/domain/roast.test.ts tests/screens/Review.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: weekly review with template roasts and settle actions`.

### Task 12: Overspend video moment

**Files:**
- Create: `src/domain/videos.ts`, `src/screens/Overspend.tsx`, `public/videos/manifest.json`, `public/videos/placeholder-1.mp4`, `public/videos/placeholder-2.mp4`
- Test: `tests/domain/videos.test.ts`, `tests/screens/Overspend.test.tsx`

**Interfaces:**
- Produces: `weekNeedingVideo(results: WeekResult[]): string | null` (the newest week, current or closed, with `over > 0 && !videoPlayed`), `pickVideo(manifest: string[], last?: string, rand = Math.random): string` (never equals `last` when the manifest has more than one entry).

Behaviour (`Overspend.dc.html`):
- Home checks `weekNeedingVideo` on mount and navigates to `/overspend/:weekStart`. The add screen never navigates there directly; the redirect happens on the next Home render.
- Full-screen `<video playsInline autoPlay muted={false}>` with no controls. If iOS blocks autoplay, show a single "Play" overlay button, which must still lead to the full video.
- Top progress bar from `timeupdate`, an "Over budget" pill, and `Can't skip · 0:{ss}` remaining.
- Bottom: `{over} DT over` and `Week {n} · {goal} just moved {d} days away`.
- The button stays disabled ("Watch it. {s}s") until `ended`, then becomes "I get it", which sets `WeekMeta.videoPlayed = true`, `lastVideo`, and returns home.
- On `error` or a 10 s stall: show the fallback text (brutal-voice line, e.g. "Haha. Over budget again. The video didn't even load and you still managed to lose."), run a 15 s countdown, then "I get it" returns home **without** setting `videoPlayed`, so it retries next time.
- Placeholder MP4s: 10 s, 720×1280, generated with `ffmpeg -f lavfi -i color=c=0x1A1A1D:s=720x1280:d=10 -vf "drawtext=text='Placeholder video':fontcolor=0x6B6B70:fontsize=40:x=(w-tw)/2:y=(h-th)/2" -c:v libx264 -pix_fmt yuv420p public/videos/placeholder-1.mp4` (and -2 with different text).

- [ ] **Step 1: Write the failing tests:** `weekNeedingVideo ignores played weeks`; `pickVideo avoids repeating last`; screen: `button disabled until ended event`; `error shows fallback and does not mark played`.
- [ ] **Step 2:** Run `npx vitest run tests/domain/videos.test.ts tests/screens/Overspend.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement and generate the placeholders.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: unskippable overspend video with fallback`.

### Task 13: Settings, backup, onboarding

**Files:**
- Create: `src/screens/Settings.tsx`, `src/domain/backup.ts`, `src/screens/Onboarding.tsx`
- Test: `tests/domain/backup.test.ts`, `tests/screens/Onboarding.test.tsx`

**Interfaces:**
- Produces: `exportBackup(): Promise<Blob>` (`{app:'goalpost', version:1, exportedAt, tables:{…}}`), `parseBackup(text: string): {ok: true; data} | {ok: false; error: string}`, `importBackup(data): Promise<void>` (a single Dexie transaction that clears and rewrites all tables).

Behaviour:
- Settings (`Settings.dc.html`), grouped:
  - Coach: tone segmented control, overspend tax switch + % (5–50), rich night amount, emergency limit.
  - Notifications: rows shown but disabled, labelled "Available after server setup" (Plan 2).
  - Data: Export uses `navigator.share({files})` when available, else a download. Import uses a file input and asks for confirmation first ("Replace everything on this phone?").
  - The privacy line.
- Onboarding, 4 steps:
  1. Install guidance: if not `display-mode: standalone` on iOS, show "Tap Share → Add to Home Screen" with a line illustration. Skippable.
  2. Goal (`Onboarding.dc.html`): name, target, already saved (writes a `start` entry).
  3. Budget: monthly spending budget and planned monthly savings.
  4. Done: "Notifications come later" plus Start, which sets `settings.onboarded = true`.
- `App` redirects to `/onboarding` while `onboarded` is false.

- [ ] **Step 1: Write the failing tests:** `parseBackup rejects invalid JSON and wrong app without touching data`; `export then import round-trips all tables`; `onboarding writes goal, start balance, budget change, and sets onboarded`.
- [ ] **Step 2:** Run `npx vitest run tests/domain/backup.test.ts tests/screens/Onboarding.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: settings, JSON backup, onboarding`.

### Task 14: Deploy to Cloudflare Pages and verify on iPhone

**Files:**
- Create: `public/_headers` (`/videos/*  Cache-Control: public, max-age=86400`; `/sw.js  Cache-Control: no-cache`), `docs/deploy.md`
- Modify: `README.md` (what it is, `npm run dev`, `npm test`, deploy steps)

- [ ] **Step 1:** Run `npm test && npm run build`. Expected: all tests pass, and `dist/` contains `index.html`, `sw.js`, `manifest.webmanifest` and `videos/manifest.json`.
- [ ] **Step 2:** Run `npx vite preview`, then open the app in the browser pane at 390×844. Check each screen against `docs/design/screens/*.dc.html` and fix visual drift.
- [ ] **Step 3:** Write `docs/deploy.md`: create the Pages project from the private GitHub repo, with build command `npm run build`, output `dist`, and Node 20. The owner does this in the Cloudflare dashboard; no tokens go in the repo.
- [ ] **Step 4:** After the owner deploys, test on the iPhone: Add to Home Screen, launch it offline (airplane mode) and check that Home loads; log a spend; confirm the overspend video streams when online.
- [ ] **Step 5:** Commit: `chore: Cloudflare Pages deploy config and docs`.
