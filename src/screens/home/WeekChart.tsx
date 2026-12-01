import { format, parseISO } from 'date-fns'
import type { WeekResult } from '../../domain/weekResults'
import { formatDT } from '../../domain/money'
import Card from '../../ui/Card'

const dt = (m: number) => Math.round(m / 1000)

export default function WeekChart({ results, limit }: { results: WeekResult[]; limit: number }) {
  const weeks = results.slice(-8)
  const scale = limit > 0 ? 64 / limit : 0
  const limitLabel = formatDT(limit)
  return (
    <Card style={{ margin: '12px 16px 0', padding: '18px 20px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <figure aria-label={`Spent per week, last 8 weeks, against the ${limitLabel} limit`} style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <figcaption style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>Spent per week</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 500, color: 'var(--muted)' }}>
            <span style={{ width: 14, height: 0, borderTop: '1px solid var(--faint)' }} />
            {limitLabel} limit
          </span>
        </figcaption>
        <div style={{ position: 'relative', height: 100, borderBottom: '1px solid var(--line)' }}>
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 64, borderTop: '1px solid var(--faint)' }} />
          <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', alignItems: 'end' }}>
            {weeks.map((w, i) => {
              const now = i === weeks.length - 1
              const over = w.over > 0
              const h = Math.min(86, Math.round(dt(w.spent) * scale))
              const tip = now
                ? `This week so far: ${formatDT(w.spent)}`
                : `Week of ${format(parseISO(w.weekStart), 'd MMM')}: ${formatDT(w.spent)}`
              return (
                <div key={w.weekStart} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 3, height: '100%' }}>
                  <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--loss-text)', height: 13 }}>
                    {over ? `+${dt(w.over)}` : ''}
                  </span>
                  <div
                    title={tip}
                    style={{
                      width: 20, maxWidth: 20, height: h, borderRadius: '4px 4px 0 0',
                      background: over ? '#E5484D' : now ? '#A7F3D0' : 'var(--accent)',
                    }}
                  />
                </div>
              )
            })}
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 500, color: 'var(--muted)' }}>
          <span>{weeks.length >= 8 ? '8 weeks ago' : 'Earlier'}</span>
          <span>This week</span>
        </div>
      </figure>
    </Card>
  )
}
