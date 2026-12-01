import { useRef, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { format, parseISO, subDays } from 'date-fns'
import { db, type Transaction } from '../db/schema'
import { repo } from '../db/repo'
import { orderByRecency } from '../domain/categories'
import { splurgesAvailable } from '../domain/goals'
import { formatWholeDT, parseDT } from '../domain/money'
import { nowLocalISO } from '../domain/time'
import { useWeeks } from '../hooks/useWeeks'
import Chip from '../ui/Chip'
import Icon from '../ui/Icon'
import Sheet from '../ui/Sheet'
import Switch from '../ui/Switch'
import CategorySheet from './add/CategorySheet'
import Keypad from './add/Keypad'

export interface TransactionFormInitial {
  kind?: Transaction['kind']
  amount?: string // keypad string
  categoryId?: string
  outside?: Transaction['outside']
  note?: string
  splurge?: boolean
  at?: string // ISO local datetime of the transaction being edited
}

function dateLabel(date: string, today: string): string {
  if (date === today) return 'Today'
  if (date === format(subDays(parseISO(today), 1), 'yyyy-MM-dd')) return 'Yesterday'
  return format(parseISO(date), 'EEE d MMM')
}

/** Millimes -> keypad string ("14", "12.5"). */
export function toKeypad(m: number): string {
  const w = Math.floor(m / 1000)
  const f = (m % 1000).toString().padStart(3, '0').replace(/0+$/, '')
  return f ? `${w}.${f}` : `${w}`
}

const SEG = (on: boolean) => ({
  border: 0, borderRadius: 9, padding: '8px 20px', font: '600 14px Inter, sans-serif', cursor: 'pointer',
  background: on ? '#FFFFFF' : 'transparent', color: 'var(--ink)',
  boxShadow: on ? '0 1px 3px rgba(17,24,39,0.12)' : 'none',
})

export function TransactionForm({
  initial, editId, onSaved, onClose,
}: {
  initial?: TransactionFormInitial
  /** When set, saving updates this transaction instead of adding one. */
  editId?: string
  onSaved: () => void
  onClose?: () => void
}) {
  const { current, loading } = useWeeks()
  const data = useLiveQuery(async () => {
    const [categories, goals, transactions] = await Promise.all([
      db.categories.toArray(), db.goals.toArray(), db.transactions.toArray(),
    ])
    return { categories, goals, transactions }
  }, [])

  const [kind, setKind] = useState<Transaction['kind']>(initial?.kind ?? 'spend')
  const [amount, setAmount] = useState(initial?.amount ?? '0')
  const [pickedId, setPickedId] = useState<string | null>(initial?.categoryId ?? null)
  const [outsideOn, setOutsideOn] = useState(!!initial?.outside)
  const [reason, setReason] = useState<'emergency' | 'bill'>(initial?.outside ?? 'emergency')
  const [note, setNote] = useState(initial?.note ?? '')
  const [splurge, setSplurge] = useState(!!initial?.splurge)
  const [sheet, setSheet] = useState(false)
  const [saving, setSaving] = useState(false)
  const [incomeAmount, setIncomeAmount] = useState<number | null>(null)
  const [custom, setCustom] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  // Spend date: defaults to today (no extra tap); the time is now, or the original time when editing.
  const [date, setDate] = useState(() => (initial?.at ?? nowLocalISO()).slice(0, 10))
  const [datePicker, setDatePicker] = useState(false)
  const transferring = useRef(false)
  const [moving, setMoving] = useState(false)
  const [transferError, setTransferError] = useState('')

  if (!data || loading) return <main className="screen" />
  const { categories, goals, transactions } = data

  const ofKind = orderByRecency(categories.filter((c) => c.kind === kind))
  const selected = ofKind.find((c) => c.id === pickedId) ?? ofKind[0]
  const top = ofKind.slice(0, 5)
  const inTop = !!selected && top.some((c) => c.id === selected.id)

  const value = parseDT(amount) ?? 0
  const today = nowLocalISO().slice(0, 10)
  const yesterday = format(subDays(parseISO(today), 1), 'yyyy-MM-dd')
  const isSpend = kind === 'spend'
  const outside = isSpend && outsideOn
  const counted = isSpend && !outside
  const color = value === 0 ? 'var(--faint)' : 'var(--ink)'

  const { allowance, left } = current
  const leftAfter = left - value
  const pct = allowance > 0 ? Math.round((value / allowance) * 100) : null
  const clamp = (n: number) => Math.max(0, Math.min(100, n))
  const greyW = allowance > 0 ? clamp(((allowance - Math.max(0, left)) / allowance) * 100) : 0
  const redW = allowance > 0 ? clamp((Math.min(value, Math.max(0, left)) / allowance) * 100) : 0
  const hint = leftAfter >= 0 ? `${formatWholeDT(leftAfter)} left after` : `${formatWholeDT(-leftAfter, { mode: 'ceil' })} over`

  const splurgeOk = counted && (splurgesAvailable(goals, transactions) > 0 || !!initial?.splurge)
  const mainGoal = goals.filter((g) => !g.archivedAt).sort((a, b) => Number(b.isMain) - Number(a.isMain))[0]

  const switchKind = (k: Transaction['kind']) => {
    setKind(k)
    setPickedId(null)
  }

  const save = async () => {
    if (saving || value <= 0 || !selected) return
    setSaving(true)
    const at = `${date}T${(initial?.at ?? nowLocalISO()).slice(11)}`
    if (editId) {
      await repo.updateTransaction(editId, {
        at,
        kind,
        amount: value,
        categoryId: selected.id,
        note: note.trim() ? note.trim() : undefined,
        outside: outside ? reason : undefined,
        splurge: splurgeOk && splurge ? true : undefined,
      })
      onSaved()
      return
    }
    await repo.addTransaction({
      kind,
      amount: value,
      categoryId: selected.id,
      at,
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(outside ? { outside: reason } : {}),
      ...(splurgeOk && splurge ? { splurge: true } : {}),
    })
    if (kind === 'income' && mainGoal) {
      setIncomeAmount(value)
      setSaving(false)
      return
    }
    onSaved()
  }

  const transfer = async (amt: number) => {
    if (transferring.current) return
    if (!mainGoal || amt <= 0) return onSaved()
    transferring.current = true
    setMoving(true)
    try {
      await repo.addSavings({ goalId: mainGoal.id, type: 'transfer', amount: amt, at: nowLocalISO() })
      onSaved()
    } catch {
      transferring.current = false
      setMoving(false)
      setTransferError('Could not save. Try again.')
    }
  }
  const transferCustom = () => {
    const v = parseDT(custom ?? '')
    if (v === null || v <= 0) return setTransferError('Enter an amount above 0')
    setTransferError('')
    void transfer(v)
  }

  const addCategory = async (name: string) => {
    const id = await repo.addCategory(name, kind)
    await db.categories.update(id, { lastUsedAt: nowLocalISO() })
    setPickedId(id)
    setSheet(false)
  }

  const saveBg = value > 0 ? (isSpend ? '#DC2626' : '#047857') : '#9CA3AF'
  const remove = async () => {
    if (!editId) return
    await repo.deleteTransaction(editId)
    onSaved()
  }
  const label = `${isSpend ? 'Save' : 'Add'} ${amount} DT`

  return (
    <main
      className="screen"
      style={{ minHeight: '100dvh', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', padding: 'calc(10px + var(--safe-top)) 16px calc(16px + var(--safe-bottom))' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 44 }}>
        <button type="button" aria-label="Close" onClick={onClose} style={{ width: 44, height: 44, border: 0, background: 'none', color: 'var(--ink)', cursor: 'pointer' }}>
          <Icon name="close" size={22} strokeWidth={2.2} />
        </button>
        <div role="group" aria-label="Type" style={{ display: 'flex', background: 'var(--line)', borderRadius: 12, padding: 3 }}>
          <button type="button" aria-pressed={isSpend} onClick={() => switchKind('spend')} style={SEG(isSpend)}>Spend</button>
          <button type="button" aria-pressed={!isSpend} onClick={() => switchKind('income')} style={SEG(!isSpend)}>Income</button>
        </div>
        <div style={{ width: 44 }} />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 16 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span data-testid="amount" style={{ fontSize: 72, lineHeight: '76px', fontWeight: 800, letterSpacing: '-0.04em', color }}>{amount}</span>
          <span style={{ fontSize: 24, fontWeight: 700, color: 'var(--muted)' }}>DT</span>
        </div>
        {counted ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <div aria-hidden="true" style={{ width: 240, height: 8, borderRadius: 4, background: 'var(--line)', display: 'flex', gap: 2, overflow: 'hidden' }}>
              <div style={{ width: `${greyW}%`, background: '#9CA3AF' }} />
              <div style={{ width: `${redW}%`, background: '#DC2626' }} />
            </div>
            <span style={{ fontSize: 15, fontWeight: 500, color: '#374151' }}>
              <strong style={{ color: 'var(--ink)' }}>{pct === null ? 'over' : `${pct}%`}</strong>
              {` of this week's budget · ${hint}`}
            </span>
          </div>
        ) : (
          <span style={{ fontSize: 15, fontWeight: 500, color: 'var(--muted)', marginTop: 10, height: 20 }}>
            {outside ? "Won't touch your weekly money" : 'Logged as income'}
          </span>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginTop: 12 }}>
        <button
          type="button" aria-label={`Date: ${dateLabel(date, today)}`} aria-expanded={datePicker} onClick={() => setDatePicker(!datePicker)}
          style={{ height: 30, padding: '0 12px', borderRadius: 999, border: '1px solid var(--line)', background: 'var(--card)', color: 'var(--ink)', font: '600 13px Inter, sans-serif', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
        >
          {dateLabel(date, today)}
          <Icon name="chevron-down" size={14} strokeWidth={2.2} />
        </button>
        {datePicker && (
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {[{ l: 'Today', d: today }, { l: 'Yesterday', d: yesterday }].map((o) => (
              <button
                key={o.l} type="button" aria-pressed={date === o.d} onClick={() => { setDate(o.d); setDatePicker(false) }}
                style={{ height: 32, padding: '0 12px', borderRadius: 10, font: '600 13px Inter, sans-serif', cursor: 'pointer', border: date === o.d ? '2px solid var(--ink)' : '1px solid var(--line)', background: 'var(--card)', color: 'var(--ink)' }}
              >
                {o.l}
              </button>
            ))}
            <input
              type="date" aria-label="Pick a date" value={date} max={today}
              onChange={(e) => { if (e.target.value) { setDate(e.target.value); setDatePicker(false) } }}
              style={{ height: 32, borderRadius: 10, border: '1px solid var(--line)', padding: '0 8px', font: '500 13px Inter, sans-serif', background: 'var(--card)', color: 'var(--ink)' }}
            />
          </div>
        )}
      </div>

      <div role="radiogroup" aria-label="Category" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 12 }}>
        {top.map((c) => (
          <span key={c.id} role="radio" aria-checked={c.id === selected?.id} aria-label={c.name} onClick={() => setPickedId(c.id)} style={{ display: 'contents' }}>
            <Chip selected={c.id === selected?.id}>{c.name}</Chip>
          </span>
        ))}
        <span role="radio" aria-checked={!inTop} aria-label={inTop ? 'Other' : selected?.name} onClick={() => setSheet(true)} style={{ display: 'contents' }}>
          <Chip selected={!inTop}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              {inTop ? 'Other' : selected?.name}
              <Icon name="chevron-down" size={16} strokeWidth={2.2} />
            </span>
          </Chip>
        </span>
      </div>

      <div style={{ marginTop: 16, background: 'var(--card)', borderRadius: 20, padding: '0 16px', boxShadow: 'var(--shadow-card)' }}>
        {isSpend && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 48, borderBottom: '1px solid var(--rule)' }}>
            <span style={{ fontSize: 15, fontWeight: 500 }}>Outside weekly budget</span>
            <Switch checked={outsideOn} onChange={setOutsideOn} label="Outside weekly budget" />
          </div>
        )}
        {outside && (
          <div role="radiogroup" aria-label="Reason" style={{ display: 'flex', gap: 8, padding: '10px 0', borderBottom: '1px solid var(--rule)' }}>
            {(['emergency', 'bill'] as const).map((r) => (
              <button
                key={r} type="button" role="radio" aria-checked={reason === r} onClick={() => setReason(r)}
                style={{ flex: 1, height: 34, borderRadius: 10, font: '600 14px Inter, sans-serif', cursor: 'pointer', border: reason === r ? '2px solid var(--ink)' : '1px solid var(--line)', background: reason === r ? '#F9FAFB' : '#FFFFFF', color: 'var(--ink)' }}
              >
                {r === 'emergency' ? 'Emergency' : 'Bill'}
              </button>
            ))}
          </div>
        )}
        {splurgeOk && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 48, borderBottom: '1px solid var(--rule)' }}>
            <span style={{ fontSize: 15, fontWeight: 500 }}>Use rich night</span>
            <Switch checked={splurge} onChange={setSplurge} label="Use rich night" />
          </div>
        )}
        <label style={{ display: 'flex', alignItems: 'center', height: 48 }}>
          <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Note</span>
          <input
            type="text" placeholder="Add a note" value={note} onChange={(e) => setNote(e.target.value)}
            style={{ border: 0, outline: 'none', width: '100%', font: '500 15px Inter, sans-serif', color: 'var(--ink)', background: 'transparent', caretColor: 'var(--accent)' }}
          />
        </label>
      </div>

      <Keypad value={amount} onChange={setAmount} />

      <button
        type="button" disabled={value <= 0 || !selected || saving} onClick={save}
        style={{ marginTop: 12, height: 56, border: 0, borderRadius: 16, background: saveBg, color: '#fff', fontSize: 17, fontWeight: 700, cursor: value > 0 ? 'pointer' : 'default' }}
      >
        {label}
      </button>
      {editId && (
        <button
          type="button" aria-label="Delete spend" onClick={() => setConfirmDelete(true)}
          style={{ marginTop: 8, height: 44, border: 0, background: 'transparent', color: '#DC2626', font: '600 16px Inter, sans-serif', cursor: 'pointer' }}
        >
          {isSpend ? 'Delete spend' : 'Delete income'}
        </button>
      )}
      <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title={isSpend ? 'Delete this spend?' : 'Delete this income?'}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button type="button" style={{ ...BTN, background: '#DC2626', color: '#fff' }} onClick={remove}>Delete</button>
          <button type="button" style={{ ...BTN, background: 'transparent', color: 'var(--muted)' }} onClick={() => setConfirmDelete(false)}>Cancel</button>
        </div>
      </Sheet>

      <CategorySheet
        open={sheet}
        onClose={() => setSheet(false)}
        categories={categories.filter((c) => c.kind === kind)}
        selectedId={selected?.id}
        onPick={(id) => { setPickedId(id); setSheet(false) }}
        onAdd={addCategory}
      />

      <Sheet open={incomeAmount !== null && !!mainGoal} onClose={onSaved} title={`Put some of this toward ${mainGoal?.name ?? ''}?`}>
        {custom === null ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[10, 25].map((p) => (
              <button key={p} type="button" style={BTN} disabled={moving} onClick={() => void transfer(Math.round(((incomeAmount ?? 0) * p) / 100))}>{p}%</button>
            ))}
            <button type="button" style={BTN} disabled={moving} onClick={() => { setTransferError(''); setCustom('') }}>Custom</button>
            <button type="button" style={{ ...BTN, background: 'transparent', color: 'var(--muted)' }} disabled={moving} onClick={onSaved}>Not now</button>
            {transferError && <p role="alert" style={{ margin: 0, color: 'var(--loss-text)', fontSize: 14, fontWeight: 600 }}>{transferError}</p>}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text" inputMode="decimal" placeholder="Amount in DT" aria-label="Custom amount" value={custom}
                onChange={(e) => { setCustom(e.target.value); setTransferError('') }}
                style={{ flexGrow: 1, height: 46, borderRadius: 14, border: '1px solid var(--line)', padding: '0 14px', font: '500 16px Inter, sans-serif' }}
              />
              <button type="button" style={{ ...BTN, width: 'auto', padding: '0 18px' }} disabled={moving} onClick={transferCustom}>Add</button>
            </div>
            {transferError && <p role="alert" style={{ margin: 0, color: 'var(--loss-text)', fontSize: 14, fontWeight: 600 }}>{transferError}</p>}
          </div>
        )}
      </Sheet>
    </main>
  )
}

const BTN = {
  width: '100%', height: 48, border: 0, borderRadius: 14, background: 'var(--accent-soft)', color: 'var(--accent-text)',
  font: '700 16px Inter, sans-serif', cursor: 'pointer',
} as const

export default function AddTransaction() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const editId = params.get('edit')
  const tx = useLiveQuery(async () => (editId ? ((await db.transactions.get(editId)) ?? null) : null), [editId])
  if (editId) {
    if (tx === undefined) return <main className="screen" />
    if (tx === null) return <Navigate to="/history" replace />
    return (
      <TransactionForm
        key={editId}
        editId={editId}
        initial={{
          kind: tx.kind, amount: toKeypad(tx.amount), categoryId: tx.categoryId, outside: tx.outside,
          note: tx.note, splurge: tx.splurge, at: tx.at,
        }}
        onSaved={() => navigate('/history', { replace: true })}
        onClose={() => navigate('/history')}
      />
    )
  }
  return <TransactionForm onSaved={() => navigate('/')} onClose={() => navigate('/')} />
}
