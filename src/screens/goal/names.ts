import type { SavingsEntry } from '../../db/schema'

export function savingsEntryName(s: SavingsEntry): string {
  switch (s.type) {
    case 'transfer': return 'Transfer'
    case 'sweep': return 'Weekly leftover'
    case 'tax': return 'Overspend tax'
    case 'withdrawal': return s.emergency ? 'Withdrawal · Emergency' : 'Withdrawal'
    case 'adjust': return 'Balance adjustment'
    default: return 'Starting balance'
  }
}

export const whole = (m: number) => Math.round(m / 1000).toLocaleString('en-US')
