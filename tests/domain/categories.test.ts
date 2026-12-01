import { describe, expect, it } from 'vitest'
import type { Category } from '../../src/db/schema'
import { orderByRecency } from '../../src/domain/categories'

const c = (id: string, createdAt: string, lastUsedAt?: string): Category => ({
  id, name: id, kind: 'spend', createdAt, updatedAt: createdAt, lastUsedAt,
})
describe('orderByRecency', () => {
  it('puts the latest used first and new categories after used ones', () => {
    const input = [c('new2', '2026-03-01'), c('old', '2026-01-01', '2026-05-01T10:00:00'), c('new1', '2026-02-01'), c('recent', '2026-01-02', '2026-06-01T10:00:00')]
    const out = orderByRecency(input)
    expect(out.map((x) => x.id)).toEqual(['recent', 'old', 'new1', 'new2'])
    expect(input[0].id).toBe('new2')
  })
})
