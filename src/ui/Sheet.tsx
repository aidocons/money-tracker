import type { ReactNode } from 'react'
import Icon from './Icon'

export default function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  if (!open) return null
  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(17,24,39,.4)',
        display: 'flex',
        alignItems: 'flex-end',
        zIndex: 50,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxHeight: '85vh',
          overflowY: 'auto',
          background: 'var(--card)',
          borderRadius: '24px 24px 0 0',
          padding: '20px 20px calc(20px + var(--safe-bottom))',
        }}
      >
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            style={{ border: 0, background: 'none', color: 'var(--muted)', cursor: 'pointer' }}
          >
            <Icon name="close" />
          </button>
        </header>
        {children}
      </div>
    </div>
  )
}
