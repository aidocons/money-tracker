import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../src/db/schema'
import { DEFAULT_SETTINGS, repo } from '../../src/db/repo'
import { exportBackup, importBackup, parseBackup } from '../../src/domain/backup'

const stamp = '2026-11-01T00:00:00'

async function seed() {
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: true, tone: 'brutal' })
  await repo.seedDefaults()
  const cat = (await db.categories.toArray())[0]
  await db.transactions.add({ id: 't1', kind: 'spend', amount: 12500, categoryId: cat.id, at: '2026-11-02T10:00:00', createdAt: stamp, updatedAt: stamp })
  await db.savings.add({ id: 's1', goalId: 'g1', type: 'start', amount: 1000000, at: stamp, createdAt: stamp, updatedAt: stamp })
  await db.goals.add({ id: 'g1', name: 'Car', target: 30000000, isMain: true, savingsShare: 100, createdAt: stamp, updatedAt: stamp })
  await db.fixedCosts.add({ id: 'f1', name: 'Rent', amount: 450000, dueDay: 1, createdAt: stamp, updatedAt: stamp })
  await db.budgetChanges.add({ id: 'b1', monthlyBudget: 520000, effectiveFrom: '2026-01-01', createdAt: stamp })
  await db.weekMeta.add({ weekStart: '2026-11-02', videoPlayed: true })
}

describe('backup', () => {
  beforeEach(seed)

  it('parseBackup rejects invalid JSON and wrong app without touching data', async () => {
    const before = await db.transactions.count()
    for (const bad of [
      'not json',
      JSON.stringify({ app: 'other', version: 1, tables: {} }),
      JSON.stringify({ app: 'goalpost', version: 2, tables: {} }),
      JSON.stringify({ app: 'goalpost', version: 1, tables: { transactions: [] } }),
    ]) {
      const r = parseBackup(bad)
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.error.length).toBeGreaterThan(5)
    }
    expect(await db.transactions.count()).toBe(before)
  })

  it('export then import round-trips all tables', async () => {
    const blob = await exportBackup()
    const text = await blob.text()
    const snapshot: Record<string, unknown[]> = {}
    for (const t of db.tables) snapshot[t.name] = await t.toArray()
    await Promise.all(db.tables.map((t) => t.clear()))
    await db.transactions.add({ id: 'junk', kind: 'spend', amount: 1, categoryId: 'x', at: stamp, createdAt: stamp, updatedAt: stamp })

    const r = parseBackup(text)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    await importBackup(r.data)
    for (const t of db.tables) expect(await t.toArray()).toEqual(snapshot[t.name])
    expect(await db.transactions.get('junk')).toBeUndefined()
  })
})
