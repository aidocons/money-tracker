import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Settings as SettingsT } from '../db/schema'
import { mergeSettings, repo } from '../db/repo'
import { formatDT, parseDT } from '../domain/money'
import { nowLocalISO } from '../domain/time'
import { exportBackup, importBackup, parseBackup, type BackupData } from '../domain/backup'
import Icon from '../ui/Icon'
import Sheet from '../ui/Sheet'
import Switch from '../ui/Switch'

const CARD = { margin: '8px 16px 0', background: 'var(--card)', borderRadius: 24, boxShadow: 'var(--shadow-card)', padding: '4px 20px' } as const
const ROW = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: 56, width: '100%', background: 'none', border: 0, padding: 0, font: 'inherit', color: 'inherit', textAlign: 'left', cursor: 'pointer', gap: 12 } as const
const RULE = { borderBottom: '1px solid var(--rule)' } as const
const GROUP = { margin: '24px 20px 0', fontSize: 13, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.04em' } as const
const FIELD = { width: '100%', boxSizing: 'border-box', height: 48, borderRadius: 12, border: '1px solid var(--line)', padding: '0 14px', font: '500 16px Inter, sans-serif', marginBottom: 10 } as const
const PRIMARY = { height: 48, borderRadius: 14, border: 0, background: 'var(--accent-text)', color: '#fff', font: '700 16px Inter, sans-serif', cursor: 'pointer', width: '100%' } as const
const DANGER = { ...PRIMARY, background: 'var(--loss-text)' } as const
const GHOST = { height: 44, border: 0, background: 'none', color: 'var(--muted)', font: '600 15px Inter, sans-serif', cursor: 'pointer', width: '100%', marginTop: 4 } as const
const SUB = { fontSize: 13, color: 'var(--muted)' } as const

const TONES = ['gentle', 'direct', 'brutal'] as const
const label = (t: string) => t[0].toUpperCase() + t.slice(1)
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

type Open = null | 'rich' | 'limit' | 'import'

export default function Settings() {
  const navigate = useNavigate()
  const settings = useLiveQuery(async () => mergeSettings(await db.settings.get('settings')), []) 
  const [open, setOpen] = useState<Open>(null)
  const [value, setValue] = useState('')
  const [pct, setPct] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState<BackupData | null>(null)
  const busy = useRef(false)
  const fileRef = useRef<HTMLInputElement>(null)
  if (!settings) return <main className="screen" />

  async function patch(p: Partial<SettingsT>) {
    try {
      await repo.getSettings()
      await db.settings.update('settings', p)
    } catch {
      setNotice('Could not save. Try again.')
    }
  }
  const close = () => { setOpen(null); setError(''); setValue('') }

  function savePct() {
    const n = Math.round(Number(pct))
    const v = Number.isFinite(n) ? clamp(n, 5, 50) : settings!.overspendTax.percent
    setPct(null)
    return patch({ overspendTax: { ...settings!.overspendTax, percent: v } })
  }

  async function saveSheet() {
    if (busy.current) return
    if (open === 'rich') {
      const v = parseDT(value)
      if (v === null || v <= 0) return setError('Enter an amount above 0')
      busy.current = true
      await patch({ splurgeAmount: v })
    } else {
      const n = Number(value)
      if (!Number.isInteger(n) || n < 1 || n > 20) return setError('Enter a number from 1 to 20')
      busy.current = true
      await patch({ emergencyLimit: n })
    }
    busy.current = false
    close()
  }

  async function doExport() {
    if (busy.current) return
    busy.current = true
    try {
      const blob = await exportBackup()
      const name = `goalpost-backup-${nowLocalISO().slice(0, 10)}.json`
      const file = new File([blob], name, { type: 'application/json' })
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }) } catch { /* cancelled */ }
      } else {
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = name
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
    } catch {
      setNotice('Could not export. Try again.')
    } finally {
      busy.current = false
    }
  }

  async function onFile(f: File | undefined) {
    if (!f) return
    setNotice('')
    let text: string
    try { text = await f.text() } catch { return setNotice('That file is not valid JSON.') }
    const r = parseBackup(text)
    if (fileRef.current) fileRef.current.value = ''
    if (!r.ok) return setNotice(r.error)
    setPending(r.data)
    setOpen('import')
  }

  async function doImport() {
    if (!pending || busy.current) return
    busy.current = true
    try {
      await importBackup(pending)
      setPending(null)
      close()
      setNotice('Backup restored.')
      navigate('/', { replace: true })
    } catch {
      setError('Could not import. Nothing was changed.')
    } finally {
      busy.current = false
    }
  }

  const notifyRow = (title: string, sub: string, last = false) => (
    <div style={{ ...ROW, cursor: 'default', opacity: 0.5, ...(last ? {} : RULE) }} aria-disabled="true">
      <span>
        <span style={{ display: 'block', fontSize: 16, fontWeight: 500 }}>{title}</span>
        <span style={SUB}>{sub} · Available after server setup</span>
      </span>
    </div>
  )

  return (
    <main className="screen" style={{ paddingBottom: 110 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <button type="button" aria-label="Back" onClick={() => navigate(-1)} style={{ width: 44, height: 44, border: 0, background: 'none', color: 'var(--ink)', cursor: 'pointer' }}>
          <Icon name="back" />
        </button>
        <h1 style={{ margin: '12px 0', fontSize: 28, fontWeight: 800 }}>Settings</h1>
      </div>

      <h2 style={GROUP}>Coach</h2>
      <section aria-label="Coach" style={CARD}>
        <div style={{ ...ROW, cursor: 'default', ...RULE }}>
          <span style={{ fontSize: 16, fontWeight: 500 }}>Tone</span>
          <div role="radiogroup" aria-label="Tone" style={{ display: 'flex', background: 'var(--line)', borderRadius: 10, padding: 2 }}>
            {TONES.map((t) => (
              <button
                key={t} type="button" role="radio" aria-checked={settings.tone === t}
                onClick={() => patch({ tone: t })}
                style={{ border: 0, borderRadius: 8, padding: '6px 12px', font: '600 14px Inter, sans-serif', cursor: 'pointer', background: settings.tone === t ? '#fff' : 'transparent', color: settings.tone === t ? 'var(--ink)' : 'var(--muted)' }}
              >{label(t)}</button>
            ))}
          </div>
        </div>
        <div style={{ ...ROW, cursor: 'default', ...RULE }}>
          <span>
            <span style={{ display: 'block', fontSize: 16, fontWeight: 500 }}>Overspend tax</span>
            <span style={SUB}>Owe {settings.overspendTax.percent}% extra to savings when you go over</span>
          </span>
          <Switch label="Overspend tax" checked={settings.overspendTax.on} onChange={(on) => patch({ overspendTax: { ...settings.overspendTax, on } })} />
        </div>
        {settings.overspendTax.on && (
          <div style={{ ...ROW, cursor: 'default', ...RULE }}>
            <label htmlFor="tax-pct" style={{ fontSize: 16, fontWeight: 500 }}>Tax percent (5 to 50)</label>
            <input
              id="tax-pct" type="number" inputMode="numeric" min={5} max={50} step={1}
              value={pct ?? String(settings.overspendTax.percent)}
              onChange={(e) => setPct(e.target.value)}
              onBlur={() => { if (pct !== null) savePct() }}
              style={{ ...FIELD, width: 80, marginBottom: 0, textAlign: 'right' }}
            />
          </div>
        )}
        <button type="button" style={{ ...ROW, ...RULE }} onClick={() => { setValue(String(settings.splurgeAmount / 1000)); setOpen('rich') }}>
          <span>
            <span style={{ display: 'block', fontSize: 16, fontWeight: 500 }}>Rich night</span>
            <span style={SUB}>Unlocked at each milestone</span>
          </span>
          <span style={{ fontSize: 16, fontWeight: 600 }}>{formatDT(settings.splurgeAmount)}</span>
        </button>
        <button type="button" style={ROW} onClick={() => { setValue(String(settings.emergencyLimit)); setOpen('limit') }}>
          <span style={{ fontSize: 16, fontWeight: 500 }}>Emergency limit</span>
          <span style={{ fontSize: 16, fontWeight: 600 }}>{settings.emergencyLimit} a month</span>
        </button>
      </section>

      <h2 style={GROUP}>Notifications</h2>
      <section aria-label="Notifications" style={CARD}>
        {notifyRow('Monday review', settings.notify.reviewTime)}
        {notifyRow('Mid-week warning', settings.notify.midweek)}
        {notifyRow('Daily reminder', `${settings.notify.dailyTime} · Log today's spends`, true)}
      </section>

      <h2 style={GROUP}>Data</h2>
      <section aria-label="Data" style={CARD}>
        <button type="button" style={{ ...ROW, ...RULE }} onClick={doExport}>
          <span style={{ fontSize: 16, fontWeight: 500 }}>Export backup</span>
          <span style={SUB}>JSON</span>
        </button>
        <button type="button" style={ROW} onClick={() => fileRef.current?.click()}>
          <span style={{ fontSize: 16, fontWeight: 500 }}>Import backup</span>
        </button>
        <input
          ref={fileRef} type="file" accept="application/json,.json" aria-label="Backup file" hidden
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </section>
      {notice && <p role="status" style={{ margin: '12px 20px 0', fontSize: 14, fontWeight: 500, color: 'var(--muted)' }}>{notice}</p>}

      <p style={{ margin: '24px 20px 0', fontSize: 13, color: 'var(--muted)' }}>
        Your spends stay on this phone. Only weekly totals go to the server.
      </p>

      <Sheet open={open === 'rich' || open === 'limit'} onClose={close} title={open === 'rich' ? 'Rich night amount' : 'Emergency limit'}>
        <label htmlFor="settings-value" style={{ ...SUB, display: 'block', marginBottom: 6 }}>
          {open === 'rich' ? 'Amount in DT' : 'Outside-budget spends per month'}
        </label>
        <input id="settings-value" style={FIELD} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        {error && <p role="alert" style={{ color: 'var(--loss-text)', fontSize: 14 }}>{error}</p>}
        <button type="button" style={PRIMARY} onClick={saveSheet}>Save</button>
      </Sheet>

      <Sheet open={open === 'import'} onClose={() => { setPending(null); close() }} title="Replace everything on this phone?">
        <p style={{ ...SUB, marginTop: 0 }}>This backup will overwrite all your current data. It cannot be undone.</p>
        {error && <p role="alert" style={{ color: 'var(--loss-text)', fontSize: 14 }}>{error}</p>}
        <button type="button" style={DANGER} onClick={doImport}>Replace</button>
        <button type="button" style={GHOST} onClick={() => { setPending(null); close() }}>Cancel</button>
      </Sheet>
    </main>
  )
}
