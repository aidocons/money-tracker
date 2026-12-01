import type { Transaction } from '../db/schema'

export function budgetCheck(i: { avgIncome: number; fixed: number; budget: number; savings: number }) {
  const unassigned = i.avgIncome - i.fixed - i.budget - i.savings
  return { unassigned, ok: unassigned >= 0 }
}

/** Average monthly income over up to 3 full months before today's month (see controller decision). */
export function avgIncome3m(transactions: Transaction[], today: string): number {
  const income = transactions.filter((t) => t.kind === 'income')
  const cur = today.slice(0, 7)
  const idx = (ym: string) => +ym.slice(0, 4) * 12 + (+ym.slice(5, 7) - 1)
  const earliest = income.reduce<string | null>((m, t) => (m === null || t.at.slice(0, 7) < m ? t.at.slice(0, 7) : m), null)
  const sums = new Map<number, number>()
  for (const t of income) sums.set(idx(t.at.slice(0, 7)), (sums.get(idx(t.at.slice(0, 7))) ?? 0) + t.amount)
  const months: number[] = []
  for (let k = 1; k <= 3; k++) {
    const i = idx(cur) - k
    if (earliest !== null && i >= idx(earliest)) months.push(i)
  }
  if (months.length === 0) return sums.get(idx(cur)) ?? 0
  return Math.round(months.reduce((s, i) => s + (sums.get(i) ?? 0), 0) / months.length)
}
