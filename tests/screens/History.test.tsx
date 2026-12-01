import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AddTransaction from '../../src/screens/AddTransaction'
import History from '../../src/screens/History'
import { db } from '../../src/db/schema'
import { DEFAULT_SETTINGS } from '../../src/db/repo'

const stamp = '2026-11-01T00:00:00'

async function seed() {
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: true })
  await db.budgetChanges.add({ id: 'b1', monthlyBudget: 520000, effectiveFrom: '2026-01-01', createdAt: stamp })
  await db.categories.bulkAdd([
    { id: 'c0', name: 'Eating out', kind: 'spend', createdAt: stamp, updatedAt: stamp },
    { id: 'c1', name: 'Groceries', kind: 'spend', createdAt: stamp, updatedAt: stamp },
    { id: 'i1', name: 'Salary', kind: 'income', createdAt: stamp, updatedAt: stamp },
  ])
  await db.transactions.bulkAdd([
    { id: 't1', kind: 'spend', amount: 14000, categoryId: 'c0', at: '2026-11-25T12:00:00', note: 'Lunch', createdAt: stamp, updatedAt: stamp },
    { id: 't2', kind: 'income', amount: 2000000, categoryId: 'i1', at: '2026-11-24T09:00:00', createdAt: stamp, updatedAt: stamp },
    { id: 't3', kind: 'spend', amount: 30000, categoryId: 'c1', at: '2026-11-23T10:00:00', outside: 'bill', createdAt: stamp, updatedAt: stamp },
  ])
}

function renderHistory() {
  return render(
    <MemoryRouter initialEntries={['/history']}>
      <Routes>
        <Route path="/" element={<div>HOME</div>} />
        <Route path="/history" element={<History />} />
        <Route path="/add" element={<AddTransaction />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('History', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 26, 12, 0))
    await seed()
  })
  afterEach(() => vi.useRealTimers())

  it('filters to income only', async () => {
    const user = userEvent.setup()
    renderHistory()
    expect(await screen.findByText('Lunch')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Income' }))
    expect(screen.getByText('Salary')).toBeInTheDocument()
    expect(screen.queryByText('Lunch')).not.toBeInTheDocument()
    expect(screen.queryByText('Groceries')).not.toBeInTheDocument()
  })

  it('editing an amount updates the week total', async () => {
    const user = userEvent.setup()
    renderHistory()
    expect(await screen.findByText('14 / 121 DT')).toBeInTheDocument()
    await user.click(screen.getByText('Lunch'))
    expect(await screen.findByTestId('amount')).toHaveTextContent('14')
    await user.click(screen.getByRole('button', { name: 'Delete' })) // keypad backspace
    await user.click(screen.getByRole('button', { name: '2' }))
    await user.click(screen.getByRole('button', { name: /^Save 12 DT$/ }))
    expect(await screen.findByText('12 / 121 DT')).toBeInTheDocument()
    const t = await db.transactions.get('t1')
    expect(t).toMatchObject({ amount: 12000, createdAt: stamp, note: 'Lunch', at: '2026-11-25T12:00:00' })
    expect(t!.updatedAt).not.toBe(stamp)
  })

  it('delete asks for confirmation then removes', async () => {
    const user = userEvent.setup()
    renderHistory()
    await user.click(await screen.findByText('Lunch'))
    await user.click(await screen.findByRole('button', { name: 'Delete spend' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete this spend?' })
    expect(await db.transactions.get('t1')).toBeDefined()
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(async () => expect(await db.transactions.get('t1')).toBeUndefined())
    expect(await screen.findByRole('heading', { name: 'History' })).toBeInTheDocument()
    expect(screen.queryByText('Lunch')).not.toBeInTheDocument()
  })
})
