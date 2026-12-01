import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../../src/db/schema'
import { repo } from '../../src/db/repo'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('repo', () => {
  it('seedDefaults inserts categories only when empty', async () => {
    await repo.seedDefaults()
    const n = await db.categories.count()
    expect(n).toBe(10)
    await repo.seedDefaults()
    expect(await db.categories.count()).toBe(10)
  })

  it('addTransaction bumps category lastUsedAt', async () => {
    const catId = await repo.addCategory('Coffee', 'spend')
    expect((await db.categories.get(catId))!.lastUsedAt).toBeUndefined()
    const id = await repo.addTransaction({ kind: 'spend', amount: 5000, categoryId: catId, at: '2026-11-30T13:20:00' })
    const cat = await db.categories.get(catId)
    expect(cat!.lastUsedAt).toBeTruthy()
    const t = await db.transactions.get(id)
    expect(t!.createdAt).toBeTruthy()
    expect(t!.updatedAt).toBeTruthy()
  })

  it('update and delete transaction', async () => {
    const catId = await repo.addCategory('Coffee', 'spend')
    const id = await repo.addTransaction({ kind: 'spend', amount: 5000, categoryId: catId, at: '2026-11-30T13:20:00' })
    await repo.updateTransaction(id, { amount: 7000 })
    expect((await db.transactions.get(id))!.amount).toBe(7000)
    await repo.deleteTransaction(id)
    expect(await db.transactions.get(id)).toBeUndefined()
  })

  it('addSavings stores an entry with id and timestamps', async () => {
    const id = await repo.addSavings({ goalId: null, type: 'start', amount: 100000, at: '2026-11-30T13:20:00' })
    const e = await db.savings.get(id)
    expect(e!.amount).toBe(100000)
    expect(e!.createdAt).toBeTruthy()
  })

  it('getSettings creates defaults once', async () => {
    const a = await repo.getSettings()
    expect(a.plannedMonthlySavings).toBe(600000)
    expect(a.tone).toBe('direct')
    expect(a.overspendTax).toEqual({ on: false, percent: 15 })
    expect(a.splurgeAmount).toBe(80000)
    expect(a.emergencyLimit).toBe(4)
    expect(a.notify.dailyReminder).toBe(true)
    const b = await repo.getSettings()
    expect(b).toEqual(a)
    expect(await db.settings.count()).toBe(1)
  })
})
