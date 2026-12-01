import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { db } from '../db/schema'
import { formatWholeDT, parseDT } from '../domain/money'
import { goalPace, goalSaved, projectedDate, reachedMilestones } from '../domain/goals'
import { nowLocalISO } from '../domain/time'
import { repo } from '../db/repo'
import Icon from '../ui/Icon'
import Sheet from '../ui/Sheet'
import { useGoalsData } from './goal/useGoalsData'

const FIELD = { width: '100%', boxSizing: 'border-box', height: 48, borderRadius: 12, border: '1px solid var(--line)', padding: '0 14px', font: '500 16px Inter, sans-serif' } as const
const PRIMARY = { height: 48, borderRadius: 14, border: 0, background: 'var(--accent-text)', color: '#fff', font: '700 16px Inter, sans-serif', cursor: 'pointer' } as const

export default function Goals() {
  const navigate = useNavigate()
  const data = useGoalsData()
  const [params, setParams] = useSearchParams()
  // /goals?new=1 (Home's empty-goal card) opens the new-goal sheet.
  const [sheet, setSheet] = useState<'new' | 'move' | null>(() => (params.get('new') ? 'new' : null))
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [moveAmount, setMoveAmount] = useState('')
  const [moveGoal, setMoveGoal] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (!data) return <main className="screen" />

  const { goals, savings, settings } = data
  const today = nowLocalISO().slice(0, 10)
  const pool = savings.filter((e) => e.goalId === null).reduce((s, e) => s + e.amount, 0)
  const close = () => { if (params.get('new')) setParams({}, { replace: true }); setSheet(null); setError(''); setName(''); setTarget(''); setMoveAmount('') }

  async function guarded(fn: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try { await fn() } catch { setError('Could not save. Try again.') } finally { setBusy(false) }
  }

  async function makeMain(id: string) {
    const now = nowLocalISO()
    await db.transaction('rw', db.goals, async () => {
      for (const g of await db.goals.toArray()) {
        if (g.isMain !== (g.id === id)) await db.goals.update(g.id, { isMain: g.id === id, updatedAt: now })
      }
    })
  }

  async function createGoal() {
    const t = parseDT(target)
    if (!name.trim() || t === null || t <= 0) { setError('Add a name and a target'); return }
    const now = nowLocalISO()
    const first = goals.length === 0
    // A new goal starts at 0 saved; seed anything already reached so it is never re-celebrated.
    const pre = reachedMilestones(0, t)
    await db.goals.add({
      id: crypto.randomUUID(), name: name.trim(), target: t, isMain: first, savingsShare: first ? 100 : 0,
      celebrated: pre, preReached: pre, createdAt: now, updatedAt: now,
    })
    close()
  }

  async function move() {
    const v = parseDT(moveAmount)
    const gid = moveGoal || goals[0]?.id
    if (!gid || v === null || v <= 0 || v > pool) { setError('Enter an amount up to what is unassigned'); return }
    const at = nowLocalISO()
    await db.transaction('rw', db.savings, async () => {
      await repo.addSavings({ goalId: null, type: 'adjust', amount: -v, at, reason: 'Moved to goal' })
      await repo.addSavings({ goalId: gid, type: 'adjust', amount: v, at, reason: 'Moved from unassigned' })
    })
    close()
  }

  return (
    <main className="screen" style={{ paddingBottom: 100 }}>
      <h1 style={{ margin: '12px 0 16px', fontSize: 28, fontWeight: 800 }}>Goals</h1>
      {goals.length === 0 && <p style={{ color: 'var(--muted)' }}>No goals yet</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {goals.map((g) => {
          const saved = goalSaved(g.id, savings)
          const pct = Math.max(0, Math.floor(Math.min(100, (saved * 100) / g.target)))
          const d = projectedDate(g, saved, goalPace(g, savings, settings, today), today)
          return (
            <section key={g.id} aria-label={g.name} style={{ background: 'var(--card)', borderRadius: 24, padding: 20, boxShadow: 'var(--shadow-card)' }}>
              <button type="button" onClick={() => navigate(`/goals/${g.id}`)} style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span style={{ fontSize: 18, fontWeight: 700 }}>{g.name}</span>
                  <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--accent-text)' }}>{g.isMain ? 'Main goal' : ''}</span>
                </div>
                <div style={{ height: 8, borderRadius: 4, background: 'var(--line)', margin: '12px 0 8px' }}>
                  <div style={{ width: `${pct}%`, height: '100%', borderRadius: 4, background: 'var(--accent)' }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>
                  <span>{`${pct}% · ${formatWholeDT(saved, { unit: false })} / ${formatWholeDT(g.target)}`}</span>
                  <span>{d ? format(parseISO(`${d}-01`), 'MMM yyyy') : '—'}</span>
                </div>
              </button>
              {!g.isMain && (
                <button type="button" onClick={() => void makeMain(g.id)} style={{ marginTop: 12, height: 36, padding: '0 14px', borderRadius: 999, border: '1px solid var(--line)', background: 'var(--card)', font: '600 14px Inter, sans-serif', cursor: 'pointer' }}>
                  Make main
                </button>
              )}
            </section>
          )
        })}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16 }}>
        <button type="button" onClick={() => setSheet('new')} style={{ ...PRIMARY, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icon name="plus" size={20} />New goal
        </button>
        {pool > 0 && (
          <button type="button" onClick={() => setSheet('move')} style={{ ...PRIMARY, background: 'var(--card)', color: 'var(--ink)', border: '1px solid var(--line)' }}>
            Move from unassigned
          </button>
        )}
        <button type="button" onClick={() => navigate('/savings/reconcile')} style={{ ...PRIMARY, background: 'none', color: 'var(--accent-text)' }}>
          Fix balance
        </button>
      </div>

      <Sheet open={sheet === 'new'} onClose={close} title="New goal">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input aria-label="Goal name" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} style={FIELD} />
          <input aria-label="Target" placeholder="Target in DT" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} style={FIELD} />
          {error && <p role="alert" style={{ margin: 0, color: 'var(--loss-text)', fontSize: 14 }}>{error}</p>}
          <button type="button" onClick={() => void guarded(createGoal)} disabled={busy} style={PRIMARY}>Create goal</button>
        </div>
      </Sheet>
      <Sheet open={sheet === 'move'} onClose={close} title="Move from unassigned">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ margin: 0, color: 'var(--muted)' }}>{`${formatWholeDT(pool)} unassigned`}</p>
          <select aria-label="Goal" value={moveGoal || goals[0]?.id} onChange={(e) => setMoveGoal(e.target.value)} style={FIELD}>
            {goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <input aria-label="Move amount" placeholder="Amount in DT" inputMode="decimal" value={moveAmount} onChange={(e) => setMoveAmount(e.target.value)} style={FIELD} />
          {error && <p role="alert" style={{ margin: 0, color: 'var(--loss-text)', fontSize: 14 }}>{error}</p>}
          <button type="button" onClick={() => void guarded(move)} disabled={busy} style={PRIMARY}>Move</button>
        </div>
      </Sheet>
    </main>
  )
}
