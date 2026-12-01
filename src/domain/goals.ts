import type { Goal, SavingsEntry, Settings, Transaction } from '../db/schema'

export const MILESTONE_PCTS = [10, 25, 50, 75, 90, 100] as const

export function goalSaved(goalId: string, savings: SavingsEntry[]): number {
  return savings.reduce((s, e) => (e.goalId === goalId ? s + e.amount : s), 0)
}

const pad = (n: number) => String(n).padStart(2, '0')
/** "YYYY-MM" -> absolute month index (year*12 + month0). */
const monthIndex = (ym: string) => +ym.slice(0, 4) * 12 + (+ym.slice(5, 7) - 1)
const monthKey = (idx: number) => `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`

export function goalPace(
  goal: Goal,
  savings: SavingsEntry[],
  settings: Settings,
  today: string,
): number {
  const mine = savings.filter((e) => e.goalId === goal.id)
  const fallback = Math.round((settings.plannedMonthlySavings * goal.savingsShare) / 100)
  if (mine.length === 0) return fallback
  const first = monthIndex(mine.map((e) => e.at).sort()[0])
  const cur = monthIndex(today)
  const counted = [cur - 3, cur - 2, cur - 1].filter((m) => m >= first)
  if (counted.length === 0) return fallback
  const keys = new Set(counted.map(monthKey))
  let sum = 0
  for (const e of mine) {
    if ((e.type === 'transfer' || e.type === 'sweep' || e.type === 'tax') && e.amount > 0) {
      if (keys.has(e.at.slice(0, 7))) sum += e.amount
    }
  }
  return Math.round(sum / counted.length)
}

export function projectedDate(
  goal: Goal,
  saved: number,
  pace: number,
  today: string,
): string | null {
  const remaining = goal.target - saved
  const cur = monthIndex(today)
  if (remaining <= 0) return monthKey(cur)
  if (pace <= 0) return null
  return monthKey(cur + Math.ceil(remaining / pace))
}

export function goalDays(amount: number, pace: number): number {
  if (pace <= 0) return 0
  return Math.round(amount / (pace / 30))
}

export function milestones(
  saved: number,
  target: number,
): { pct: 10 | 25 | 50 | 75 | 90 | 100; reached: boolean }[] {
  return MILESTONE_PCTS.map((pct) => ({ pct, reached: saved * 100 >= pct * target }))
}

/** Milestone percents already reached by `saved`. */
export function reachedMilestones(saved: number, target: number): number[] {
  return milestones(saved, target).filter((m) => m.reached).map((m) => m.pct)
}

export function nextMilestone(saved: number, target: number): number | null {
  return milestones(saved, target).find((m) => !m.reached)?.pct ?? null
}

export function paybackRemaining(goalId: string, savings: SavingsEntry[]): number {
  const mine = savings.filter((e) => e.goalId === goalId)
  const owed = mine.filter((e) => e.type === 'withdrawal' && e.emergency === true && e.payback === true)
  if (owed.length === 0) return 0
  const earliest = owed.map((e) => e.at).sort()[0]
  const total = owed.reduce((s, e) => s + Math.abs(e.amount), 0)
  const refilled = mine
    .filter((e) => e.type === 'sweep' && e.at >= earliest)
    .reduce((s, e) => s + e.amount, 0)
  return Math.max(0, total - refilled)
}

export function splurgesAvailable(goals: Goal[], transactions: Transaction[]): number {
  const celebrated = goals.reduce(
    (n, g) => n + (g.celebrated ?? []).filter((p) => !(g.preReached ?? []).includes(p)).length,
    0,
  )
  const used = transactions.filter((t) => t.splurge === true).length
  return Math.max(0, celebrated - used)
}
