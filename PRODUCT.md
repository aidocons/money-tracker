# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(Installable PWA, used primarily from the iPhone home screen, iOS 16.4+. Mobile-first; desktop is not a target.)

## Stack

React + TypeScript (Vite), Dexie/IndexedDB on device, vite-plugin-pwa. Cloudflare Pages hosts the app and the overspend videos; a Cloudflare Worker (Hono) proxies Gemini and sends Web Push. Chosen by the owner. Full detail: `docs/superpowers/specs/2026-11-30-money-tracker-design.md`.

## Users

One person (the owner), Tunisia, paid in DT with variable income. Overspends on food, dating and "acting rich" — social, in-the-moment spending — and normally only notices at the end of the month. Uses the app on an iPhone, mostly in short bursts: logging a spend right after paying, glancing at what's left this week, reading the Monday review. Other users may come later; v1 is single-user.

## Product Purpose

Track spending, income and savings, organised around savings goals (first goal: a car, 30,000 DT). Turn "I find out at month end" into "I see it every week", tie overspending to the goal the owner cares about, and add felt consequences and rewards without making logging feel bad.

Success: spends get logged consistently; overspending is noticed within the week; money actually moves into the savings account and the goal date gets closer.

## Positioning

Not a budgeting ledger — a goal-pace machine with teeth. Every DT is expressed as days gained or lost on the goal. Overspending shrinks next week's allowance, pushes the goal date back, and plays one of the owner's own videos (unskippable). Leftovers sweep into the goal. A Gemini-written weekly roast, harsh with facts, at a tone the owner chooses.

## Operating Context

- Spending is entered by hand (no bank integration in Tunisia). Logging must take ~3 seconds.
- Savings live in a separate bank account; the app records transfers the owner reports, never touches banks.
- Weeks run Monday–Sunday. Monday 08:00 push with the AI weekly review; mid-week pace warning; optional daily logging reminder.
- Emergencies are flagged and never punished; an abuse check calls out frequent "emergencies".
- Always online in practice; videos stream from the server.

## Capabilities and Constraints

- Defined in the approved spec: weekly allowance, carry-over, goal-days, overspend video, optional overspend tax, leftover sweep, milestones, streak, planned splurge ("rich night"), emergency/bill outside-budget spends, savings transfers/withdrawals/reconcile, multiple goals with one main, fixed-cost templates, tone setting (Gentle/Direct/Brutal), JSON backup.
- Currency: DT only. Interface: English; French may come later — leave room for longer labels.
- Harshness never appears in the logging flow.

## Brand Commitments

- Name: **Goalpost** — overspending moves the goalpost (the date), leftovers pull it closer.
- Must not be dense: one number and go.
- Home serves two equal moments: logging right after paying, and "how much can I spend tonight?" before going out.
- Day-to-day voice: **blunt coach** — short, direct, a bit cheeky; celebrates wins, never preachy. Real harshness is reserved for the weekly roast and videos.

## Evidence on Hand

- No real videos yet: v1 uses placeholders (owner will add up to 5).
- No real transaction history yet; designs use plausible sample data, clearly fictional.
- No logo, testimonials or other brand assets exist; none may be invented as real.

## Product Principles

1. **Logging is sacred.** Anything that makes entering a spend slower or more painful is wrong, however motivating it seems.
2. **Facts over insults.** Every consequence is expressed in the owner's own numbers — DT and goal-days.
3. **Honest progress.** Never flatter the goal date; never hide a withdrawal.
4. **Emergencies are safe.** Real emergencies cost progress, not punishment.
5. **Weekly, not monthly.** The week is the unit of attention and consequence.

## Accessibility & Inclusion

No specific needs stated. Baseline: legible at iPhone sizes in bright outdoor light, dark-mode friendly, Dynamic-Type tolerant, reduced-motion respected.
