import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { addDays, format, parseISO } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/schema'
import { DEFAULT_SETTINGS, repo } from '../db/repo'
import { formatWholeDT } from '../domain/money'
import { nowLocalISO } from '../domain/time'
import { goalPace, goalSaved, projectedDate } from '../domain/goals'
import { streak, sweepDue, taxDue } from '../domain/weekResults'
import { buildFacts, templateRoast } from '../domain/roast'
import { useWeeks } from '../hooks/useWeeks'
import Icon from '../ui/Icon'

const card = { background: 'var(--card)', borderRadius: 'var(--radius-card)', boxShadow: 'var(--shadow-card)' } as const

function range(weekStart: string): string {
  const a = parseISO(weekStart)
  const b = addDays(a, 6)
  return a.getMonth() === b.getMonth()
    ? `${format(a, 'd')} – ${format(b, 'd MMM')}`
    : `${format(a, 'd MMM')} – ${format(b, 'd MMM')}`
}

function daySeed(weekStart: string): number {
  const [y, m, d] = weekStart.split('-').map(Number)
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000)
}

const buttonStyle = (bg: string) =>
  ({ height: 56, borderRadius: 16, border: 0, background: bg, color: '#fff', font: '700 17px Inter, sans-serif', cursor: 'pointer', width: '100%' }) as const

