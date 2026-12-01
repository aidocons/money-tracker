import { describe, expect, it } from 'vitest'
import type { Goal, SavingsEntry, Settings, Transaction } from '../../src/db/schema'
import {
  goalDays, goalPace, goalSaved, milestones, nextMilestone, paybackRemaining,
  projectedDate, splurgesAvailable,
} from '../../src/domain/goals'

const goal = (o: Partial<Goal> = {}): Goal => ({
  id: 'g1', name: 'Car', target: 30000000, isMain: true, savingsShare: 50,
  createdAt: '2026-01-01T00:00:00', updatedAt: '2026-01-01T00:00:00', ...o,
})
const entry = (o: Partial<SavingsEntry>): SavingsEntry => ({
  id: Math.random().toString(), goalId: 'g1', type: 'transfer', amount: 0,
  at: '2026-01-01T10:00:00', createdAt: '', updatedAt: '', ...o,
})
const settings = { plannedMonthlySavings: 1000000 } as Settings

describe('goals', () => {
  it('start balance counts toward saved, not pace', () => {
    const s = [entry({ type: 'start', amount: 5000000, at: '2026-08-01T00:00:00' })]
    expect(goalSaved('g1', s)).toBe(5000000)
    expect(goalPace(goal(), s, settings, '2026-11-15')).toBe(0)
  })
  it('pace averages last 3 full months', () => {
    const s = [
      entry({ amount: 600000, at: '2026-08-10T10:00:00' }),
      entry({ amount: 600000, at: '2026-09-10T10:00:00' }),
      entry({ amount: 660000, at: '2026-10-10T10:00:00' }),
      entry({ type: 'withdrawal', amount: -999999, at: '2026-10-11T10:00:00' }),
    ]
    expect(goalPace(goal(), s, settings, '2026-11-15')).toBe(620000)
  })
  it('pace falls back to planned share', () => {
    expect(goalPace(goal(), [], settings, '2026-11-15')).toBe(500000)
    const s = [entry({ amount: 700000, at: '2026-11-02T10:00:00' })]
    expect(goalPace(goal(), s, settings, '2026-11-15')).toBe(500000)
  })
  it('projected date', () => {
    expect(projectedDate(goal(), 12300000, 620000, '2026-11-15')).toBe('2029-04')
    expect(projectedDate(goal(), 30000000, 0, '2026-11-15')).toBe('2026-11')
  })
  it('no pace gives null date', () => {
    expect(projectedDate(goal(), 1, 0, '2026-11-15')).toBeNull()
    expect(goalDays(46000, 0)).toBe(0)
  })
  it('goal-days', () => expect(goalDays(46000, 620000)).toBe(2))
  it('milestones reached at 41%', () => {
    const m = milestones(41, 100)
    expect(m.filter((x) => x.reached).map((x) => x.pct)).toEqual([10, 25])
    expect(nextMilestone(41, 100)).toBe(50)
    expect(nextMilestone(100, 100)).toBeNull()
  })
  it('splurgesAvailable', () => {
    const goals = [goal({ celebrated: [10, 25] }), goal({ id: 'g2' })]
    const tx = [{ splurge: true }, { splurge: false }] as Transaction[]
    expect(splurgesAvailable(goals, tx)).toBe(1)
    expect(splurgesAvailable(goals, [...tx, { splurge: true }, { splurge: true }] as Transaction[])).toBe(0)
  })
  it('paybackRemaining nets later sweeps against emergency withdrawals', () => {
    const s = [
      entry({ type: 'withdrawal', amount: -300000, emergency: true, payback: true, at: '2026-10-01T10:00:00' }),
      entry({ type: 'sweep', amount: 100000, at: '2026-09-30T10:00:00' }),
      entry({ type: 'sweep', amount: 120000, at: '2026-10-05T10:00:00' }),
    ]
    expect(paybackRemaining('g1', s)).toBe(180000)
    expect(paybackRemaining('g1', [...s, entry({ type: 'sweep', amount: 500000, at: '2026-10-09T10:00:00' })])).toBe(0)
    expect(paybackRemaining('g2', s)).toBe(0)
  })
})
