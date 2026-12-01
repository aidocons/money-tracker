# Money Tracker — App Description & Design

*Status: approved 2026-11-30 · screens approved 2026-12-01 (see `docs/design/`)*

## 1. What this is and why

A mobile-first Progressive Web App (installed to the iPhone home screen) for tracking **spending, income and savings**, built around **savings goals** — e.g. "Car: 30,000 DT" — with a progress bar and a projected date.

The real problem it solves: the owner overspends on **food, dating and "acting rich"** — social, in-the-moment spending — and only notices **at the end of the month**, when it's too late to change anything. The app's job is to make the damage visible **every week**, tie overspending to the goal the owner cares about, and add felt consequences (and rewards) without making logging feel bad.

**Audience:** the owner first (single user, iPhone). Possibly other people later — the design must not block that, but v1 does not build for it.

**Success looks like:**
- Spending gets logged consistently (the app is useless if logging stops).
- Overspending is noticed within the week, not at month end.
- Money actually moves into the savings account and the car goal date gets closer.

## 2. Goals, non-goals, anti-goals

**Goals (v1)**
- Fast manual logging of spends and income (target: ~3 seconds for a spend).
- A weekly spending allowance as the app's spine.
- Goals with progress based on money actually set aside, and a projected completion date.
- An encouragement/punishment system (§4) that's felt but doesn't discourage logging.
- AI-written weekly review and notifications via Gemini, with a tone setting.
- Personal "punishment/motivation" videos when a week goes over budget.
- Works offline; data lives on the phone; export/import backup.

**Non-goals (v1)**
- Bank integration / automatic transaction import (not realistically available for Tunisian banks).
- Multiple users, accounts, cloud sync, sharing or social features.
- Multiple currencies (DT only), languages other than English.
- App Store / native app.
- Investment advice of any kind.

**Anti-goals (would make it a failure even if it works)**
- Logging a spend triggers shame → the user stops logging. Harshness never appears in the logging flow.
- Emergencies get punished → the user hides real spending from the app.
- The app flatters: progress or dates that don't reflect reality.
- Individual transactions or notes leave the phone.

## 3. Core concepts

