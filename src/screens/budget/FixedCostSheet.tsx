import { useState } from 'react'
import { parseDT, formatDT } from '../../domain/money'
import type { FixedCost } from '../../db/schema'
import Sheet from '../../ui/Sheet'

const FIELD = { width: '100%', boxSizing: 'border-box', height: 48, borderRadius: 12, border: '1px solid var(--line)', padding: '0 14px', font: '500 16px Inter, sans-serif', marginBottom: 10 } as const
const PRIMARY = { height: 48, borderRadius: 14, border: 0, background: 'var(--accent-text)', color: '#fff', font: '700 16px Inter, sans-serif', cursor: 'pointer', width: '100%', marginBottom: 8 } as const
const SECONDARY = { ...PRIMARY, background: 'var(--card)', color: 'var(--ink)', border: '1px solid var(--line)' } as const

export interface FixedCostInput { name: string; amount: number; dueDay: number }

/** Add / edit sheet. Remount (via key) per open so state starts fresh. */
export default function FixedCostSheet({
  cost, paid, busy, onClose, onSave, onDelete, onMarkPaid,
}: {
  cost: FixedCost | null // null = adding
  paid: boolean
  busy: boolean
  onClose: () => void
  onSave: (v: FixedCostInput) => void
  onDelete: () => void
  onMarkPaid: () => void
}) {
  const [name, setName] = useState(cost?.name ?? '')
  const [amount, setAmount] = useState(cost ? formatDT(cost.amount).replace(/[ DT,]/g, '') : '')
  const [day, setDay] = useState(cost ? String(cost.dueDay) : '')
  const [error, setError] = useState('')

  function save() {
    const a = parseDT(amount)
    const d = Number(day)
    if (!name.trim() || a === null || a <= 0 || !Number.isInteger(d) || d < 1 || d > 31) {
      setError('Add a name, an amount and a due day from 1 to 31')
      return
    }
    onSave({ name: name.trim(), amount: a, dueDay: d })
  }

  return (
    <Sheet open onClose={onClose} title={cost ? 'Edit fixed cost' : 'Add fixed cost'}>
      {cost && !paid && (
        <button type="button" style={PRIMARY} disabled={busy} onClick={onMarkPaid}>Mark paid</button>
      )}
      <input aria-label="Name" placeholder="Name" style={FIELD} value={name} onChange={(e) => setName(e.target.value)} />
      <input aria-label="Amount" placeholder="Amount (DT)" inputMode="decimal" style={FIELD} value={amount} onChange={(e) => setAmount(e.target.value)} />
      <input aria-label="Due day" placeholder="Due day (1-31)" inputMode="numeric" style={FIELD} value={day} onChange={(e) => setDay(e.target.value)} />
      {error && <p role="alert" style={{ color: 'var(--loss-text)', margin: '0 0 8px' }}>{error}</p>}
      <button type="button" style={cost && !paid ? SECONDARY : PRIMARY} disabled={busy} onClick={save}>Save</button>
      {cost && (
        <button type="button" style={{ ...SECONDARY, color: 'var(--loss-text)' }} disabled={busy} onClick={onDelete}>Delete</button>
      )}
    </Sheet>
  )
}
