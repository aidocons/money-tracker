import { addDays, format, getDaysInMonth, startOfISOWeek } from 'date-fns'
import type { BudgetChange } from '../db/schema'

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/

/** Parse "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm(:ss)" as local wall-clock time. */
function parseLocal(s: string): Date {
  const m = DATE_RE.exec(s)
  if (!m) throw new Error(`Invalid date string: ${s}`)
  return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0))
}

const fmt = (d: Date) => format(d, 'yyyy-MM-dd')

/** Monday (YYYY-MM-DD) of the local week containing `at`. */
export function weekStartOf(at: string | Date): string {
  const d = typeof at === 'string' ? parseLocal(at) : at
  return fmt(startOfISOWeek(d))
}

/** The 7 dates (YYYY-MM-DD) of the week starting at `weekStart`. */
export function weekDays(weekStart: string): string[] {
  const start = parseLocal(weekStart)
  return Array.from({ length: 7 }, (_, i) => fmt(addDays(start, i)))
}

export function daysInMonth(date: string): number {
  return getDaysInMonth(parseLocal(date))
}

/** Monthly budget (millimes) in force on `date`; 0 if none yet. */
export function budgetOn(date: string, changes: BudgetChange[]): number {
  let best: BudgetChange | undefined
  for (const c of changes) {
    if (c.effectiveFrom > date) continue
    if (
      !best ||
      c.effectiveFrom > best.effectiveFrom ||
      (c.effectiveFrom === best.effectiveFrom && c.createdAt > best.createdAt)
    ) {
      best = c
    }
  }
  return best ? best.monthlyBudget : 0
}

/** Weekly allowance in millimes: sum of per-day pro-rated budget, rounded once. */
export function baseAllowance(weekStart: string, changes: BudgetChange[]): number {
  const total = weekDays(weekStart).reduce(
    (sum, day) => sum + budgetOn(day, changes) / daysInMonth(day),
    0,
  )
  return Math.round(total)
}
