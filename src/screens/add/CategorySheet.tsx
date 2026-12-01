import { useState } from 'react'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import type { Category } from '../../db/schema'
import { orderByRecency } from '../../domain/categories'
import { nowLocalISO } from '../../domain/time'
import Sheet from '../../ui/Sheet'

export function relativeUsed(lastUsedAt: string | undefined, now: string): string {
  if (!lastUsedAt) return ''
  const d = Math.max(0, differenceInCalendarDays(parseISO(now), parseISO(lastUsedAt)))
  if (d === 0) return 'Today'
  if (d === 1) return 'Yesterday'
  if (d < 7) return `${d} days ago`
  if (d < 14) return 'Last week'
  if (d < 60) return `${Math.floor(d / 7)} weeks ago`
  return `${Math.floor(d / 30)} months ago`
}

export default function CategorySheet({
  open, onClose, categories, selectedId, onPick, onAdd,
}: {
  open: boolean
  onClose: () => void
  categories: Category[]
  selectedId: string | undefined
  onPick: (id: string) => void
  onAdd: (name: string) => void | Promise<void>
}) {
  const [draft, setDraft] = useState('')
  const name = draft.trim()
  const duplicate = categories.some((c) => c.name.toLowerCase() === name.toLowerCase())
  const canAdd = name !== '' && !duplicate
  const now = nowLocalISO()
  return (
    <Sheet open={open} onClose={onClose} title="Categories">
      <div style={{ display: 'flex', gap: 8 }}>
        <label style={{ flexGrow: 1, display: 'flex', alignItems: 'center', height: 46, padding: '0 14px', borderRadius: 14, background: 'var(--page)' }}>
          <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>New category name</span>
          <input
            type="text"
            placeholder="New category"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            style={{ border: 0, outline: 'none', width: '100%', font: '500 16px Inter, sans-serif', color: 'var(--ink)', background: 'transparent', caretColor: 'var(--accent)' }}
          />
        </label>
        <button
          type="button"
          data-add
          disabled={!canAdd}
          onClick={async () => {
            await onAdd(name)
            setDraft('')
          }}
          style={{ height: 46, padding: '0 18px', border: 0, borderRadius: 14, background: canAdd ? 'var(--accent-text)' : 'var(--faint)', color: '#fff', font: '700 15px Inter, sans-serif', cursor: canAdd ? 'pointer' : 'default' }}
        >
          Add
        </button>
      </div>
      <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--muted)', marginTop: 18 }}>Recently used</span>
      <div style={{ marginTop: 4 }}>
        {orderByRecency(categories).map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onPick(c.id)}
            style={{ width: '100%', height: 52, border: 0, borderBottom: '1px solid var(--rule)', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 0, cursor: 'pointer', color: 'var(--ink)', fontFamily: 'inherit' }}
          >
            <span style={{ fontSize: 16, fontWeight: 500 }}>{c.name}</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--muted)' }}>
              {relativeUsed(c.lastUsedAt, now)}
              {c.id === selectedId && (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#047857" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-label="Selected"><path d="M5 12.5 10 17 19 7" /></svg>
              )}
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  )
}
