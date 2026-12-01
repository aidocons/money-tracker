import { describe, expect, it } from 'vitest'
import { pickVideo, weekNeedingVideo } from '../../src/domain/videos'
import type { WeekResult } from '../../src/domain/weekResults'

const wk = (weekStart: string, over: number, videoPlayed: boolean): WeekResult =>
  ({ weekStart, over, videoPlayed, closed: true }) as WeekResult

describe('weekNeedingVideo', () => {
  it('ignores played weeks', () => {
    expect(weekNeedingVideo([wk('2026-11-16', 5000, true), wk('2026-11-23', 0, false)])).toBeNull()
  })
  it('returns the newest over-budget unplayed week', () => {
    const r = [wk('2026-11-09', 1000, false), wk('2026-11-16', 5000, false), wk('2026-11-23', 0, false)]
    expect(weekNeedingVideo(r)).toBe('2026-11-16')
  })
})

describe('pickVideo', () => {
  it('avoids repeating last', () => {
    const m = ['a.mp4', 'b.mp4', 'c.mp4']
    for (const r of [0, 0.3, 0.5, 0.99]) expect(pickVideo(m, 'b.mp4', () => r)).not.toBe('b.mp4')
  })
  it('handles a single entry', () => {
    expect(pickVideo(['a.mp4'], 'a.mp4')).toBe('a.mp4')
  })
})
