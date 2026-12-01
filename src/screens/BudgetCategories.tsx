import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Category } from '../db/schema'
import { repo } from '../db/repo'
import { nowLocalISO } from '../domain/time'
import Icon from '../ui/Icon'
import Sheet from '../ui/Sheet'

const FIELD = { width: '100%', boxSizing: 'border-box', height: 48, borderRadius: 12, border: '1px solid var(--line)', padding: '0 14px', font: '500 16px Inter, sans-serif', marginBottom: 10 } as const
const BTN = { height: 48, borderRadius: 14, border: 0, background: 'var(--accent-text)', color: '#fff', font: '700 16px Inter, sans-serif', cursor: 'pointer', width: '100%', marginBottom: 8 } as const
const isOther = (c: Category) => c.name.toLowerCase() === 'other'

export default function BudgetCategories() {
  const navigate = useNavigate()
  const cats = useLiveQuery(() => db.categories.toArray(), [])
  const [editing, setEditing] = useState<Category | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (!cats) return <main className="screen" />

  const close = () => { setEditing(null); setError('') }
  async function guarded(fn: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try { await fn(); close() } catch { setError('Could not save. Try again.') } finally { setBusy(false) }
  }

  function rename() {
    const c = editing!
    const n = name.trim()
    if (!n) { setError('Name cannot be empty'); return }
    if (cats!.some((k) => k.id !== c.id && k.kind === c.kind && k.name.toLowerCase() === n.toLowerCase())) {
      setError('That name is already used'); return
    }
    return guarded(async () => { await db.categories.update(c.id, { name: n, updatedAt: nowLocalISO() }) })
  }

  function remove() {
    const c = editing!
    if (isOther(c)) return
    return guarded(async () => {
      await db.transaction('rw', db.categories, db.transactions, async () => {
        const all = await db.categories.toArray()
        const other = all.find((k) => k.kind === c.kind && isOther(k))
        const otherId = other ? other.id : await repo.addCategory('Other', c.kind)
        await db.transactions.where('categoryId').equals(c.id).modify({ categoryId: otherId, updatedAt: nowLocalISO() })
        await db.categories.delete(c.id)
      })
    })
  }

  const group = (kind: Category['kind'], title: string) => (
    <section aria-label={title} style={{ marginTop: 20 }}>
      <h2 style={{ margin: '0 20px 10px', fontSize: 15, fontWeight: 600, color: 'var(--muted)' }}>{title}</h2>
      <div style={{ background: 'var(--card)', borderRadius: 24, boxShadow: 'var(--shadow-card)', padding: '4px 20px' }}>
        {cats.filter((c) => c.kind === kind).map((c, i, all) => (
          <button key={c.id} type="button" onClick={() => { setEditing(c); setName(c.name); setError('') }}
            style={{ display: 'flex', width: '100%', minHeight: 52, alignItems: 'center', background: 'none', border: 0, borderBottom: i < all.length - 1 ? '1px solid var(--rule)' : 0, font: '500 16px Inter, sans-serif', color: 'var(--ink)', textAlign: 'left', cursor: 'pointer', padding: 0 }}>
            {c.name}
          </button>
        ))}
      </div>
    </section>
  )

  return (
    <main className="screen" style={{ paddingBottom: 110 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <button type="button" aria-label="Back" onClick={() => navigate('/budget')} style={{ border: 0, background: 'none', width: 44, height: 44, color: 'var(--ink)', cursor: 'pointer' }}>
          <Icon name="back" />
        </button>
        <h1 style={{ margin: '12px 0', fontSize: 28, fontWeight: 800 }}>Categories</h1>
      </div>
      {group('spend', 'Spending')}
      {group('income', 'Income')}
      <Sheet open={editing !== null} onClose={close} title="Edit category">
        <input aria-label="Category name" style={FIELD} value={name} onChange={(e) => setName(e.target.value)} />
        {error && <p role="alert" style={{ color: 'var(--loss-text)', margin: '0 0 8px' }}>{error}</p>}
        <button type="button" style={BTN} disabled={busy} onClick={rename}>Save</button>
        {editing && !isOther(editing) && (
          <button type="button" style={{ ...BTN, background: 'var(--card)', color: 'var(--loss-text)', border: '1px solid var(--line)' }} disabled={busy} onClick={remove}>Delete</button>
        )}
      </Sheet>
    </main>
  )
}
