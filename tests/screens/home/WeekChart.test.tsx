import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import WeekChart from '../../../src/screens/home/WeekChart'
import type { WeekResult } from '../../../src/domain/weekResults'

const week = (p: Partial<WeekResult>): WeekResult => ({
  weekStart: '2026-11-23', base: 121333, carryIn: 0, allowance: 121333, spent: 0, splurgeUsed: 0, left: 121333,
  over: 0, leftover: 0, carryOut: 0, taxOwed: 0, swept: 0, closed: false, videoPlayed: false, byCategory: [],
  outsideCount: 0, ...p,
})

describe('WeekChart', () => {
  it('a 14 DT week renders a non-zero bar in the last column', () => {
    render(<WeekChart results={[week({ spent: 14000, left: 107333 })]} />)
    const bar = screen.getByTitle('This week so far: 14 DT')
    expect(parseFloat(bar.style.height)).toBeGreaterThan(0)
    const cols = screen.getAllByTestId('week-col')
    expect(cols).toHaveLength(8)
    expect(cols[7]).toContainElement(bar)
    expect(screen.getByText('121 DT limit')).toBeInTheDocument()
  })

  it('a zero allowance after carry-over does not flatten bars', () => {
    const results = [
      week({ weekStart: '2026-11-16', spent: 300000, over: 178667, closed: true }),
      week({ weekStart: '2026-11-23', carryIn: 178667, allowance: 0, spent: 20000, left: -20000, over: 20000 }),
    ]
    render(<WeekChart results={results} />)
    expect(parseFloat(screen.getByTitle('This week so far: 20 DT').style.height)).toBeGreaterThan(0)
    expect(screen.getByText('121 DT limit')).toBeInTheDocument()
  })
})
