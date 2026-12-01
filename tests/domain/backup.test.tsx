import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../../src/App'
import Settings from '../../src/screens/Settings'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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

  async function tweaked(fn: (d: any) => void) {
    const d = JSON.parse(await (await exportBackup()).text())
    fn(d)
    return JSON.stringify(d)
  }

  it('empty settings: import normalises, onboarded true, no onboarding redirect', async () => {
    const r = parseBackup(await tweaked((d) => { d.tables.settings = [] }))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    await importBackup(r.data)
    const rows = await db.settings.toArray()
    expect(rows).toHaveLength(1)
    expect(rows[0].onboarded).toBe(true)
    render(<MemoryRouter initialEntries={['/goals']}><App /></MemoryRouter>)
    expect(await screen.findByRole('link', { name: 'Home' })).toBeInTheDocument()
    expect(screen.queryByText('What are you saving for?')).toBeNull()
  })

  it('rejects more than one settings row', async () => {
    const r = parseBackup(await tweaked((d) => { d.tables.settings.push({ id: 'x' }) }))
    expect(r.ok).toBe(false)
  })

  it('settings row missing overspendTax/notify still renders Settings', async () => {
    await db.settings.put({ id: 'settings', tone: 'direct', onboarded: true } as any)
    render(<MemoryRouter><Settings /></MemoryRouter>)
    expect(await screen.findByText('Overspend tax')).toBeInTheDocument()
    expect(screen.getAllByText(/Available after server setup/)[0]).toBeInTheDocument()
  })

  it('rejects invalid rows naming the table', async () => {
    for (const fn of [
      (d: any) => { d.tables.transactions[0].amount = 1.5 },
      (d: any) => { d.tables.goals[0].target = '5' },
      (d: any) => { d.tables.budgetChanges[0].monthlyBudget = 0.5 },
      (d: any) => { d.tables.categories[0] = 'x' },
      (d: any) => { delete d.tables.fixedCosts[0].id },
      (d: any) => { d.tables.weekMeta[0].weekStart = '' },
    ]) {
      const r = parseBackup(await tweaked(fn))
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.error).toMatch(/"\w+" table/)
    }
  })

  it('a failing bulkPut leaves existing data untouched', async () => {
    const r = parseBackup(await tweaked((d) => { d.tables.transactions = [] }))
    if (!r.ok) throw new Error('parse')
    // inside a transaction Dexie uses scoped table clones, so patch the shared prototype
    const proto = Object.getPrototypeOf(db.weekMeta)
    const orig = proto.bulkPut
    const spy = vi.spyOn(proto, 'bulkPut').mockImplementation(function (this: any, ...a: any[]) {
      if (this.name === 'weekMeta') return Promise.reject(new Error('boom'))
      return orig.apply(this, a)
    })
    await expect(importBackup(r.data)).rejects.toThrow()
    spy.mockRestore()
    expect(await db.transactions.count()).toBe(1)
    expect(await db.goals.count()).toBe(1)
  })
})
