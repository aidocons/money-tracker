import { describe, it, expect } from 'vitest'
import { computeWeeks, streak, type WeekResult } from '../../src/domain/weekResults'
import type { BudgetChange, SavingsEntry, Settings, Transaction, WeekMeta } from '../../src/db/schema'

const A = '2026-11-02'
const B = '2026-11-09'
const C = '2026-11-16'
const TODAY = '2026-11-18'

const budget: BudgetChange = {
  id: 'b1',
  monthlyBudget: 520000,
  effectiveFrom: '2026-10-01',
  createdAt: '2026-10-01T00:00:00',
}

const settings = (over: Partial<Settings> = {}): Settings => ({
  id: 'settings',
  plannedMonthlySavings: 0,
  tone: 'direct',
  overspendTax: { on: false, percent: 10 },
  splurgeAmount: 80000,
  emergencyLimit: 4,
  notify: { reviewTime: '08:00', midweek: 'Wed 19:00', dailyReminder: false, dailyTime: '21:00' },
  onboarded: true,
  ...over,
})

let n = 0
const spend = (at: string, amount: number, extra: Partial<Transaction> = {}): Transaction => ({
  id: `t${n++}`,
  kind: 'spend',
  amount,
  categoryId: 'food',
  at,
  createdAt: at,
  updatedAt: at,
  ...extra,
})

const entry = (type: SavingsEntry['type'], amount: number, weekStart: string): SavingsEntry => ({
  id: `s${n++}`,
  goalId: null,
  type,
  amount,
  at: weekStart,
  weekStart,
  createdAt: weekStart,
  updatedAt: weekStart,
})

const run = (
  transactions: Transaction[],
  opts: { settings?: Settings; savings?: SavingsEntry[]; weekMeta?: WeekMeta[]; today?: string } = {},
) =>
  computeWeeks({
    transactions,
    savings: opts.savings ?? [],
    budgetChanges: [budget],
    settings: opts.settings ?? settings(),
    weekMeta: opts.weekMeta ?? [],
    firstWeek: A,
    today: opts.today ?? TODAY,
  })

describe('computeWeeks', () => {
  it('produces every week through the current one, oldest first', () => {
    const r = run([])
    expect(r.map((w) => w.weekStart)).toEqual([A, B, C])
    expect(r.map((w) => w.closed)).toEqual([true, true, false])
    expect(run([], { today: '2026-10-30' })).toEqual([])
  })

  it('under budget week leaves leftover', () => {
    const w = run([spend('2026-11-03T12:00', 112000)])[0]
    expect(w.base).toBe(121333)
    expect(w.left).toBe(9333)
    expect(w.leftover).toBe(9333)
    expect(w.carryOut).toBe(0)
  })

  it('over budget carries into next week', () => {
    const r = run([spend('2026-11-03T12:00', 166000)])
    expect(r[0].over).toBe(44667)
    expect(r[1].carryIn).toBe(44667)
    expect(r[1].allowance).toBe(76666)
  })

  it('carry-over cascades', () => {
    const r = run([spend('2026-11-03T12:00', 400000)])
    expect(r[1].allowance).toBe(0)
    expect(r[1].carryOut).toBe(278667 - 121333)
    expect(r[2].carryIn).toBe(157334)
  })

  it('outside spends are ignored', () => {
    const w = run([
      spend('2026-11-03T12:00', 50000),
      spend('2026-11-04T12:00', 300000, { outside: 'emergency' }),
    ])[0]
    expect(w.spent).toBe(50000)
    expect(w.outsideCount).toBe(1)
    expect(w.over).toBe(0)
  })

  it('ignores income', () => {
    const w = run([spend('2026-11-03T12:00', 900000, { kind: 'income' })])[0]
    expect(w.spent).toBe(0)
  })

  it('editing past week keeps videoPlayed', () => {
    const meta: WeekMeta[] = [{ weekStart: A, videoPlayed: true }]
    const r = run([spend('2026-11-03T12:00', 50000)], { weekMeta: meta })
    expect(r[0].videoPlayed).toBe(true)
    expect(r[0].over).toBe(0)
    expect(r[1].videoPlayed).toBe(false)
  })

  it('splurge absorbs up to splurgeAmount', () => {
    const w = run([spend('2026-11-03T12:00', 100000, { splurge: true })])[0]
    expect(w.splurgeUsed).toBe(80000)
    expect(w.spent).toBe(20000)
  })

  it('splurge under the amount is fully absorbed', () => {
    const w = run([spend('2026-11-03T12:00', 30000, { splurge: true })])[0]
    expect(w.splurgeUsed).toBe(30000)
    expect(w.spent).toBe(0)
  })

  it('tax only when on and closed', () => {
    const on = settings({ overspendTax: { on: true, percent: 10 } })
    const tx = [spend('2026-11-03T12:00', 166000), spend('2026-11-17T12:00', 300000)]
    const r = run(tx, { settings: on })
    expect(r[0].taxOwed).toBe(4467)
    expect(r[2].over).toBeGreaterThan(0)
    expect(r[2].taxOwed).toBe(0)
    expect(run(tx)[0].taxOwed).toBe(0)
    const paid = run(tx, { settings: on, savings: [entry('tax', 1000, A)] })
    expect(paid[0].taxOwed).toBe(3467)
  })

  it('sums swept entries and groups byCategory descending', () => {
    const r = run(
      [
        spend('2026-11-03T12:00', 10000, { categoryId: 'a' }),
        spend('2026-11-04T12:00', 25000, { categoryId: 'b' }),
        spend('2026-11-05T12:00', 20000, { categoryId: 'a' }),
      ],
      { savings: [entry('sweep', 9000, A), entry('sweep', 1000, A)] },
    )
    expect(r[0].swept).toBe(10000)
    expect(r[0].byCategory).toEqual([
      { categoryId: 'a', amount: 30000 },
      { categoryId: 'b', amount: 25000 },
    ])
  })
})

describe('streak', () => {
  const w = (over: number, closed: boolean): WeekResult =>
    ({ over, closed }) as WeekResult
  it('counts consecutive under weeks', () => {
    expect(streak([w(5, true), w(0, true), w(0, true), w(0, true), w(0, false)])).toBe(3)
  })
  it('is 0 with no closed weeks or a recent overspend', () => {
    expect(streak([w(0, false)])).toBe(0)
    expect(streak([w(0, true), w(9, true), w(0, false)])).toBe(0)
  })
})
