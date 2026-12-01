import type { CSSProperties, ReactNode } from 'react'

export default function Card({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <section
      style={{
        background: 'var(--card)',
        borderRadius: 'var(--radius-card)',
        boxShadow: 'var(--shadow-card)',
        padding: 20,
        ...style,
      }}
    >
      {children}
    </section>
  )
}
