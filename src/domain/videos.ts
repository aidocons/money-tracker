import type { WeekResult } from './weekResults'

/** Newest week (current or closed) that went over budget and whose video has not played. */
export function weekNeedingVideo(results: WeekResult[]): string | null {
  const hit = [...results].reverse().find((r) => r.over > 0 && !r.videoPlayed)
  return hit ? hit.weekStart : null
}

/** Random entry that differs from `last` whenever more than one entry exists. */
export function pickVideo(manifest: string[], last?: string, rand: () => number = Math.random): string {
  const pool = manifest.length > 1 ? manifest.filter((n) => n !== last) : manifest
  const list = pool.length > 0 ? pool : manifest
  return list[Math.min(list.length - 1, Math.floor(rand() * list.length))]
}

const DEFER_KEY = 'goalpost.videoDeferred'

/** Weeks whose video fell back this session (retry next launch, not next Home mount). */
export function deferredWeeks(): string[] {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(DEFER_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function deferVideo(weekStart: string): void {
  try {
    sessionStorage.setItem(DEFER_KEY, JSON.stringify([...new Set([...deferredWeeks(), weekStart])]))
  } catch {
    /* storage unavailable: behaves like not deferred */
  }
}
