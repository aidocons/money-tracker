import { useRef, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { useNavigate, useParams } from 'react-router-dom'
import { formatDT, formatWholeDT } from '../domain/money'
import { goalDays, goalPace, goalSaved, milestones, nextMilestone, paybackRemaining, projectedDate } from '../domain/goals'
import { nowLocalISO } from '../domain/time'
import { useWeeks } from '../hooks/useWeeks'
import Icon from '../ui/Icon'
import Sheet from '../ui/Sheet'
import { db, type SavingsEntry } from '../db/schema'
import SavedChart from './goal/SavedChart'
import { savingsEntryName } from './goal/names'
import { useGoalsData } from './goal/useGoalsData'

const monthIdx = (ym: string) => +ym.slice(0, 4) * 12 + (+ym.slice(5, 7) - 1)
const DELETABLE: SavingsEntry['type'][] = ['transfer', 'sweep', 'tax']
const SHEET_BTN = { width: '100%', height: 48, border: 0, borderRadius: 14, font: '700 16px Inter, sans-serif', cursor: 'pointer' } as const

export default function GoalDetail() {
  const navigate = useNavigate()
  const { id } = useParams()
  const data = useGoalsData()
  const { current } = useWeeks()
  const [toDelete, setToDelete] = useState<SavingsEntry | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const deleting = useRef(false)
  if (!data) return <main className="screen" />
  const goal = data.goals.find((g) => g.id === id)
  if (!goal) return <main className="screen"><p style={{ color: 'var(--muted)' }}>Goal not found</p></main>

  const today = nowLocalISO().slice(0, 10)
  const mine = data.savings.filter((e) => e.goalId === goal.id).sort((a, b) => (a.at < b.at ? 1 : -1))
  const saved = goalSaved(goal.id, data.savings)
  const pace = goalPace(goal, data.savings, data.settings, today)
  const date = projectedDate(goal, saved, pace, today)
  const pct = Math.max(0, Math.floor(Math.min(100, (saved * 100) / goal.target)))
  const next = nextMilestone(saved, goal.target)
  const remaining = Math.max(0, goal.target - saved)
  const owedLeft = paybackRemaining(goal.id, data.savings)
  const owedTotal = mine.filter((e) => e.type === 'withdrawal' && e.emergency && e.payback).reduce((s, e) => s + Math.abs(e.amount), 0)
  // Fallback is used when there is no full month of history (mirrors goalPace).
  const first = mine.length ? monthIdx(mine.map((e) => e.at).sort()[0]) : Infinity
  const usingFallback = first > monthIdx(today) - 1

  let delta = 0
  if (goal.isMain) {
    delta = current.over > 0 ? goalDays(current.over, pace) : -goalDays(Math.max(0, current.left), pace)
  }

  async function removeEntry() {
    if (!toDelete || deleting.current) return
    deleting.current = true
    try {
      await db.savings.delete(toDelete.id)
      setToDelete(null)
    } catch {
      setDeleteError('Could not delete. Try again.')
    } finally {
      deleting.current = false
    }
  }
  const closeDelete = () => { setToDelete(null); setDeleteError('') }

  const card = { margin: '24px 16px 0', background: 'var(--card)', borderRadius: 24, padding: '18px 20px', boxShadow: 'var(--shadow-card)', display: 'flex', flexDirection: 'column', gap: 6 } as const

  return (
    <main className="screen" style={{ paddingBottom: 100, paddingLeft: 0, paddingRight: 0 }}>
      <div style={{ padding: '0 8px', height: 44, display: 'flex', alignItems: 'center' }}>
        <button type="button" aria-label="Back" onClick={() => navigate('/goals')} style={{ width: 44, height: 44, border: 0, background: 'none', color: 'var(--ink)', cursor: 'pointer' }}>
          <Icon name="back" size={22} />
        </button>
      </div>

      <section aria-label="Progress" style={{ padding: '8px 36px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="car" size={22} />
          </span>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>{goal.name}</h1>
          {goal.isMain && (
            <span style={{ marginLeft: 'auto', fontSize: 13, fontWeight: 600, color: 'var(--accent-text)', background: 'var(--accent-soft)', borderRadius: 999, padding: '5px 10px' }}>Main goal</span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 20 }}>
          <span style={{ fontSize: 56, lineHeight: '60px', fontWeight: 800, letterSpacing: '-0.04em', fontVariantNumeric: 'tabular-nums' }}>{formatWholeDT(saved, { unit: false })}</span>
          <span style={{ fontSize: 20, fontWeight: 700, color: 'var(--muted)' }}>{`/ ${formatWholeDT(goal.target)}`}</span>
        </div>
        <div style={{ position: 'relative', height: 10, borderRadius: 5, background: 'var(--line)', marginTop: 18 }}>
          <div style={{ width: `${pct}%`, height: '100%', borderRadius: 5, background: 'var(--accent)' }} />
          {milestones(saved, goal.target).filter((m) => m.pct < 100).map((m) => (
            <div key={m.pct} style={{ position: 'absolute', top: -3, left: `${m.pct}%`, width: 4, height: 16, borderRadius: 2, marginLeft: -2, background: m.reached ? 'var(--accent-text)' : '#D1D5DB', boxShadow: '0 0 0 2px var(--page)' }} />
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontSize: 13, fontWeight: 500, color: 'var(--muted)' }}>
          <span>{next ? `${pct}% · next milestone ${next}%` : `${pct}%`}</span>
          <span>{`${formatWholeDT(remaining, { mode: 'ceil' })} to go`}</span>
        </div>
        {owedLeft > 0 && (
          <p style={{ margin: '10px 0 0', fontSize: 13, fontWeight: 600, color: 'var(--amber)' }}>
            {`Paid back ${formatWholeDT(owedTotal - owedLeft)} of ${formatWholeDT(owedTotal, { mode: 'ceil' })}`}
          </p>
        )}
      </section>

      <section aria-label="Projected date" style={card}>
        <span style={{ fontSize: 15, fontWeight: 500, color: 'var(--muted)' }}>You get there</span>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em' }}>{date ? format(parseISO(`${date}-01`), 'MMM yyyy') : '—'}</span>
          {date && delta !== 0 && (
            <span style={{ fontSize: 14, fontWeight: 600, color: delta > 0 ? 'var(--loss-text)' : 'var(--accent-text)' }}>
              {`${delta > 0 ? '+' : '−'}${Math.abs(delta)} ${Math.abs(delta) === 1 ? 'day' : 'days'} this week`}
            </span>
          )}
        </div>
        <span style={{ fontSize: 14, lineHeight: '20px', color: 'var(--muted)' }}>
          {date
            ? `At your pace of about ${formatWholeDT(pace)} a month, ${usingFallback ? 'based on your planned savings.' : 'based on the last 3 months.'}`
            : 'Add savings to see a date'}
        </span>
      </section>

      <SavedChart goalId={goal.id} goalName={goal.name} savings={data.savings} today={today} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, margin: '12px 16px 0' }}>
        <button type="button" onClick={() => navigate(`/goals/${goal.id}/add`)} style={{ height: 52, borderRadius: 16, border: 0, background: 'var(--accent-text)', color: '#fff', font: '700 16px Inter, sans-serif', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icon name="plus" size={20} />Add savings
        </button>
        <button type="button" onClick={() => navigate(`/goals/${goal.id}/withdraw`)} style={{ height: 52, borderRadius: 16, border: '1px solid var(--line)', background: 'var(--card)', color: 'var(--ink)', font: '700 16px Inter, sans-serif', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icon name="minus" size={20} />Withdraw
        </button>
      </div>

      <section aria-label="History" style={{ margin: '28px 16px 40px' }}>
        <h2 style={{ margin: 0, padding: '0 20px 10px', fontSize: 15, fontWeight: 600, color: 'var(--muted)' }}>History</h2>
        <div style={{ background: 'var(--card)', borderRadius: 24, padding: '4px 20px', boxShadow: 'var(--shadow-card)' }}>
          {mine.length === 0 && <p style={{ color: 'var(--muted)', textAlign: 'center' }}>Nothing yet</p>}
          {mine.map((e, i) => (
            <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: 58, borderTop: i ? '1px solid var(--rule)' : 0 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 16, fontWeight: 500 }}>{savingsEntryName(e)}</span>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                  {e.reason ? `${e.reason} · ` : ''}{format(parseISO(e.at), 'd MMM')}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ fontSize: 16, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: e.amount > 0 ? '#047857' : 'var(--ink)' }}>
                  {formatDT(e.amount, { sign: true })}
                </span>
                {DELETABLE.includes(e.type) && (
                  <button
                    type="button" aria-label={`Delete ${savingsEntryName(e)}`} onClick={() => setToDelete(e)}
                    style={{ width: 36, height: 36, marginRight: -8, border: 0, background: 'none', color: 'var(--faint)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Icon name="delete" size={18} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <Sheet open={toDelete !== null} onClose={closeDelete} title="Delete this entry?">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {toDelete && (
            <p style={{ margin: '0 0 8px', color: 'var(--muted)', fontSize: 15 }}>
              {`${savingsEntryName(toDelete)} · ${formatDT(toDelete.amount, { sign: true })}`}
            </p>
          )}
          {deleteError && <p role="alert" style={{ margin: 0, color: 'var(--loss-text)', fontSize: 14, fontWeight: 600 }}>{deleteError}</p>}
          <button type="button" style={{ ...SHEET_BTN, background: '#DC2626', color: '#fff' }} onClick={() => void removeEntry()}>Delete</button>
          <button type="button" style={{ ...SHEET_BTN, background: 'transparent', color: 'var(--muted)' }} onClick={closeDelete}>Cancel</button>
        </div>
      </Sheet>
    </main>
  )
}
