import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { format } from 'date-fns'
import { db, type FixedCost } from '../db/schema'
import { DEFAULT_SETTINGS, repo } from '../db/repo'
import { formatDT, formatWholeDT, parseDT } from '../domain/money'
import { nowLocalISO } from '../domain/time'
import { baseAllowance, budgetOn, daysInMonth, weekStartOf } from '../domain/weeks'
import { avgIncome3m, budgetCheck } from '../domain/budgetCheck'
import Icon from '../ui/Icon'
import Sheet from '../ui/Sheet'
import FixedCostSheet, { type FixedCostInput } from './budget/FixedCostSheet'

const FIELD = { width: '100%', boxSizing: 'border-box', height: 48, borderRadius: 12, border: '1px solid var(--line)', padding: '0 14px', font: '500 16px Inter, sans-serif', marginBottom: 10 } as const
const PRIMARY = { height: 48, borderRadius: 14, border: 0, background: 'var(--accent-text)', color: '#fff', font: '700 16px Inter, sans-serif', cursor: 'pointer', width: '100%' } as const
const CARD = { margin: '12px 16px 0', background: 'var(--card)', borderRadius: 24, boxShadow: 'var(--shadow-card)', padding: '4px 20px' } as const
const ROW = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: 56, width: '100%', background: 'none', border: 0, padding: 0, font: 'inherit', color: 'inherit', textAlign: 'left', cursor: 'pointer' } as const
const whole = (m: number) => formatWholeDT(m, { unit: false })
const dtInput = (m: number) => String(m / 1000)

type Sheet_ = null | 'budget' | 'savings' | 'split' | { cost: FixedCost | null }

function dueDate(c: FixedCost, today: string): string {
  const ym = today.slice(0, 7)
  const day = Math.min(c.dueDay, daysInMonth(`${ym}-01`))
  return `${ym}-${String(day).padStart(2, '0')}`
}

function status(c: FixedCost, today: string, paidAt?: string) {
  if (paidAt) return { text: `Paid · ${format(new Date(+paidAt.slice(0, 4), +paidAt.slice(5, 7) - 1, +paidAt.slice(8, 10)), 'd MMM')}`, color: 'var(--accent-text)' }
  const due = dueDate(c, today)
  const ms = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
  const n = Math.round((ms(due) - ms(today)) / 86400000)
  if (n >= 0 && n <= 5) return { text: n === 0 ? 'Due today' : `Due in ${n} ${n === 1 ? 'day' : 'days'}`, color: 'var(--amber)' }
  return { text: `Due ${format(new Date(+due.slice(0, 4), +due.slice(5, 7) - 1, +due.slice(8, 10)), 'd MMM')}`, color: 'var(--muted)' }
}