export default function Review() {
  const { weekStart } = useParams()
  const navigate = useNavigate()
  const { results, loading } = useWeeks()
  const data = useLiveQuery(async () => {
    const [goals, savings, transactions, categories, settings] = await Promise.all([
      db.goals.toArray(), db.savings.toArray(), db.transactions.toArray(), db.categories.toArray(), db.settings.get('settings'),
    ])
    return { goals, savings, transactions, categories, settings: settings ?? DEFAULT_SETTINGS }
  }, [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (loading || !data) return <main className="screen" />

  const closed = results.filter((r) => r.closed)
  const idx = weekStart ? results.findIndex((r) => r.weekStart === weekStart && r.closed) : closed.length ? results.indexOf(closed[closed.length - 1]) : -1
  if (idx < 0) {
    return (
      <main className="screen">
        <h1 style={{ margin: '34px 0 0', fontSize: 22, fontWeight: 700 }}>Review</h1>
        <p style={{ color: 'var(--muted)', fontSize: 16 }}>Your first review lands next Monday.</p>
      </main>
    )
  }

  const r = results[idx]
  const next = results[idx + 1]
  const { goals, savings, transactions, categories, settings } = data
  const today = nowLocalISO().slice(0, 10)
  const active = goals.filter((g) => !g.archivedAt)
  const goal = active.find((g) => g.isMain) ?? active[0]
  const pace = goal ? goalPace(goal, savings, settings, today) : 0
  const facts = buildFacts(r, { categories, goal, pace, results, transactions, settings })
  const roast = templateRoast(facts, settings.tone, daySeed(r.weekStart))
  const over = r.over > 0
  const toSweep = sweepDue(r)
  const toTax = taxDue(r)
  const showSweep = !!goal && toSweep > 0
  const showTax = !!goal && toTax > 0
  const catName = new Map(categories.map((c) => [c.id, c.name]))
  const cats = r.byCategory.slice(0, 4)
  const max = cats[0]?.amount || 1

  const dateText = goal
    ? (() => {
        const proj = projectedDate(goal, goalSaved(goal.id, savings), pace, today)
        const d = facts.goalDays
        const delta = d === 0 ? 'No change' : `${d > 0 ? '+' : '−'}${Math.abs(d)} ${Math.abs(d) === 1 ? 'day' : 'days'}`
        return `${delta}${proj ? ` · ${format(parseISO(`${proj}-01`), 'MMM yyyy')}` : ''}`
      })()
    : ''
  const st = streak(results.slice(0, idx + 1))
  const rows: { label: string; value: string; color: string }[] = []
  const budgetRow = next ? { label: 'Next week’s budget', value: formatWholeDT(next.allowance), color: over ? 'var(--loss-text)' : 'var(--ink)' } : null
  const goalRow = goal ? { label: `${goal.name} date`, value: dateText, color: over ? 'var(--loss-text)' : 'var(--accent-text)' } : null
  const streakRow = { label: 'Streak', value: st === 0 ? 'Back to 0' : `${st} ${st === 1 ? 'week' : 'weeks'}`, color: 'var(--ink)' }
  for (const x of over ? [budgetRow, goalRow, streakRow] : [goalRow, streakRow, budgetRow]) if (x) rows.push(x)

  async function settle(write: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    try {
      await write()
    } catch {
      setError('Could not save. Try again.')
    } finally {
      setBusy(false)
    }
  }
  const sweep = () => settle(() => db.transaction('rw', db.savings, () =>
    repo.addSavings({ goalId: goal!.id, type: 'sweep', amount: toSweep, at: nowLocalISO(), weekStart: r.weekStart })))
  const pay = () => settle(() => db.transaction('rw', db.savings, () =>
    repo.addSavings({ goalId: goal!.id, type: 'tax', amount: toTax, at: nowLocalISO(), weekStart: r.weekStart })))

  const verdictColor = over ? 'var(--loss-text)' : 'var(--accent-text)'
  const nothingToSettle = !showSweep && !showTax
  return (
    <main className="screen" style={{ paddingLeft: 0, paddingRight: 0, paddingTop: 0 }}>
      <header style={{ padding: '62px 36px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>{facts.weekLabel} review</h1>
          <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--muted)' }}>{range(r.weekStart)}</span>
        </div>
        <span style={{ fontSize: 13, fontWeight: 600, background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 999, padding: '6px 12px', textTransform: 'capitalize' }}>{settings.tone}</span>
      </header>

      <section aria-label="Verdict" style={{ padding: '28px 36px 0', display: 'flex', alignItems: 'center', gap: 16 }}>
        <span style={{ width: 56, height: 56, borderRadius: 16, background: over ? 'var(--loss-soft, #FEE4E2)' : 'var(--accent-soft)', color: verdictColor, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name={over ? 'alert' : 'check'} size={28} />
        </span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 36, lineHeight: '40px', fontWeight: 800, letterSpacing: '-0.03em', color: verdictColor }}>
            {over ? `${formatWholeDT(r.over, { mode: 'ceil' })} over` : `${formatWholeDT(r.leftover)} saved`}
          </span>
          <span style={{ fontSize: 15, fontWeight: 500, color: 'var(--muted)' }}>{formatWholeDT(r.spent, { unit: false })} of {formatWholeDT(r.allowance)} spent</span>
        </div>
      </section>

      <section aria-label="Coach's review" style={{ ...card, margin: '24px 16px 0', padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p style={{ margin: 0, fontSize: 17, lineHeight: '26px', fontWeight: 500 }}>{roast}</p>
        <span style={{ fontSize: 13, color: 'var(--muted)' }}>Your coach · based on this week's numbers</span>
        {facts.emergenciesThisMonth > facts.emergencyLimit && (
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>{facts.emergenciesThisMonth} "emergencies" this month.</span>
        )}
      </section>

      {cats.length > 0 && (
        <section aria-label="Where it went" style={{ ...card, margin: '12px 16px 0', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Where it went</h2>
          {cats.map((c) => (
            <div key={c.categoryId} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}>
                <span style={{ fontWeight: 500 }}>{catName.get(c.categoryId) ?? 'Other'}</span>
                <span style={{ fontWeight: 600 }}>{formatWholeDT(c.amount)}</span>
              </div>
              <div style={{ height: 8, borderRadius: 4, background: 'var(--line)' }}>
                <div style={{ width: `${Math.round((c.amount / max) * 100)}%`, height: '100%', borderRadius: 4, background: over ? 'var(--ink)' : 'var(--accent)' }} />
              </div>
            </div>
          ))}
        </section>
      )}

      <section aria-label="What it means" style={{ ...card, margin: '12px 16px 0', padding: '4px 20px' }}>
        {rows.map((x, i) => (
          <div key={x.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 56, borderBottom: i < rows.length - 1 ? '1px solid var(--rule)' : 0 }}>
            <span style={{ fontSize: 15, fontWeight: 500 }}>{x.label}</span>
            <span style={{ fontSize: 15, fontWeight: 700, color: x.color }}>{x.value}</span>
          </div>
        ))}
      </section>

      <div style={{ padding: '20px 16px 32px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {error && <p role="alert" style={{ margin: 0, color: 'var(--loss-text)', fontSize: 14, fontWeight: 600 }}>{error}</p>}
        {showSweep && (
          <button type="button" disabled={busy} onClick={sweep} style={buttonStyle('var(--accent-text)')}>
            Move {formatWholeDT(toSweep)} to {goal!.name}
          </button>
        )}
        {showTax && (
          <button type="button" disabled={busy} onClick={pay} style={buttonStyle('var(--ink)')}>
            Pay {formatWholeDT(toTax, { mode: 'ceil' })} overspend tax
          </button>
        )}
        {!goal && (toSweep > 0 || toTax > 0) && (
          <p style={{ margin: 0, color: 'var(--muted)', fontSize: 15 }}>Set a goal to move leftovers.</p>
        )}
        {(over || nothingToSettle) && (
          <button type="button" onClick={() => navigate('/')} style={buttonStyle(over ? 'var(--ink)' : 'var(--accent-text)')}>
            Got it
          </button>
        )}
      </div>
    </main>
  )
}
