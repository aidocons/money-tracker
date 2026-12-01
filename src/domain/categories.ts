import type { Category } from '../db/schema'

/** lastUsedAt desc, then never-used by createdAt asc. Returns a new array. */
export function orderByRecency(cats: Category[]): Category[] {
  const used = cats.filter((c) => c.lastUsedAt).sort((a, b) => (a.lastUsedAt! < b.lastUsedAt! ? 1 : a.lastUsedAt! > b.lastUsedAt! ? -1 : 0))
  const unused = cats.filter((c) => !c.lastUsedAt).sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0))
  return [...used, ...unused]
}
