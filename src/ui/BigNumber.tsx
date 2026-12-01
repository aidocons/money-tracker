import type { CSSProperties } from 'react'

export default function BigNumber({
  value,
  unit = 'DT',
  color = 'var(--ink)',
  style,
}: {
  value: string
  unit?: string
  color?: string
  style?: CSSProperties
}) {
  return (
    <div style={{ color, fontWeight: 700, letterSpacing: '-0.02em', ...style }}>
      <span style={{ fontSize: 56, lineHeight: 1 }}>{value}</span>
      {unit && <span style={{ fontSize: 20, marginLeft: 6, fontWeight: 600 }}>{unit}</span>}
    </div>
  )
}
