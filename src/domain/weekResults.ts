import { addDays, format } from 'date-fns'
import type { BudgetChange, SavingsEntry, Settings, Transaction, WeekMeta } from '../db/schema'
import { baseAllowance, weekStartOf } from './weeks'

export interface WeekResult {
  weekStart: string
  base: number
  carryIn: number
  allowance: number
  spent: number
  splurgeUsed: number
  left: number
  over: number
  leftover: number
  carryOut: number
  taxOwed: number
  swept: number
  closed: boolean
  videoPlayed: boolean
  byCategory: { categoryId: string; amount: number }[]
  outsideCount: number
}

export interface ComputeWeeksInput {
  transactions: Transaction[]
  savings: SavingsEntry[]
  budgetChanges: BudgetChange[]
  settings: Settings
  weekMeta: WeekMeta[]
  firstWeek: string
  today: string
}

function nextWeek(weekStart: string): string {
  const [y, m, d] = weekStart.split('-').map(Number)
  return format(addDays(new Date(y, m - 1, d), 7), 'yyyy-MM-dd')
}

/** Derive every week's result in one forward pass (oldest -> current week). */
export function computeWeeks(input: ComputeWeeksInput): WeekResult[] {
  const { transactions, savings, budgetChanges, settings, weekMeta, firstWeek, today } = input
  const currentWeek = weekStartOf(today)

  const spendsByWeek = new Map<string, Transaction[]>()
  for (const t of transactions) {
    if (t.kind !== 'spend') continue
    const ws = weekStartOf(t.at)
    const list = spendsByWeek.get(ws)
    if (list) list.push(t)
    else spendsByWeek.set(ws, [t])
  }
  const sumSavings = (type: SavingsEntry['type'], ws: string) =>
    savings.filter((s) => s.type === type && s.weekStart === ws).reduce((a, s) => a + s.amount, 0)
  const videoWeeks = new Set(weekMeta.filter((m) => m.videoPlayed).map((m) => m.weekStart))

  const results: WeekResult[] = []
  let carryIn = 0
  for (let ws = firstWeek; ws <= currentWeek; ws = nextWeek(ws)) {
    const base = baseAllowance(ws, budgetChanges)
    const allowance = Math.max(0, base - carryIn)
    let spent = 0
    let splurgeUsed = 0
    let outsideCount = 0
    const cats = new Map<string, number>()
    for (const t of spendsByWeek.get(ws) ?? []) {
      if (t.outside) {
        outsideCount++
        continue
      }
      let counted = t.amount
      if (t.splurge) {
        const absorbed = Math.min(t.amount, settings.splurgeAmount)
        splurgeUsed += absorbed
        counted = t.amount - absorbed
      }
      spent += counted
      if (counted > 0) cats.set(t.categoryId, (cats.get(t.categoryId) ?? 0) + counted)
    }
    const closed = ws < currentWeek
    const left = allowance - spent
    const over = Math.max(0, -left)
    const carryOut = over + Math.max(0, carryIn - base)
    const taxOwed =
      settings.overspendTax.on && closed
        ? Math.max(0, Math.round((over * settings.overspendTax.percent) / 100) - sumSavings('tax', ws))
        : 0
    results.push({
      weekStart: ws,
      base,
      carryIn,
      allowance,
      spent,
      splurgeUsed,
      left,
      over,
      leftover: closed ? Math.max(0, left) : 0,
      carryOut,
      taxOwed,
      swept: sumSavings('sweep', ws),
      closed,
      videoPlayed: videoWeeks.has(ws),
      byCategory: [...cats]
        .map(([categoryId, amount]) => ({ categoryId, amount }))
        .sort((a, b) => b.amount - a.amount),
      outsideCount,
    })
    carryIn = carryOut
  }
  return results
}

/** Consecutive closed weeks with no overspend, counting back from the latest closed week. */
export function streak(results: WeekResult[]): number {
  let n = 0
  for (let i = results.length - 1; i >= 0; i--) {
    const w = results[i]
    if (!w.closed) continue
    if (w.over !== 0) break
    n++
  }
  return n
}

/** Leftover still to sweep, floored to whole DT (what the sweep writes and what decides if one is due). */
export function sweepDue(r: WeekResult): number {
  return Math.floor(Math.max(0, r.leftover - r.swept) / 1000) * 1000
}

/** Overspend tax still owed, rounded up to whole DT (what the tax payment writes). */
export function taxDue(r: WeekResult): number {
  return Math.ceil(Math.max(0, r.taxOwed) / 1000) * 1000
}
