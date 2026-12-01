import { format, parseISO } from 'date-fns'
import type { SavingsEntry } from '../../db/schema'
import { formatWholeDT } from '../../domain/money'

const W = 318
const H = 120
const whole = (m: number) => formatWholeDT(m, { unit: false })

/** Cumulative saved at the end of each of the last 6 months (ending with `today`'s month). */
export function monthlySeries(goalId: string, savings: SavingsEntry[], today: string) {
  const mine = savings.filter((e) => e.goalId === goalId)
  const y = +today.slice(0, 4)
  const m0 = +today.slice(5, 7) - 1
  return Array.from({ length: 6 }, (_, i) => {
    const idx = y * 12 + m0 - (5 - i)
    const key = `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`
    const total = Math.max(0, mine.filter((e) => e.at.slice(0, 7) <= key).reduce((s, e) => s + e.amount, 0))
    const withdrawn = mine
      .filter((e) => e.type === 'withdrawal' && e.at.slice(0, 7) === key)
      .reduce((s, e) => s + Math.abs(e.amount), 0)
    return { key, label: format(parseISO(`${key}-01`), 'MMM'), total, withdrawn }
  })
}

export default function SavedChart({
  goalId, goalName, savings, today,
}: { goalId: string; goalName: string; savings: SavingsEntry[]; today: string }) {
  const series = monthlySeries(goalId, savings, today)
  const vals = series.map((s) => s.total)
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const x = (i: number) => 6 + (i * (304 - 6)) / 5
  const y = (v: number) => (max === min ? 64 : 100 - ((v - min) / (max - min)) * 66)
  const pts = series.map((s, i) => `${x(i)} ${y(s.total)}`)
  const line = `M${pts.join(' L')}`
  const area = `${line} L${x(5)} 119 L${x(0)} 119 Z`
  const last = series[5]
  return (
    <figure
      aria-label={`Saved toward ${goalName}, last 6 months`}
      style={{ margin: '12px 16px 0', background: 'var(--card)', borderRadius: 24, padding: '18px 20px 14px', boxShadow: 'var(--shadow-card)' }}
    >
      <figcaption style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>Saved over time</figcaption>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Saved grew to ${whole(last.total)} DT`}>
        <line x1="0" y1="119.5" x2={W} y2="119.5" stroke="var(--line)" strokeWidth="1" />
        <path d={area} fill="#10B981" fillOpacity="0.1" />
        <path d={line} fill="none" stroke="#10B981" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {series.map((s, i) =>
          s.withdrawn > 0 ? (
            <g key={s.key}>
              <circle cx={x(i)} cy={y(s.total)} r="4" fill="#E5484D" stroke="#fff" strokeWidth="2" />
              <text x={x(i)} y={y(s.total) + 20} textAnchor="middle" fontSize="11" fontWeight="600" fill="#B42318">
                {`−${whole(s.withdrawn)}`}
              </text>
            </g>
          ) : null,
        )}
        <circle cx={x(5)} cy={y(last.total)} r="5" fill="#10B981" stroke="#fff" strokeWidth="2" />
        <text x={x(5)} y={Math.max(12, y(last.total) - 14)} textAnchor="end" fontSize="12" fontWeight="700" fill="#111827">
          {whole(last.total)}
        </text>
      </svg>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 500, color: 'var(--muted)', padding: '0 2px' }}>
        {series.map((s) => <span key={s.key}>{s.label}</span>)}
      </div>
    </figure>
  )
}
