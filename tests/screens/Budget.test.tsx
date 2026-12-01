import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Budget from '../../src/screens/Budget'
import BudgetCategories from '../../src/screens/BudgetCategories'
import { db } from '../../src/db/schema'
import { DEFAULT_SETTINGS, repo } from '../../src/db/repo'

const stamp = '2026-11-01T00:00:00'

async function seed(income: number) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 26, 12, 0))
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: true, plannedMonthlySavings: 600000 })
  await repo.seedDefaults()
  await db.budgetChanges.add({ id: 'b1', monthlyBudget: 520000, effectiveFrom: '2026-01-01', createdAt: stamp })
  await db.goals.add({ id: 'g1', name: 'Car', target: 30000000, isMain: true, savingsShare: 100, createdAt: stamp, updatedAt: stamp })
  const cat = (await db.categories.where('kind').equals('income').first())!
  await db.transactions.add({ id: 'i1', kind: 'income', amount: income, categoryId: cat.id, at: '2026-11-02T10:00:00', createdAt: stamp, updatedAt: stamp })
  await db.fixedCosts.bulkAdd([
    { id: 'f1', name: 'Rent', amount: 450000, dueDay: 1, createdAt: stamp, updatedAt: stamp },
    { id: 'f2', name: 'Internet', amount: 45000, dueDay: 28, createdAt: stamp, updatedAt: stamp },
    { id: 'f3', name: 'Phone plan', amount: 30000, dueDay: 31, createdAt: stamp, updatedAt: stamp },
  ])
  await db.transactions.add({ id: 'p1', kind: 'spend', amount: 450000, categoryId: cat.id, at: '2026-11-01T09:00:00', fixedCostId: 'f1', outside: 'bill', createdAt: stamp, updatedAt: stamp })
}

const renderBudget = () =>
  render(
    <MemoryRouter initialEntries={['/budget']}>
      <Routes>
        <Route path="/budget" element={<Budget />} />
        <Route path="/budget/categories" element={<BudgetCategories />} />
      </Routes>
    </MemoryRouter>,
  )

describe('Budget', () => {
  beforeEach(() => seed(1850000))

  it('shows the budget, weekly figure, and statuses', async () => {
    renderBudget()
    expect(await screen.findByText('Where 1,850 DT goes')).toBeInTheDocument()
    expect(screen.getByText(/About \d+ DT a week/)).toBeInTheDocument()
    expect(screen.getByText('Paid · 1 Nov')).toBeInTheDocument()
    expect(screen.getByText('Due in 2 days')).toBeInTheDocument()
    expect(screen.getByText('Due in 4 days')).toBeInTheDocument()
  })

  it('negative shows short message', async () => {
    await db.transactions.update('i1', { amount: 1000000 })
    renderBudget()
    expect(await screen.findByText('645 DT short. Something has to give.')).toBeInTheDocument()
  })

  it('with no income logged asks for income instead of judging the plan', async () => {
    await db.transactions.delete('i1')
    renderBudget()
    expect(await screen.findByText('Log your income to check the plan.')).toBeInTheDocument()
    expect(screen.queryByText(/short\. Something has to give/)).toBeNull()
    expect(screen.queryByText(/It adds up/)).toBeNull()
  })

  it('mark paid creates a bill spend outside the weekly budget', async () => {
    const user = userEvent.setup()
    renderBudget()
    await user.click(await screen.findByRole('button', { name: /Internet/ }))
    await user.click(screen.getByRole('button', { name: 'Mark paid' }))
    await vi.waitFor(async () => {
      const tx = (await db.transactions.toArray()).filter((t) => t.fixedCostId === 'f2')
      expect(tx).toHaveLength(1)
      expect(tx[0]).toMatchObject({ kind: 'spend', amount: 45000, outside: 'bill', note: 'Internet' })
      const other = await db.categories.get(tx[0].categoryId)
      expect(other?.name).toBe('Other')
      expect(other?.kind).toBe('spend')
    })
  })

  it('split must total 100', async () => {
    const user = userEvent.setup()
    renderBudget()
    await user.click(await screen.findByRole('button', { name: /Split/ }))
    const input = screen.getByLabelText('Car share %')
    await user.clear(input)
    await user.type(input, '60')
    expect(screen.getByText('Shares must add up to 100%')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })
})

describe('Categories', () => {
  beforeEach(() => seed(1850000))

  it('delete reassigns transactions to Other of the same kind', async () => {
    const user = userEvent.setup()
    const groceries = (await db.categories.toArray()).find((c) => c.name === 'Groceries')!
    const other = (await db.categories.toArray()).find((c) => c.name === 'Other' && c.kind === 'spend')!
    await db.transactions.add({ id: 't9', kind: 'spend', amount: 1000, categoryId: groceries.id, at: '2026-11-03T10:00:00', createdAt: stamp, updatedAt: stamp })
    render(
      <MemoryRouter initialEntries={['/budget/categories']}>
        <Routes><Route path="/budget/categories" element={<BudgetCategories />} /></Routes>
      </MemoryRouter>,
    )
    await user.click(await screen.findByRole('button', { name: 'Groceries' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await vi.waitFor(async () => {
      expect(await db.categories.get(groceries.id)).toBeUndefined()
      expect((await db.transactions.get('t9'))?.categoryId).toBe(other.id)
    })
  })
})