### 3.1 Money flows
- **Income** — logged manually as it arrives; variable (salary, freelance, bonuses). When income is logged, the app offers "Put some of this toward [main goal]?"
- **Fixed costs** — recurring monthly items (rent, bills, subscriptions) entered once. They do not consume the weekly allowance.
- **Monthly spending budget** — set manually by the user (usually stable, editable at any time). This is the money for everything flexible: eating out, dates, groceries, transport, other.
- **Planned monthly savings** — the amount the user intends to set aside each month (drives the goal's projected date).
- **Spends** — each has amount, category, date, optional note, and an **emergency** flag.

### 3.2 Weekly allowance (the spine)
- Weeks run **Monday–Sunday**.
- Weekly allowance = monthly spending budget spread across the month's days (`budget × 7 / days_in_month`); a week that spans two months is pro-rated by days. *(Builder's call on exact formula; must be predictable and shown to the user.)*
- All spends count against the current week's allowance unless flagged **outside weekly budget** (§3.4).
- **Week closing** *(Claude's call)*: a week closes Sunday 23:59 local time. The app settles it the first time it's opened on/after Monday (leftover sweep prompt, carry-over, overspend tax, streak). Week results are **derived from transactions, never frozen**: editing or late-logging a spend in a past week recalculates its carry-over, tax owed and streak. The overspend video is the one exception — once a week has triggered its video, it doesn't replay or un-play.
- Home screen leads with **"This week: X DT left (of Y)"**.

### 3.4 Fixed costs and outside-budget spends *(Claude's call)*
- Fixed costs are a monthly **template**. Each month the app reminds the user and posts each one as a real transaction when tapped **Paid** (amount editable), so History is complete.
- The Budget screen shows the sum *income (last 3-month average) − fixed costs − spending budget − planned savings* and warns when it's negative.
- When logging a spend, an **outside weekly budget** toggle offers two reasons: **Emergency** (unexpected) or **Bill** (known one-off, e.g. annual fee, repair quote). Neither consumes the allowance or triggers video/roast. Both count toward the abuse check (§4.3).

### 3.3 Savings and goals
- The user keeps savings in a **separate bank account**. The app doesn't touch banks; it records what the user says they moved.
- **Transfer to savings**: "I put 200 DT aside" — assigned to a goal (default: main goal).
- **Withdrawal from savings**: allowed any time, with a required reason and an **emergency / not emergency** choice. Goal progress drops honestly.
- **Reconcile**: user can enter the real savings-account balance; the app records an adjustment so totals match.
- **Multiple goals** allowed; one is **main** (shown on home). Each goal: name, target amount, saved amount, optional image/emoji.
- **Projected date** = remaining amount ÷ savings pace. Pace = average actual monthly savings over the last 3 months, falling back to *planned monthly savings* when there's less history. *(Builder may refine; must be explainable in one sentence on the goal screen.)*
- **Ledger rules** *(Claude's call)*:
  - Every transfer and withdrawal names a goal (default: main goal). There is also an **unassigned** pool; reconcile adjustments land there, and the user can move money from it to goals.
  - **Starting balances** (money already saved on day one) are entered in onboarding per goal; they count toward progress but **not** toward pace, so the projected date isn't flattered.
  - Planned monthly savings is split across goals by user-set percentages (default: 100% main goal). Each goal's pace = transfers to that goal over the last 3 months, falling back to its share of planned savings.
- Spending converts to **goal-days**: X DT ≈ N days of delay at the current pace. This is how overspending and leftovers are expressed ("pushed the car back 4 days", "2 days closer").

## 4. Encouragement & punishment system

### 4.1 Punishments (on by default)
1. **Carry-over**: overspending the week by X DT reduces next week's allowance by X. If X exceeds next week's allowance, the remainder carries further.
2. **Goal date pushed back**: the overspend is shown as goal-days lost.
3. **Overspend video**: each week that goes over budget, one video from the user's set plays, **unskippable**, once per overspent week. It plays on the next return to the home screen after the spend that crossed the line — never inside the logging flow itself. Videos are chosen at random (avoid repeating the last one).
4. **Overspend tax** *(optional, off by default)*: when a week ends over budget, the user owes an extra N% (user-set, e.g. 10–20%) of the overspend to savings. Shown as "owed to savings" until a matching transfer is logged. Honour system.

### 4.2 Rewards
1. **Leftover sweep**: at week's end, unspent allowance → prompt "38 DT left over → move it to savings?" The user does the bank transfer, then taps **Done** (logs a transfer). Unswept leftover does **not** roll into next week. *(Our call: rolling leftovers over would weaken the saving incentive.)*
2. **Milestones** at 10/25/50/75/90/100% of a goal, with a celebration moment and a visual of the goal "filling up".
3. **Streak** of consecutive on-budget weeks.
4. **Planned splurge ("rich night")**: reaching a milestone unlocks a one-time splurge allowance of a user-set amount. Spending it in a week doesn't count as overspending. Intent: you still get the nice dinner, but planned and earned instead of borrowed from the goal.

### 4.3 Emergencies (never punished)
- **Emergency spend**: one-tap flag when logging. Not counted against the weekly allowance; no video, no roast.
- **Mid-month budget raise**: allowed, with a reason.
- **Emergency withdrawal from savings**: progress drops and the date moves honestly, but no penalty. Optional **pay-back plan**: future leftover sweeps refill the gap first, with a visible "paid back X of Y".
- **Abuse check**: if emergencies exceed a threshold (default 4 per month), the weekly review calls it out with facts ("3 'emergencies' this month, two of them restaurants").

## 5. AI messages (Gemini)

- **Weekly review ("roast")**: generated from the week's facts — totals by category, allowance vs spent, overspend, goal-days gained/lost, streak, emergency count, month-to-date comparisons. Harsh-with-facts, not generic insults.
- **Tone setting**: Gentle / Direct / Brutal (default: Direct).
  - **Brutal** is a tough-love "hustle coach" voice, as harsh as the owner asked for: calls the owner broke, a loser with their wallet, mocks "acting rich", contrasts winners stacking money with the owner stacking receipts. Mocking sarcasm throughout, as if the coach is laughing at the owner ("Haha. Who were you trying to impress, the waiter?", fake applause for tiny wins: "Should we throw you a parade?"). Short punchy sentences, always anchored to that week's real numbers (DT spent, category, goal-days lost, repeat offences).
  - Guardrails for every tone: insults target spending behaviour only — never appearance, family, religion, gender or other identity; no slurs; no self-harm or hopelessness themes ("you'll never make it" is out, "you're broke because of this" is in); never mentions emergencies as failures. The prompt must not name or imitate a real public figure.
- Delivered as a **Monday morning push notification** (default 08:00, configurable) covering the closed week — moved from Sunday evening so it reflects the whole week *(Claude's call)* — and shown in full on an in-app **Weekly Review** screen.
- **Never** in the logging flow.
- **Fallback**: if Gemini is unavailable, rate-limited or not configured, use a bundled set of pre-written templates per tone, filled with the same facts. The app must be fully usable with no AI.
- **Privacy**: only aggregated weekly totals per category plus goal-level numbers are sent. Never individual transactions or notes.
- Model choice: a current free-tier Gemini Flash model; builder's call.

## 6. Notifications (iPhone)

Requires iOS 16.4+ with the app added to the home screen, and user permission.

- **Monday weekly review** (AI-written).
- **Mid-week pace warning**: sent on a schedule (default Wednesday evening) if the last synced data shows ≥80% of the week's allowance used.
- **Daily logging reminder** *(optional, default on at 21:00)*: "Log today's spends." Neutral tone. Manual logging is the app's weakest link, so this matters.

Because data lives on the phone, the server only knows what the phone last synced (see §7). Messages are based on that snapshot.

## 7. Architecture

**Everything on Cloudflare (free plan)**, one account:

```
Cloudflare Pages   → serves the React PWA (+ videos)
Cloudflare Worker  → Gemini proxy, Web Push sender, cron schedules
Workers KV         → push subscription + latest weekly summary
```

**App (client)**
- React + TypeScript, Vite.
- Data on device in IndexedDB via Dexie. Source of truth for all transactions.
- Offline + installable via vite-plugin-pwa (Workbox).
- Videos: **up to 5**, shipped in the repo (`public/videos/`), listed in a small manifest; **streamed** when needed, not cached on the phone (owner is always online; keeps the install light and avoids iOS storage limits). If a video fails to load, the overspend screen still shows, with a text punishment message instead, and the week is not marked as having played its video, so it retries next time. Changing the set = replace files and redeploy. **v1 ships with placeholder videos**; the owner adds the real ones later. Each video ≤ 25 MB (Cloudflare Pages file limit); aim for 720p, 5–15 MB, 30–60s.
- Backup: export all data to a JSON file (via iOS share sheet) and import it back.

**Worker (server)**
- Hono on Cloudflare Workers.
- Endpoints: register push subscription; receive the weekly/aggregate summary snapshot (sent by the app whenever data changes and the phone is online); fetch the latest AI review.
- Cron triggers: Monday review, mid-week warning, daily reminder.
- Holds the Gemini API key and VAPID keys as Worker secrets.
- **Auth (single user)**: a shared secret token set once in the app's settings and stored as a Worker secret. To be replaced by real accounts if others join.

**Repo & deploy**
- GitHub repo kept **private**; Cloudflare Pages deploys from it. No secrets committed.
- Video URLs are unlisted but not access-controlled — nothing private in videos.

**Future (not v1)**: accounts + sync via Cloudflare D1; possible Capacitor wrapper for App Store. v1 data model should use stable IDs and timestamps so sync can be added later without migration pain.

## 8. Screens (v1)

- **Home**: this week's allowance left, main goal card (progress, projected date, goal-days gained/lost this week), streak, quick-add button.
- **Add transaction**: amount keypad first, category chips, emergency toggle, optional note; income/spend switch. Optimised for ~3 seconds.
- **History**: transactions by week, editable/deletable.
- **Goals**: list; goal detail with progress, projected date + one-line explanation, transfers/withdrawals history, pay-back plan if any.
- **Savings actions**: transfer, withdraw (reason + emergency), reconcile balance.
- **Weekly Review**: the AI roast + the week's facts; leftover sweep prompt; overspend tax due.
- **Budget**: monthly spending budget, planned monthly savings, fixed costs, categories.
- **Settings**: tone, overspend tax on/off + %, splurge amount, emergency threshold, notification times, Worker token, backup export/import.
- **Onboarding**: install-to-home-screen guidance (iOS), first goal, budget, notification permission.

Approved designs: `docs/design/screens/` (snapshots of the Claude Design canvas). Decisions made during design:
- Home: big "left this week" number with a 7-day bar, main goal card, "Spent per week" bar chart (last 8 weeks vs the weekly limit, over-budget weeks red with "+X"), spends grouped by day, scrollable; + button in the centre of the tab bar (Home, Goals, +, Review, Budget).
- Add transaction: category chips show the 5 most recently used, then "Other ▾", which opens a Categories sheet (all categories sorted by last use + create a new one). Under the amount: a bar and "X% of this week's budget · Y DT left after". Save button is red for a spend, green for income.
- Line icons only (no 3D icons); clean, minimal, one left edge.
- Weekly review Brutal copy: sarcastic, laughing at the owner (see §5).

## 9. Approaches considered

| Option | Trade-off | Decision |
|---|---|---|
| **Hosting A**: static only, no server | Simplest, but no push notifications on iPhone — the end-of-month problem comes back | Rejected |
| **Hosting B**: static + small server for Gemini & push | ~30 min setup, weekly totals leave the phone | **Chosen**, consolidated onto Cloudflare only (Pages + Worker) for one account |
| Hosting C: GitHub Actions cron as sender | Spending data would need to live in the repo | Rejected |
| **Framework A**: React + TS (Vite) | Biggest ecosystem, closest to design tool output, path to Capacitor | **Chosen** |
| Framework B: SvelteKit | Smaller/faster, but smaller ecosystem and designs need translating | Rejected |
| Next.js / no framework | Server-first model fights local-first; vanilla gets painful at this size | Ruled out |
| Videos on public Drive | Unreliable embedding, publicly viewable | Rejected → repo + device cache |

## 10. Decided by the owner vs. left to the builder

**Decided by the owner:** iPhone PWA, single user first; budget drives the date (no fixed deadline); money set aside in a separate account; variable income with a usually-fixed, editable budget; savings withdrawals allowed for emergencies; overspend tax optional; videos every overspent week, shipped from the repo; Gemini with harsh-language option; everything on Cloudflare; React.

**Proposed by Claude (correct anything):** Mon–Sun weeks; carry-over rules; leftovers don't roll over; milestone set; splurge mechanic; emergency abuse threshold; tone default; notification defaults; Worker shared-secret auth; English/DT only.

**Left to the builder:** exact allowance pro-rating formula, pace calculation details, Gemini model and prompt wording, template copy, library choices beyond those named, folder structure.
