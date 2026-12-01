import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db } from '../db/schema'
import { repo } from '../db/repo'
import { formatDT, parseDT } from '../domain/money'
import { milestones, goalSaved } from '../domain/goals'
import { nowLocalISO } from '../domain/time'
import Icon from '../ui/Icon'
import Sheet from '../ui/Sheet'
import Switch from '../ui/Switch'
import { useGoalsData } from './goal/useGoalsData'

const FIELD = {
  width: '100%', boxSizing: 'border-box', height: 52, borderRadius: 14, border: '1px solid var(--line)',
  padding: '0 14px', font: '500 17px Inter, sans-serif', background: 'var(--card)', color: 'var(--ink)',
} as const
const LABEL = { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, fontWeight: 600, color: 'var(--muted)' } as const

export default function SavingsAction({ mode }: { mode?: 'reconcile' }) {
  const navigate = useNavigate()
  const { id, action } = useParams()
  const data = useGoalsData()
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [reason, setReason] = useState('')
  const [emergency, setEmergency] = useState(false)
  const [payback, setPayback] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [celebrate, setCelebrate] = useState<{ pct: number; goal: string; splurge: number } | null>(null)

  if (!data) return <main className="screen" />
  const reconcile = mode === 'reconcile'
  const goal = data.goals.find((g) => g.id === id)
  const withdraw = action === 'withdraw'
  if (!reconcile && !goal) return <main className="screen" />

  const back = () => navigate(reconcile ? '/goals' : `/goals/${id}`)
  const title = reconcile ? 'Fix balance' : withdraw ? 'Withdraw' : 'Add savings'

  async function submit() {
    if (busy) return
    setBusy(true)
    try {
      await run()
    } catch {
      setError('Could not save. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function run() {
    const value = parseDT(amount)
    if (value === null || value <= 0) {
      if (reconcile && value === 0) { /* zero real balance is valid below */ } else { setError('Enter an amount'); return }
    }
    const at = nowLocalISO()
    if (reconcile) {
      await db.transaction('rw', db.savings, async () => {
        const all = await db.savings.toArray()
        const diff = (value ?? 0) - all.reduce((s, e) => s + e.amount, 0)
        if (diff !== 0) await repo.addSavings({ goalId: null, type: 'adjust', amount: diff, at })
      })
      navigate('/goals')
      return
    }
    if (!goal || value === null) return
    if (withdraw) {
      if (!reason.trim()) { setError('Add a reason'); return }
      const have = goalSaved(goal.id, data!.savings)
      if (value > have) { setError(`You only have ${formatDT(have)} in this goal.`); return }
      await repo.addSavings({
        goalId: goal.id, type: 'withdrawal', amount: -value, at, reason: reason.trim(), emergency,
        ...(emergency && payback ? { payback: true } : {}),
      })
      back()
      return
    }
    const before = goalSaved(goal.id, data!.savings)
    const done = goal.celebrated ?? []
    const fresh = milestones(before + value, goal.target).filter((m) => m.reached && !done.includes(m.pct)).map((m) => m.pct)
    await db.transaction('rw', db.savings, db.goals, async () => {
      await repo.addSavings({ goalId: goal.id, type: 'transfer', amount: value, at, ...(note.trim() ? { reason: note.trim() } : {}) })
      if (fresh.length > 0) await db.goals.update(goal.id, { celebrated: [...done, ...fresh], updatedAt: at })
    })
    if (fresh.length === 0) { back(); return }
    setCelebrate({ pct: Math.max(...fresh), goal: goal.name, splurge: data!.settings.splurgeAmount })
  }

  return (
    <main className="screen">
      <div style={{ display: 'flex', alignItems: 'center', height: 44 }}>
        <button type="button" aria-label="Back" onClick={back} style={{ width: 44, height: 44, border: 0, background: 'none', color: 'var(--ink)', cursor: 'pointer' }}>
          <Icon name="back" size={22} />
        </button>
        <h1 style={{ margin: '0 auto', paddingRight: 44, fontSize: 17, fontWeight: 700 }}>{title}</h1>
      </div>
      <form
        onSubmit={(e) => { e.preventDefault(); void submit() }}
        style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 16 }}
      >
        {goal && <p style={{ margin: 0, color: 'var(--muted)', fontSize: 15 }}>{goal.name}</p>}
        <label style={LABEL}>
          {reconcile ? 'Real balance' : 'Amount'}
          <input
            inputMode="decimal" value={amount} style={FIELD} autoFocus placeholder="0"
            onChange={(e) => { setAmount(e.target.value); setError('') }}
          />
        </label>
        {reconcile && <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)' }}>What your savings account really holds, in DT.</p>}
        {!reconcile && !withdraw && (
          <label style={LABEL}>
            Note (optional)
            <input value={note} style={FIELD} onChange={(e) => setNote(e.target.value)} />
          </label>
        )}
        {withdraw && (
          <>
            <label style={LABEL}>
              Reason
              <input value={reason} style={FIELD} onChange={(e) => { setReason(e.target.value); setError('') }} />
            </label>
            <div role="group" aria-label="Is it an emergency?" style={{ display: 'flex', gap: 8 }}>
              {[{ v: true, l: 'Emergency' }, { v: false, l: 'Not an emergency' }].map((o) => (
                <button
                  key={o.l} type="button" aria-pressed={emergency === o.v}
                  onClick={() => { setEmergency(o.v); if (!o.v) setPayback(false) }}
                  style={{
                    flex: 1, height: 44, borderRadius: 12, font: '600 15px Inter, sans-serif', cursor: 'pointer',
                    border: `1px solid ${emergency === o.v ? 'var(--ink)' : 'var(--line)'}`,
                    background: emergency === o.v ? 'var(--ink)' : 'var(--card)', color: emergency === o.v ? '#fff' : 'var(--ink)',
                  }}
                >{o.l}</button>
              ))}
            </div>
            {emergency && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 16, fontWeight: 500 }}>
                <span>Pay it back from leftovers</span>
                <Switch checked={payback} onChange={setPayback} label="Pay it back from leftovers" />
              </div>
            )}
          </>
        )}
        {error && <p role="alert" style={{ margin: 0, color: 'var(--loss-text)', fontSize: 14, fontWeight: 600 }}>{error}</p>}
        <button
          type="submit" disabled={busy}
          style={{ height: 52, borderRadius: 16, border: 0, background: 'var(--accent-text)', color: '#fff', font: '700 16px Inter, sans-serif', cursor: 'pointer' }}
        >
          {reconcile ? 'Save balance' : withdraw ? 'Withdraw' : 'Add savings'}
        </button>
      </form>
      <Sheet open={celebrate !== null} onClose={back} title="Milestone">
        {celebrate && (
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
            <span style={{ width: 72, height: 72, borderRadius: 36, background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="check" size={44} />
            </span>
            <p style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
              {`${celebrate.pct}% of ${celebrate.goal}. Rich night unlocked: ${formatDT(celebrate.splurge)}`}
            </p>
            <button type="button" onClick={back} style={{ width: '100%', height: 52, borderRadius: 16, border: 0, background: 'var(--accent-text)', color: '#fff', font: '700 16px Inter, sans-serif', cursor: 'pointer' }}>
              OK
            </button>
          </div>
        )}
      </Sheet>
    </main>
  )
}
