import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/schema'
import { DEFAULT_SETTINGS } from '../db/repo'
import { nowLocalISO } from '../domain/time'
import { computeWeeks, type WeekResult } from '../domain/weekResults'
import { weekStartOf } from '../domain/weeks'

export interface UseWeeks {
  results: WeekResult[]
  current: WeekResult
  loading: boolean
}

const EMPTY: WeekResult = {
  weekStart: '', base: 0, carryIn: 0, allowance: 0, spent: 0, splurgeUsed: 0, left: 0, over: 0,
  leftover: 0, carryOut: 0, taxOwed: 0, swept: 0, closed: false, videoPlayed: false,
  byCategory: [], outsideCount: 0,
}

/** Live-derived week results over all tables. */
export function useWeeks(): UseWeeks {
  const data = useLiveQuery(async () => {
    const [transactions, savings, budgetChanges, weekMeta, settings] = await Promise.all([
      db.transactions.toArray(),
      db.savings.toArray(),
      db.budgetChanges.toArray(),
      db.weekMeta.toArray(),
      db.settings.get('settings'),
    ])
    return { transactions, savings, budgetChanges, weekMeta, settings: settings ?? DEFAULT_SETTINGS }
  }, [])

  if (!data) return { results: [], current: EMPTY, loading: true }
  const today = nowLocalISO().slice(0, 10)
  const earliest = [...data.transactions.map((t) => t.at), ...data.savings.map((s) => s.at)].sort()[0]
  const firstWeek = weekStartOf(earliest ?? today)
  const results = computeWeeks({ ...data, firstWeek, today })
  return { results, current: results[results.length - 1], loading: false }
}
