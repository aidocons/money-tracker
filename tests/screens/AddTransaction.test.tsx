import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AddTransaction from '../../src/screens/AddTransaction'
import { db } from '../../src/db/schema'
import { DEFAULT_SETTINGS } from '../../src/db/repo'

const stamp = '2026-11-01T00:00:00'

async function seed() {
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: true })
  await db.budgetChanges.add({ id: 'b1', monthlyBudget: 520000, effectiveFrom: '2026-01-01', createdAt: stamp })
  const names = ['Eating out', 'Dates', 'Groceries', 'Transport', 'Going out', 'Other']
  await db.categories.bulkAdd(
    names.map((n, i) => ({
      id: `c${i}`, name: n, kind: 'spend' as const,
      createdAt: `2026-11-01T00:00:0${i}`, updatedAt: stamp,
    })),
  )
  await db.categories.add({ id: 'i1', name: 'Salary', kind: 'income', createdAt: stamp, updatedAt: stamp })
}

function renderAdd() {
  return render(
    <MemoryRouter initialEntries={['/add']}>
      <Routes>
        <Route path="/" element={<div>HOME</div>} />
        <Route path="/add" element={<AddTransaction />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AddTransaction', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 26, 12, 0))
    await seed()
  })
  afterEach(() => vi.useRealTimers())

  it('save is disabled at 0', async () => {
    renderAdd()
    const save = await screen.findByRole('button', { name: /^Save 0 DT$/ })
    expect(save).toBeDisabled()
  })

  it('logging 14 DT to Eating out saves 14000 millimes and returns home', async () => {
    const user = userEvent.setup()
    renderAdd()
    await user.click(await screen.findByRole('radio', { name: 'Eating out' }))
    await user.click(screen.getByRole('button', { name: '1' }))
    await user.click(screen.getByRole('button', { name: '4' }))
    await user.click(screen.getByRole('button', { name: /^Save 14 DT$/ }))
    expect(await screen.findByText('HOME')).toBeInTheDocument()
    const txs = await db.transactions.toArray()
    expect(txs).toHaveLength(1)
    expect(txs[0]).toMatchObject({ kind: 'spend', amount: 14000, categoryId: 'c0' })
  })

  it('adding a new category selects it and puts it first', async () => {
    const user = userEvent.setup()
    renderAdd()
    await user.click(await screen.findByRole('radio', { name: /Other/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Categories' })
    const add = dialog.querySelector('button[data-add]') as HTMLButtonElement
    expect(add).toBeDisabled()
    await user.type(screen.getByPlaceholderText('New category'), 'eating OUT')
    expect(add).toBeDisabled()
    await user.clear(screen.getByPlaceholderText('New category'))
    await user.type(screen.getByPlaceholderText('New category'), 'Coffee')
    await user.click(add)
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Categories' })).not.toBeInTheDocument())
    const radios = screen.getAllByRole('radio')
    expect(radios[0]).toHaveAccessibleName('Coffee')
    expect(radios[0]).toBeChecked()
  })

  it('outside spend hides the budget bar', async () => {
    const user = userEvent.setup()
    renderAdd()
    await user.click(await screen.findByRole('button', { name: '5' }))
    expect(await screen.findByText(/of this week's budget/)).toBeInTheDocument()
    await user.click(screen.getByRole('switch', { name: 'Outside weekly budget' }))
    expect(screen.queryByText(/of this week's budget/)).not.toBeInTheDocument()
    expect(screen.getByText("Won't touch your weekly money")).toBeInTheDocument()
  })
})
