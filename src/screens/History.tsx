import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { addDays, format, parseISO } from 'date-fns'
import { db, type SavingsEntry } from '../db/schema'
import { formatDT } from '../domain/money'
import { weekStartOf } from '../domain/weeks'
import { useWeeks } from '../hooks/useWeeks'
import Icon from '../ui/Icon'

type Filter = 'all' | 'spend' | 'income' | 'savings'
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'spend', label: 'Spends' },
  { id: 'income', label: 'Income' }, { id: 'savings', label: 'Savings' },
]

const whole = (m: number) => Math.floor(m / 1000).toLocaleString('en-US')

function savingsName(s: SavingsEntry): string {
  switch (s.type) {
    case 'transfer': return 'Transfer'
    case 'sweep': return 'Weekly leftover'
    case 'tax': return 'Overspend tax'
    case 'withdrawal': return s.emergency ? 'Withdrawal · Emergency' : 'Withdrawal'
    case 'adjust': return 'Balance adjustment'
    default: return 'Start balance'
  }
}

function weekTitle(weekStart: string, currentStart: string): string {
  const start = parseISO(weekStart)
  const end = addDays(start, 6)
  const sameMonth = start.getMonth() === end.getMonth()
  const range = sameMonth
    ? `${format(start, 'd')}–${format(end, 'd MMM')}`
    : `${format(start, 'd MMM')} – ${format(end, 'd MMM')}`
  if (weekStart === currentStart) return `This week · ${range}`
  if (weekStart === format(addDays(parseISO(currentStart), -7), 'yyyy-MM-dd')) return `Last week · ${range}`
  return `${format(start, 'd MMM')} – ${format(end, 'd MMM')}`
}

interface Row {
  key: string
  at: string
  name: string
  meta: string
  tag?: string
  amount: number
  signed: boolean // show sign / green when positive
  editId?: string
  income?: boolean
}

