import { describe, it, expect } from 'vitest'
import { weekStartOf, weekDays, budgetOn, baseAllowance, daysInMonth } from '../../src/domain/weeks'
import type { BudgetChange } from '../../src/db/schema'

const bc = (monthlyBudget: number, effectiveFrom: string, createdAt = '2026-01-01T00:00:00'): BudgetChange => ({
  id: `${effectiveFrom}-${monthlyBudget}-${createdAt}`,
  monthlyBudget,
  effectiveFrom,
  createdAt,
})

describe('weekStartOf boundaries', () => {
  it('handles Sunday end, Monday start, next Sunday end', () => {
    expect(weekStartOf('2026-11-29T23:59')).toBe('2026-11-23')
    expect(weekStartOf('2026-11-30T00:00')).toBe('2026-11-30')
    expect(weekStartOf('2026-12-06T23:59')).toBe('2026-11-30')
  })
  it('accepts Date and date-only strings', () => {
    expect(weekStartOf(new Date(2026, 10, 29, 23, 59))).toBe('2026-11-23')
    expect(weekStartOf('2026-11-30')).toBe('2026-11-30')
  })
})

describe('weekDays / daysInMonth', () => {
  it('returns 7 consecutive dates across a month boundary', () => {
    expect(weekDays('2026-11-30')).toEqual([
      '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06',
    ])
  })
  it('daysInMonth', () => {
    expect(daysInMonth('2026-11-15')).toBe(30)
    expect(daysInMonth('2026-12-01')).toBe(31)
    expect(daysInMonth('2028-02-10')).toBe(29)
  })
})

describe('budgetOn', () => {
  it('is 0 before any change; latest effectiveFrom <= date wins; tie by createdAt', () => {
    const changes = [bc(620000, '2026-11-19'), bc(520000, '2026-11-01')]
    expect(budgetOn('2026-10-31', changes)).toBe(0)
    expect(budgetOn('2026-11-18', changes)).toBe(520000)
    expect(budgetOn('2026-11-19', changes)).toBe(620000)
    const tie = [bc(1, '2026-11-01', '2026-11-01T10:00:00'), bc(2, '2026-11-01', '2026-11-01T11:00:00')]
    expect(budgetOn('2026-11-05', tie)).toBe(2)
  })
})

describe('baseAllowance', () => {
  const base = [bc(520000, '2026-11-01')]
  it('allowance in one month', () => {
    expect(baseAllowance('2026-11-16', base)).toBe(121333)
  })
  it('allowance across months', () => {
    expect(baseAllowance('2026-11-30', base)).toBe(117978)
  })
  it('budget raise mid-week uses per-day value', () => {
    expect(baseAllowance('2026-11-16', [...base, bc(620000, '2026-11-19')])).toBe(134667)
  })
})