export default function Budget() {
  const navigate = useNavigate()
  const data = useLiveQuery(async () => ({
    changes: await db.budgetChanges.toArray(),
    fixed: await db.fixedCosts.toArray(),
    txs: await db.transactions.toArray(),
    goals: await db.goals.toArray(),
    settings: (await db.settings.get('settings')) ?? DEFAULT_SETTINGS,
  }), [])
  const [sheet, setSheet] = useState<Sheet_>(null)
  const [busy, setBusy] = useState(false)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [shares, setShares] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  if (!data) return <main className="screen" />

  const { changes, fixed, txs, goals, settings } = data
  const today = nowLocalISO().slice(0, 10)
  const month = today.slice(0, 7)
  const budget = budgetOn(today, changes)
  const weekly = baseAllowance(weekStartOf(today), changes)
  const income = avgIncome3m(txs, today)
  const fixedTotal = fixed.reduce((s, c) => s + c.amount, 0)
  const savings = settings.plannedMonthlySavings
  const check = budgetCheck({ avgIncome: income, fixed: fixedTotal, budget, savings })
  const activeGoals = goals.filter((g) => !g.archivedAt)

  const paidAt = (id: string) =>
    txs.filter((t) => t.fixedCostId === id && t.at.slice(0, 7) === month).map((t) => t.at).sort()[0]

  const segs = [
    { name: 'Fixed costs', value: fixedTotal, color: '#6B7280' },
    { name: 'Spending', value: budget, color: '#F59E0B' },
    { name: 'Savings', value: savings, color: '#10B981' },
    { name: 'Unassigned', value: Math.max(0, check.unassigned), color: '#D1D5DB' },
  ]
  const segTotal = segs.reduce((s, x) => s + x.value, 0)

  const close = () => { setSheet(null); setError(''); setAmount(''); setReason('') }
  async function guarded(fn: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try { await fn(); close() } catch { setError('Could not save. Try again.') } finally { setBusy(false) }
  }

  function saveBudget() {
    const v = parseDT(amount)
    if (v === null || v <= 0) { setError('Enter a monthly budget'); return }
    return guarded(async () => {
      await db.budgetChanges.add({
        id: crypto.randomUUID(), monthlyBudget: v, effectiveFrom: today,
        reason: reason.trim() || undefined, createdAt: nowLocalISO(),
      })
    })
  }

  function saveSavings() {
    const v = parseDT(amount)
    if (v === null) { setError('Enter an amount'); return }
    return guarded(async () => {
      await repo.getSettings()
      await db.settings.update('settings', { plannedMonthlySavings: v })
    })
  }

  const shareVal = (id: string, fallback: number) => (shares[id] ?? String(fallback))
  const shareTotal = activeGoals.reduce((s, g) => s + (Number(shareVal(g.id, g.savingsShare)) || 0), 0)
  const sharesValid = activeGoals.every((g) => {
    const n = Number(shareVal(g.id, g.savingsShare))
    return Number.isInteger(n) && n >= 0
  }) && shareTotal === 100
  const saveShares = () => guarded(async () => {
    const now = nowLocalISO()
    await db.transaction('rw', db.goals, async () => {
      for (const g of activeGoals) {
        await db.goals.update(g.id, { savingsShare: Number(shareVal(g.id, g.savingsShare)), updatedAt: now })
      }
    })
  })

  const saveCost = (c: FixedCost | null, v: FixedCostInput) => guarded(async () => {
    const now = nowLocalISO()
    if (c) await db.fixedCosts.update(c.id, { ...v, updatedAt: now })
    else await db.fixedCosts.add({ id: crypto.randomUUID(), ...v, createdAt: now, updatedAt: now })
  })
  const deleteCost = (c: FixedCost) => guarded(async () => { await db.fixedCosts.delete(c.id) })
  const markPaid = (c: FixedCost) => guarded(async () => {
    await db.transaction('rw', db.transactions, db.categories, db.fixedCosts, async () => {
      if (!(await db.fixedCosts.get(c.id))) return
      if ((await db.transactions.toArray()).some((t) => t.fixedCostId === c.id && t.at.slice(0, 7) === month)) return
      const other = (await db.categories.toArray()).find((k) => k.kind === 'spend' && k.name.toLowerCase() === 'other')
      const catId = other ? other.id : await repo.addCategory('Other', 'spend')
      await repo.addTransaction({
        kind: 'spend', amount: c.amount, categoryId: catId, at: nowLocalISO(),
        outside: 'bill', fixedCostId: c.id, note: c.name,
      })
    })
  })

  const openBudget = () => { setAmount(dtInput(budget)); setSheet('budget') }
  const sheetCost = typeof sheet === 'object' && sheet ? sheet.cost : null
  const cardTitle = { fontSize: 15, fontWeight: 600 } as const

  return (
    <main className="screen" style={{ paddingBottom: 110 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h1 style={{ margin: '12px 0', fontSize: 28, fontWeight: 800 }}>Budget</h1>
        <Link to="/settings" aria-label="Settings" style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink)' }}>
          <Icon name="gear" size={22} />
        </Link>
      </div>

      <section aria-label="Spending budget" style={{ padding: '8px 4px 0' }}>
        <span style={{ fontSize: 15, fontWeight: 500, color: 'var(--muted)' }}>Monthly spending budget</span>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
          <span style={{ fontSize: 56, lineHeight: '60px', fontWeight: 800, letterSpacing: '-0.04em' }}>{whole(budget)}</span>
          <span style={{ fontSize: 20, fontWeight: 700, color: 'var(--muted)' }}>DT</span>
          <button type="button" onClick={openBudget} style={{ marginLeft: 'auto', border: 0, background: 'none', color: 'var(--accent-text)', font: '600 15px Inter, sans-serif', cursor: 'pointer' }}>Edit</button>
        </div>
        <span style={{ fontSize: 15, fontWeight: 500, color: 'var(--accent-text)' }}>About {whole(weekly)} DT a week</span>
      </section>

      <figure aria-label="Where this month's income goes" style={{ ...CARD, margin: '24px 16px 0', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <figcaption style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={cardTitle}>Where {whole(income)} DT goes</span>
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>avg income, 3 months</span>
        </figcaption>
        <div aria-hidden="true" style={{ height: 12, borderRadius: 6, overflow: 'hidden', display: 'flex', gap: 2 }}>
          {segs.filter((s) => s.value > 0).map((s) => (
            <div key={s.name} style={{ width: `${(s.value / segTotal) * 100}%`, background: s.color }} />
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px 16px' }}>
          {segs.map((s) => (
            <div key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: s.color, flexShrink: 0 }} />
              <span style={{ fontSize: 14, color: '#374151', flexGrow: 1 }}>{s.name}</span>
              <span style={{ fontSize: 14, fontWeight: 600 }}>{whole(s.value)}</span>
            </div>
          ))}
        </div>
        {income === 0 ? (
          <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--muted)' }}>Log your income to check the plan.</span>
        ) : check.ok ? (
          <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--accent-text)' }}>It adds up. {whole(check.unassigned)} DT unassigned.</span>
        ) : (
          <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--loss-text)' }}>{formatWholeDT(-check.unassigned, { mode: 'ceil' })} short. Something has to give.</span>
        )}
      </figure>

      <section aria-label="Savings plan" style={CARD}>
        <button type="button" style={{ ...ROW, borderBottom: '1px solid var(--rule)' }} onClick={() => { setAmount(dtInput(savings)); setSheet('savings') }}>
          <span style={{ fontSize: 16, fontWeight: 500 }}>Planned savings</span>
          <span style={{ fontSize: 16, fontWeight: 600 }}>{formatDT(savings)} / month</span>
        </button>
        <button type="button" style={ROW} onClick={() => { setShares({}); setSheet('split') }}>
          <span style={{ fontSize: 16, fontWeight: 500 }}>Split</span>
          <span style={{ fontSize: 15, color: 'var(--muted)' }}>
            {activeGoals.length === 0 ? 'No goals' : activeGoals.map((g) => `${g.name} ${g.savingsShare}%`).join(' · ')}
          </span>
        </button>
      </section>

      <section aria-label="Fixed costs" style={{ margin: '28px 16px 0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '0 20px 10px' }}>
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--muted)' }}>Fixed costs</h2>
          <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--muted)' }}>{formatDT(fixedTotal)} / month</span>
        </div>
        <div style={{ background: 'var(--card)', borderRadius: 24, boxShadow: 'var(--shadow-card)', padding: '4px 20px' }}>
          {fixed.map((c, i) => {
            const st = status(c, today, paidAt(c.id))
            return (
              <button key={c.id} type="button" aria-label={`${c.name}, ${st.text}`} onClick={() => setSheet({ cost: c })}
                style={{ ...ROW, minHeight: 58, borderBottom: i < fixed.length - 1 ? '1px solid var(--rule)' : 0 }}>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontSize: 16, fontWeight: 500 }}>{c.name}</span>
                  <span style={{ fontSize: 13, color: st.color }}>{st.text}</span>
                </span>
                <span style={{ fontSize: 16, fontWeight: 600 }}>{formatDT(c.amount)}</span>
              </button>
            )
          })}
          <button type="button" style={{ ...ROW, minHeight: 52, color: 'var(--accent-text)', fontWeight: 600, fontSize: 16 }} onClick={() => setSheet({ cost: null })}>
            Add fixed cost
          </button>
        </div>
      </section>

      <button type="button" onClick={() => navigate('/budget/categories')}
        style={{ ...ROW, ...CARD, margin: '12px 16px 32px', width: 'calc(100% - 32px)', boxSizing: 'border-box', padding: '0 20px', fontSize: 16, fontWeight: 500 }}>
        Categories
        <span style={{ color: 'var(--faint)', display: 'flex', transform: 'rotate(-90deg)' }}><Icon name="chevron-down" size={20} /></span>
      </button>

      <Sheet open={sheet === 'budget'} onClose={close} title="Edit budget">
        <input aria-label="Monthly budget" placeholder="Monthly budget (DT)" inputMode="decimal" style={FIELD} value={amount} onChange={(e) => setAmount(e.target.value)} />
        <input aria-label="Reason" placeholder="Reason (optional)" style={FIELD} value={reason} onChange={(e) => setReason(e.target.value)} />
        {error && <p role="alert" style={{ color: 'var(--loss-text)', margin: '0 0 8px' }}>{error}</p>}
        <button type="button" style={PRIMARY} disabled={busy} onClick={saveBudget}>Save</button>
      </Sheet>

      <Sheet open={sheet === 'savings'} onClose={close} title="Planned savings">
        <input aria-label="Planned monthly savings" placeholder="Per month (DT)" inputMode="decimal" style={FIELD} value={amount} onChange={(e) => setAmount(e.target.value)} />
        {error && <p role="alert" style={{ color: 'var(--loss-text)', margin: '0 0 8px' }}>{error}</p>}
        <button type="button" style={PRIMARY} disabled={busy} onClick={saveSavings}>Save</button>
      </Sheet>

      <Sheet open={sheet === 'split'} onClose={close} title="Savings split">
        {activeGoals.length === 0 && <p style={{ color: 'var(--muted)' }}>No goals yet</p>}
        {activeGoals.map((g) => (
          <label key={g.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 10, fontSize: 16, fontWeight: 500 }}>
            {g.name}
            <input aria-label={`${g.name} share %`} inputMode="numeric" style={{ ...FIELD, width: 90, marginBottom: 0 }}
              value={shareVal(g.id, g.savingsShare)} onChange={(e) => setShares({ ...shares, [g.id]: e.target.value })} />
          </label>
        ))}
        {activeGoals.length > 0 && !sharesValid && <p role="alert" style={{ color: 'var(--loss-text)', margin: '0 0 8px' }}>Shares must add up to 100%</p>}
        {error && <p role="alert" style={{ color: 'var(--loss-text)', margin: '0 0 8px' }}>{error}</p>}
        <button type="button" style={{ ...PRIMARY, opacity: sharesValid && !busy ? 1 : 0.5 }} disabled={!sharesValid || busy} onClick={saveShares}>Save</button>
      </Sheet>

      {typeof sheet === 'object' && sheet && (
        <FixedCostSheet
          key={sheetCost?.id ?? 'new'}
          cost={sheetCost}
          paid={sheetCost ? paidAt(sheetCost.id) !== undefined : false}
          busy={busy}
          onClose={close}
          onSave={(v) => saveCost(sheetCost, v)}
          onDelete={() => sheetCost && deleteCost(sheetCost)}
          onMarkPaid={() => sheetCost && markPaid(sheetCost)}
        />
      )}
    </main>
  )
}