export default function History() {
  const navigate = useNavigate()
  const { results, current, loading } = useWeeks()
  const data = useLiveQuery(async () => {
    const [transactions, savings, categories] = await Promise.all([
      db.transactions.toArray(), db.savings.toArray(), db.categories.toArray(),
    ])
    return { transactions, savings, categories }
  }, [])
  const [filter, setFilter] = useState<Filter>('all')
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')

  if (loading || !data) return <main className="screen" />

  const catName = new Map(data.categories.map((c) => [c.id, c.name]))
  const q = query.trim().toLowerCase()
  const day = (at: string) => format(parseISO(at), 'EEE d MMM')

  let rows: Row[]
  if (filter === 'savings') {
    rows = data.savings
      .filter((s) => s.type !== 'start')
      .filter((s) => !q || savingsName(s).toLowerCase().includes(q) || (s.reason ?? '').toLowerCase().includes(q))
      .map((s) => ({
        key: s.id, at: s.at, name: savingsName(s), meta: day(s.at), amount: s.amount, signed: true,
      }))
  } else {
    rows = data.transactions
      .filter((t) => filter === 'all' || t.kind === filter)
      .filter((t) => {
        if (!q) return true
        return (t.note ?? '').toLowerCase().includes(q) || (catName.get(t.categoryId) ?? '').toLowerCase().includes(q)
      })
      .map((t) => {
        const cat = catName.get(t.categoryId) ?? 'Uncategorised'
        return {
          key: t.id, at: t.at, name: t.note || cat,
          meta: t.note ? `${day(t.at)} · ${cat}` : day(t.at),
          tag: t.outside === 'emergency' ? 'Emergency' : t.outside === 'bill' ? 'Bill' : undefined,
          amount: t.kind === 'income' ? t.amount : -t.amount, signed: true, editId: t.id, income: t.kind === 'income',
        }
      })
  }

  const groups = new Map<string, Row[]>()
  for (const r of rows.sort((a, b) => (a.at < b.at ? 1 : -1))) {
    const w = weekStartOf(r.at)
    groups.set(w, [...(groups.get(w) ?? []), r])
  }
  const weeks = [...groups.keys()].sort().reverse()
  const resultFor = (w: string) => results.find((r) => r.weekStart === w)

  return (
    <main className="screen" style={{ paddingBottom: 100 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 44 }}>
        <button type="button" aria-label="Back" onClick={() => navigate('/')} style={ICON_BTN}>
          <Icon name="back" size={22} />
        </button>
        <h1 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>History</h1>
        <button
          type="button" aria-label="Search" aria-pressed={searching}
          onClick={() => { setSearching((s) => !s); setQuery('') }} style={ICON_BTN}
        >
          <Icon name="search" size={22} />
        </button>
      </div>

      {searching && (
        <input
          type="search" aria-label="Search history" placeholder="Search note or category" value={query} autoFocus
          onChange={(e) => setQuery(e.target.value)}
          style={{ width: '100%', boxSizing: 'border-box', height: 40, borderRadius: 12, border: '1px solid var(--line)', padding: '0 14px', margin: '8px 0', font: '500 15px Inter, sans-serif' }}
        />
      )}

      <div role="group" aria-label="Filter" style={{ display: 'flex', gap: 8, margin: '12px 0' }}>
        {FILTERS.map((f) => (
          <button
            key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}
            style={{
              height: 34, padding: '0 14px', borderRadius: 999, font: '600 14px Inter, sans-serif', cursor: 'pointer',
              border: `1px solid ${filter === f.id ? 'var(--ink)' : 'var(--line)'}`,
              background: filter === f.id ? 'var(--ink)' : 'var(--card)', color: filter === f.id ? '#fff' : 'var(--ink)',
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {weeks.length === 0 && <p style={{ color: 'var(--muted)', textAlign: 'center', marginTop: 40 }}>Nothing here yet</p>}

      {weeks.map((w) => {
        const r = resultFor(w)
        const list = groups.get(w)!
        const right = filter === 'savings'
          ? formatDT(list.reduce((s, x) => s + x.amount, 0), { sign: true })
          : r ? `${whole(r.spent)} / ${whole(r.allowance)} DT` : ''
        return (
          <section key={w} aria-label={weekTitle(w, current.weekStart)} style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '8px 4px' }}>
              <h2 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>{weekTitle(w, current.weekStart)}</h2>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>{right}</span>
            </div>
            <div style={{ background: 'var(--card)', borderRadius: 20, padding: '0 16px', boxShadow: 'var(--shadow-card)' }}>
              {list.map((row, i) => {
                const positive = row.amount > 0
                const inner = (
                  <>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, minWidth: 0 }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>
                        {row.name}
                        {row.tag && (
                          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', background: 'var(--line)', borderRadius: 6, padding: '2px 6px' }}>{row.tag}</span>
                        )}
                      </span>
                      <span style={{ fontSize: 13, color: 'var(--muted)' }}>{row.meta}</span>
                    </div>
                    <span style={{ fontSize: 16, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: positive ? '#047857' : 'var(--ink)' }}>
                      {positive ? '+' : ''}{formatDT(row.amount)}
                    </span>
                  </>
                )
                const style = {
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', minHeight: 60,
                  border: 0, borderTop: i ? '1px solid var(--rule)' : 0, background: 'none', padding: 0, textAlign: 'left',
                  font: 'inherit', cursor: row.editId ? 'pointer' : 'default',
                } as const
                return row.editId ? (
                  <button key={row.key} type="button" style={style} onClick={() => navigate(`/add?edit=${row.editId}`)}>{inner}</button>
                ) : (
                  <div key={row.key} style={style}>{inner}</div>
                )
              })}
            </div>
          </section>
        )
      })}
    </main>
  )
}

const ICON_BTN = { width: 44, height: 44, border: 0, background: 'none', color: 'var(--ink)', cursor: 'pointer' } as const
