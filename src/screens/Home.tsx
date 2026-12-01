import { useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { format, parseISO, subDays } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Transaction } from '../db/schema'
import { DEFAULT_SETTINGS } from '../db/repo'
import { formatDT, formatWholeDT, wholeDT } from '../domain/money'
import { nowLocalISO } from '../domain/time'
import { weekDays } from '../domain/weeks'
import { goalDays, goalPace, goalSaved, projectedDate } from '../domain/goals'
import { deferredWeeks, weekNeedingVideo } from '../domain/videos'
import { useWeeks } from '../hooks/useWeeks'
import { sweepDue, taxDue } from '../domain/weekResults'
import WeekChart from './home/WeekChart'
import Card from '../ui/Card'
import Icon from '../ui/Icon'

function dayLabel(key: string, today: string): string {
  if (key === today) return 'Today'
  if (key === format(subDays(parseISO(today), 1), 'yyyy-MM-dd')) return 'Yesterday'
  return format(parseISO(key), 'EEE d MMM')
}

export default function Home() {
  const { current, results, loading } = useWeeks()
  const data = useLiveQuery(async () => {
    const [goals, savings, transactions, categories, settings] = await Promise.all([
      db.goals.toArray(),
      db.savings.toArray(),
      db.transactions.toArray(),
      db.categories.toArray(),
      db.settings.get('settings'),
    ])
    return { goals, savings, transactions, categories, settings: settings ?? DEFAULT_SETTINGS }
  }, [])
  const navigate = useNavigate()
  const redirected = useRef(false)

  // One-time redirect to the overspend video, else the latest closed week's review when it still needs settling.
  useEffect(() => {
    if (loading || !data || redirected.current) return
    // The overspend video takes priority over the settle redirect.
    const deferred = deferredWeeks()
    const videoWeek = weekNeedingVideo(results.filter((r) => !deferred.includes(r.weekStart)))
    if (videoWeek) {
      redirected.current = true
      navigate(`/overspend/${videoWeek}`, { replace: true })
      return
    }
    const last = [...results].reverse().find((r) => r.closed)
    if (!last || (sweepDue(last) <= 0 && taxDue(last) <= 0)) return
    redirected.current = true
    void (async () => {
      const settledAt = await db.transaction('rw', db.weekMeta, () =>
        db.weekMeta.get(last.weekStart).then((meta) => {
          if (meta?.settledAt) return null
          const at = nowLocalISO()
          return db.weekMeta
            .put({ videoPlayed: false, ...meta, weekStart: last.weekStart, settledAt: at })
            .then(() => at)
        }),
      )
      if (settledAt) navigate(`/review/${last.weekStart}`, { replace: true })
    })()
  }, [loading, data, results, navigate])

  if (loading || !data) return <main className="screen" />

  const now = nowLocalISO()
  const today = now.slice(0, 10)
  const { goals, savings, transactions, categories, settings } = data

  // This week
  const days = weekDays(current.weekStart)
  const elapsed = days.filter((d) => d <= today).length
  const remaining = 7 - elapsed + 1
  const left = current.left
  const shownLeft = wholeDT(Math.max(0, left))
  let status: string
  let statusColor = 'var(--accent-text)'
  if (left > 0) status = `On track · ${formatWholeDT(left / remaining)} a day till Sunday`
  else if (current.over > 0) {
    status = `${formatWholeDT(current.over, { mode: 'ceil' })} over`
    statusColor = 'var(--loss-text)'
  } else status = '0 DT a day till Sunday'

  // Main goal
  const active = goals.filter((g) => !g.archivedAt)
  const goal = active.find((g) => g.isMain) ?? active[0]
  let goalCard = null
  if (goal) {
    const saved = goalSaved(goal.id, savings)
    const pace = goalPace(goal, savings, settings, today)
    const pct = goal.target > 0 ? Math.min(100, Math.floor((saved * 100) / goal.target)) : 0
    const proj = projectedDate(goal, saved, pace, today)
    const over = current.over > 0
    const days_ = goalDays(over ? current.over : Math.max(0, left), pace)
    goalCard = (
      <Link
        to={`/goals/${goal.id}`}
        aria-label={`Main goal: ${goal.name}`}
        style={{
          textDecoration: 'none', color: 'inherit', margin: '24px 16px 0', background: 'var(--card)',
          borderRadius: 'var(--radius-card)', padding: '18px 20px', boxShadow: 'var(--shadow-card)',
          display: 'flex', flexDirection: 'column', gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Icon name="car" size={22} />
          </span>
          <span style={{ fontSize: 17, fontWeight: 700, flexGrow: 1 }}>{goal.name}</span>
          <span style={{ fontSize: 17, fontWeight: 700 }}>{pct}%</span>
        </div>
        <div style={{ height: 8, borderRadius: 4, background: 'var(--line)', overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', borderRadius: 4, background: 'var(--accent)' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 500, color: 'var(--muted)' }}>
          <span>{formatWholeDT(saved, { unit: false })} / {formatWholeDT(goal.target)}</span>
          <span>
            {proj ? format(parseISO(`${proj}-01`), 'MMM yyyy') : '—'}{' '}
            {days_ > 0 && (
              <span style={{ color: over ? 'var(--loss-text)' : 'var(--accent-text)', fontWeight: 600 }}>
                {over ? `+${days_}d` : `−${days_}d`}
              </span>
            )}
          </span>
        </div>
      </Link>
    )
  } else {
    goalCard = (
      <Link
        to="/goals?new=1"
        style={{
          textDecoration: 'none', color: 'inherit', margin: '24px 16px 0', background: 'var(--card)',
          borderRadius: 'var(--radius-card)', padding: '18px 20px', boxShadow: 'var(--shadow-card)',
          display: 'flex', alignItems: 'center', gap: 12, fontSize: 17, fontWeight: 700,
        }}
      >
        <Icon name="plus" size={22} />
        Set your first goal
      </Link>
    )
  }

  // Spend groups
  const catName = new Map(categories.map((c) => [c.id, c.name]))
  const cutoff = format(subDays(parseISO(today), 6), 'yyyy-MM-dd')
  const spends = transactions
    .filter((t) => t.kind === 'spend' && t.at.slice(0, 10) >= cutoff && t.at.slice(0, 10) <= today)
    .sort((a, b) => (a.at < b.at ? 1 : -1))
  const byDay = new Map<string, Transaction[]>()
  for (const t of spends) {
    const k = t.at.slice(0, 10)
    byDay.set(k, [...(byDay.get(k) ?? []), t])
  }
  const groups = [...byDay.entries()].slice(0, 3)

  return (
    <main className="screen" style={{ paddingLeft: 0, paddingRight: 0, paddingTop: 0 }}>
      <section aria-label="This week" style={{ padding: '64px 36px 0', display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 500, color: 'var(--muted)' }}>Left this week</span>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
          <span data-testid="left-number" style={{ fontSize: 80, lineHeight: '84px', fontWeight: 800, letterSpacing: '-0.04em' }}>
            {shownLeft}
          </span>
          <span style={{ fontSize: 24, fontWeight: 700, color: 'var(--muted)' }}>/ {formatWholeDT(current.allowance)}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, marginTop: 18 }}>
          {days.map((d, i) => (
            <div key={d} data-filled={i < elapsed} style={{ height: 6, borderRadius: 3, background: i < elapsed ? 'var(--accent)' : 'var(--line)' }} />
          ))}
        </div>
        <span style={{ fontSize: 15, fontWeight: 500, color: statusColor, marginTop: 12 }}>{status}</span>
      </section>

      {goalCard}
      <WeekChart results={results} />

      {byDay.has(today) ? null : (
        <p style={{ margin: '28px 36px 0', color: 'var(--muted)', fontSize: 15 }}>Nothing logged today.</p>
      )}
      {groups.map(([key, items]) => {
        const label = dayLabel(key, today)
        const total = items.reduce((s, t) => s + t.amount, 0)
        return (
          <section key={key} aria-label={`${label} spends`} style={{ margin: '28px 16px 0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '0 20px 10px' }}>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--muted)' }}>{label}</h2>
              <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--muted)' }}>{formatDT(-total)}</span>
            </div>
            <Card style={{ padding: '4px 20px' }}>
              {items.map((t, i) => {
                const cat = catName.get(t.categoryId) ?? 'Other'
                const tag = t.outside === 'emergency' ? ' · Emergency' : t.outside === 'bill' ? ' · Bill' : ''
                return (
                  <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 56, borderBottom: i < items.length - 1 ? '1px solid var(--rule)' : 0 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ fontSize: 16, fontWeight: 500 }}>{t.note || cat}</span>
                      <span style={{ fontSize: 13, color: 'var(--muted)' }}>{t.note ? `${cat} · ` : ''}{t.at.slice(11, 16)}{tag}</span>
                    </div>
                    <span style={{ fontSize: 16, fontWeight: 600 }}>{formatDT(-t.amount)}</span>
                  </div>
                )
              })}
            </Card>
          </section>
        )
      })}
      <Link to="/history" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 48, margin: '16px 16px 0', fontSize: 15, fontWeight: 600, textDecoration: 'none', color: 'var(--accent-text)' }}>
        See all spends
      </Link>
    </main>
  )
}
