import { describe, expect, it } from 'vitest'
import { buildFacts, templateRoast, type RoastFacts } from '../../src/domain/roast'
import type { WeekResult } from '../../src/domain/weekResults'

const base: RoastFacts = {
  weekLabel: 'Week 44', spent: 166000, allowance: 120000, over: 46000, leftover: 0,
  topCategory: { name: 'Eating out', amount: 92000 }, goalName: 'The car', goalDays: 6,
  streak: 0, overWeeksThisMonth: 2, emergenciesThisMonth: 2, emergencyLimit: 4,
}
const under: RoastFacts = { ...base, spent: 112000, over: 0, leftover: 8000, goalDays: -1, streak: 3, overWeeksThisMonth: 0 }
const TONES = ['gentle', 'direct', 'brutal'] as const

describe('templateRoast', () => {
  it('brutal over roast mentions the real numbers', () => {
    for (let seed = 0; seed < 4; seed++) {
      const t = templateRoast(base, 'brutal', seed)
      expect(t).toContain('46')
      expect(t).toContain('Eating out')
    }
  })

  it('no template mentions emergencies as failure', () => {
    for (const tone of TONES) for (const f of [base, under]) for (let s = 0; s < 8; s++) {
      expect(templateRoast({ ...f, emergenciesThisMonth: 2 }, tone, s)).not.toMatch(/emergenc/i)
    }
  })

  it('guardrail words never appear', () => {
    for (const tone of TONES) for (const f of [base, under]) for (let s = 0; s < 8; s++) {
      expect(templateRoast(f, tone, s)).not.toMatch(/never make it|worthless|stupid|ugly|kill/i)
    }
  })

  it('has at least 4 distinct variants per outcome and tone', () => {
    for (const tone of TONES) for (const f of [base, under]) {
      const set = new Set([0, 1, 2, 3].map((s) => templateRoast(f, tone, s)))
      expect(set.size).toBeGreaterThanOrEqual(4)
    }
  })

  it('picks by seed modulo and fills whole DT', () => {
    expect(templateRoast(under, 'brutal', 0)).toBe(templateRoast(under, 'brutal', 4))
    expect(templateRoast(under, 'brutal', 0)).toContain('8 whole DT')
  })
})

describe('buildFacts', () => {
  const wr = (weekStart: string, over: number): WeekResult => ({
    weekStart, base: 0, carryIn: 0, allowance: 120000, spent: 0, splurgeUsed: 0, left: 0, over,
    leftover: 0, carryOut: 0, taxOwed: 0, swept: 0, closed: true, videoPlayed: false,
    byCategory: over ? [{ categoryId: 'c1', amount: 92000 }] : [], outsideCount: 0,
  })
  it('derives month counts and goal days', () => {
    const results = [wr('2026-10-26', 5000), wr('2026-11-02', 0), wr('2026-11-09', 46000)]
    const tx = (id: string, at: string, outside?: 'emergency' | 'bill') => ({
      id, kind: 'spend' as const, amount: 1, categoryId: 'c1', at, outside, createdAt: '', updatedAt: '',
    })
    const f = buildFacts(results[2], {
      categories: [{ id: 'c1', name: 'Eating out' }], goal: { name: 'The car' }, pace: 300000, results,
      transactions: [tx('a', '2026-11-03T10:00:00', 'emergency'), tx('b', '2026-11-05T10:00:00', 'bill'), tx('c', '2026-11-06T10:00:00'), tx('d', '2026-10-30T10:00:00', 'bill')],
      settings: { emergencyLimit: 4 },
    })
    expect(f.weekLabel).toBe('Week 46')
    expect(f.topCategory).toEqual({ name: 'Eating out', amount: 92000 })
    expect(f.goalDays).toBe(5) // 46 DT / (300 DT / 30)
    expect(f.overWeeksThisMonth).toBe(1)
    expect(f.emergenciesThisMonth).toBe(2)
    expect(f.streak).toBe(0)
  })
})
