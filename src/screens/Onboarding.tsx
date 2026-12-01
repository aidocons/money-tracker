import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/schema'
import { repo } from '../db/repo'
import { parseDT } from '../domain/money'
import { nowLocalISO } from '../domain/time'
import { weekStartOf } from '../domain/weeks'
import { reachedMilestones } from '../domain/goals'

const FIELD = { width: '100%', boxSizing: 'border-box', height: 52, borderRadius: 12, border: '1px solid var(--line)', padding: '0 14px', font: '500 17px Inter, sans-serif', background: '#fff' } as const
const PRIMARY = { height: 52, borderRadius: 14, border: 0, background: 'var(--accent-text)', color: '#fff', font: '700 16px Inter, sans-serif', cursor: 'pointer', width: '100%' } as const
const GHOST = { height: 44, border: 0, background: 'none', color: 'var(--muted)', font: '600 15px Inter, sans-serif', cursor: 'pointer', width: '100%' } as const
const LABEL = { display: 'block', fontSize: 14, fontWeight: 600, color: 'var(--muted)', margin: '16px 0 6px' } as const

function needsInstall(): boolean {
  if (typeof navigator === 'undefined') return false
  const standalone =
    (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches) ||
    !!(navigator as unknown as { standalone?: boolean }).standalone
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
  return ios && !standalone
}

