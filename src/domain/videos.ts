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
