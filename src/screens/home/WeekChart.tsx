import { format, parseISO } from 'date-fns'
import type { WeekResult } from '../../domain/weekResults'
import { formatDT, formatWholeDT } from '../../domain/money'
import Card from '../../ui/Card'

const PLOT = 86 // px for the tallest reference value

export default function WeekChart({ results }: { results: WeekResult[] }) {
  const weeks = results.slice(-8)
  // The limit is the current week's base allowance (carry-over can push its allowance to 0).
  const limit = weeks.length ? weeks[weeks.length - 1].base : 0
  // Scale against a positive reference so bars never flatten (all values in millimes).
  const ref = Math.max(limit, ...weeks.map((w) => w.base), ...weeks.map((w) => w.spent))
  const scale = ref > 0 ? PLOT / ref : 0
  const limitBottom = Math.round(limit * scale)
  const limitLabel = formatWholeDT(limit)
  // Right-align: the current week is always the last of 8 columns.
  const pad = 8 - weeks.length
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
          {limit > 0 && <div style={{ position: 'absolute', left: 0, right: 0, bottom: limitBottom, borderTop: '1px solid var(--faint)' }} />}
          <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', alignItems: 'end' }}>
            {Array.from({ length: pad }, (_, i) => <div key={`pad-${i}`} data-testid="week-col" />)}
            {weeks.map((w, i) => {
              const now = i === weeks.length - 1
              const over = w.over > 0
              const h = Math.min(PLOT, Math.round(w.spent * scale))
              const tip = now
                ? `This week so far: ${formatDT(w.spent)}`
                : `Week of ${format(parseISO(w.weekStart), 'd MMM')}: ${formatDT(w.spent)}`
              return (
                <div key={w.weekStart} data-testid="week-col" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 3, height: '100%' }}>
                  <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--loss-text)', height: 13 }}>
                    {over ? formatWholeDT(w.over, { mode: 'ceil', sign: true, unit: false }) : ''}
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
