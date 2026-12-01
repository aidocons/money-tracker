import { describe, expect, it } from 'vitest'
import { avgIncome3m, budgetCheck } from '../../src/domain/budgetCheck'
import type { Transaction } from '../../src/db/schema'

const inc = (at: string, amount: number): Transaction => ({
  id: at + amount, kind: 'income', amount, categoryId: 'c', at, createdAt: at, updatedAt: at,
})

describe('budgetCheck', () => {
  it('unassigned 145000 and ok', () => {
    expect(budgetCheck({ avgIncome: 1850000, fixed: 585000, budget: 520000, savings: 600000 })).toEqual({ unassigned: 145000, ok: true })
  })
  it('negative is not ok', () => {
    expect(budgetCheck({ avgIncome: 1000000, fixed: 585000, budget: 520000, savings: 600000 })).toEqual({ unassigned: -705000, ok: false })
  })
})

describe('avgIncome3m', () => {
  it('averages the 3 previous full months', () => {
    const tx = [inc('2026-08-05T10:00:00', 900000), inc('2026-09-05T10:00:00', 1200000), inc('2026-10-05T10:00:00', 1500000), inc('2026-11-02T10:00:00', 9999)]
    expect(avgIncome3m(tx, '2026-11-20')).toBe(1200000)
  })
  it('ignores months before the earliest income', () => {
    const tx = [inc('2026-09-05T10:00:00', 1000000), inc('2026-10-05T10:00:00', 2000000)]
    expect(avgIncome3m(tx, '2026-11-20')).toBe(1500000)
  })
  it('falls back to this month so far', () => {
    expect(avgIncome3m([inc('2026-11-02T10:00:00', 700000)], '2026-11-20')).toBe(700000)
  })
})