function ShareIcon() {
  return (
    <svg width="72" height="72" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12M8 7l4-4 4 4" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  )
}

export default function Onboarding() {
  const navigate = useNavigate()
  const [step, setStep] = useState<1 | 2 | 3 | 4>(() => (needsInstall() ? 1 : 2))
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [saved, setSaved] = useState('')
  const [budget, setBudget] = useState('')
  const [planned, setPlanned] = useState('')
  const [error, setError] = useState('')
  const busy = useRef(false)
  const [started, setStarted] = useState(false)
  // Navigate only once the committed onboarded flag is visible, so App's gate never sees a stale false.
  const onboarded = useLiveQuery(async () => (await db.settings.get('settings'))?.onboarded === true, [])
  useEffect(() => {
    if (started && onboarded) navigate('/', { replace: true })
  }, [started, onboarded, navigate])

  function nextFromGoal() {
    const t = parseDT(target)
    const s = saved === '' ? 0 : parseDT(saved)
    if (!name.trim()) return setError('Name your goal')
    if (t === null || t <= 0) return setError('Enter a target above 0')
    if (s === null) return setError('Enter what you have saved so far')
    setError('')
    setStep(3)
  }

  function nextFromBudget() {
    const b = parseDT(budget)
    const p = planned === '' ? 0 : parseDT(planned)
    if (b === null || b <= 0) return setError('Enter a monthly spending budget')
    if (p === null) return setError('Enter your planned monthly savings')
    setError('')
    setStep(4)
  }

  async function start() {
    if (busy.current) return
    busy.current = true
    try {
      const t = parseDT(target)!
      const s = saved === '' ? 0 : parseDT(saved)!
      const b = parseDT(budget)!
      const p = planned === '' ? 0 : parseDT(planned)!
      const now = nowLocalISO()
      const goalId = crypto.randomUUID()
      // Milestones the starting balance already reaches are never celebrated and earn no rich night.
      const pre = reachedMilestones(s, t)
      await db.transaction('rw', [db.goals, db.savings, db.budgetChanges, db.settings, db.categories], async () => {
        await db.goals.add({ id: goalId, name: name.trim(), target: t, isMain: true, savingsShare: 100, celebrated: pre, preReached: pre, createdAt: now, updatedAt: now })
        if (s > 0) {
          await db.savings.add({ id: crypto.randomUUID(), goalId, type: 'start', amount: s, at: now, createdAt: now, updatedAt: now })
        }
        await db.budgetChanges.add({ id: crypto.randomUUID(), monthlyBudget: b, effectiveFrom: weekStartOf(now), createdAt: now })
        await repo.seedDefaults()
        const cur = await repo.getSettings()
        await db.settings.put({ ...cur, plannedMonthlySavings: p, onboarded: true })
      })
      setStarted(true)
    } catch {
      setError('Could not save. Try again.')
      busy.current = false
    }
  }

  const bars = (
    <div aria-hidden="true" style={{ display: 'flex', gap: 6, margin: '8px 0 6px' }}>
      {[1, 2, 3, 4].map((n) => (
        <span key={n} style={{ flex: 1, height: 4, borderRadius: 2, background: n <= step ? 'var(--accent)' : 'var(--line)' }} />
      ))}
    </div>
  )
  const h1 = { margin: '16px 0 6px', fontSize: 28, fontWeight: 800 } as const
  const sub = { margin: 0, fontSize: 16, color: 'var(--muted)' } as const
  const err = error ? <p role="alert" style={{ color: 'var(--loss-text)', fontSize: 14, fontWeight: 500 }}>{error}</p> : null

  return (
    <main className="screen" style={{ paddingBottom: 40 }}>
      {bars}
      <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 600 }}>Step {step} of 4</span>

      {step === 1 && (
        <section>
          <h1 style={h1}>Add Goalpost to your Home Screen</h1>
          <p style={sub}>It works offline and opens like a real app.</p>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, margin: '32px 0', color: 'var(--accent-text)' }}>
            <ShareIcon />
            <span style={{ fontSize: 17, fontWeight: 600, color: 'var(--ink)' }}>Tap Share → Add to Home Screen</span>
          </div>
          <button type="button" style={PRIMARY} onClick={() => setStep(2)}>Next</button>
          <button type="button" style={GHOST} onClick={() => setStep(2)}>Skip</button>
        </section>
      )}

      {step === 2 && (
        <section>
          <h1 style={h1}>What are you saving for?</h1>
          <p style={sub}>Pick one thing. Every dinar you waste gets measured against it.</p>
          <label htmlFor="ob-name" style={LABEL}>Goal</label>
          <input id="ob-name" style={FIELD} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Car" />
          <label htmlFor="ob-target" style={LABEL}>Target</label>
          <input id="ob-target" style={FIELD} inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="DT" />
          <label htmlFor="ob-saved" style={LABEL}>Already saved</label>
          <input id="ob-saved" style={FIELD} inputMode="decimal" value={saved} onChange={(e) => setSaved(e.target.value)} placeholder="DT" />
          <p style={{ fontSize: 13, color: 'var(--muted)' }}>Money you already have counts toward the goal, not toward your pace. No fake progress.</p>
          {err}
          <button type="button" style={PRIMARY} onClick={nextFromGoal}>Next</button>
        </section>
      )}

      {step === 3 && (
        <section>
          <h1 style={h1}>Your monthly plan</h1>
          <p style={sub}>You can change both later in Budget.</p>
          <label htmlFor="ob-budget" style={LABEL}>Monthly spending budget</label>
          <input id="ob-budget" style={FIELD} inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="DT" />
          <label htmlFor="ob-planned" style={LABEL}>Planned monthly savings</label>
          <input id="ob-planned" style={FIELD} inputMode="decimal" value={planned} onChange={(e) => setPlanned(e.target.value)} placeholder="DT" />
          {err}
          <div style={{ height: 16 }} />
          <button type="button" style={PRIMARY} onClick={nextFromBudget}>Next</button>
          <button type="button" style={GHOST} onClick={() => { setError(''); setStep(2) }}>Back</button>
        </section>
      )}

      {step === 4 && (
        <section>
          <h1 style={h1}>You are set</h1>
          <p style={sub}>Notifications come later</p>
          {err}
          <div style={{ height: 24 }} />
          <button type="button" style={PRIMARY} onClick={start}>Start</button>
        </section>
      )}
    </main>
  )
}
