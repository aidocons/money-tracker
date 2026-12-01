import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AddTransaction from '../../src/screens/AddTransaction'
import { db } from '../../src/db/schema'
import { DEFAULT_SETTINGS } from '../../src/db/repo'
import { computeWeeks } from '../../src/domain/weekResults'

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

  it('defaults to Today without an extra tap', async () => {
    renderAdd()
    expect(await screen.findByRole('button', { name: 'Date: Today' })).toBeInTheDocument()
  })

  it('logging with Yesterday on a Monday lands in the previous week', async () => {
    vi.setSystemTime(new Date(2026, 10, 30, 12, 0)) // Monday 30 Nov
    const user = userEvent.setup()
    renderAdd()
    await user.click(await screen.findByRole('button', { name: 'Date: Today' }))
    await user.click(screen.getByRole('button', { name: 'Yesterday' }))
    expect(screen.getByRole('button', { name: 'Date: Yesterday' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '1' }))
    await user.click(screen.getByRole('button', { name: '4' }))
    await user.click(screen.getByRole('button', { name: /^Save 14 DT$/ }))
    expect(await screen.findByText('HOME')).toBeInTheDocument()
    const [tx] = await db.transactions.toArray()
    expect(tx.at).toBe('2026-11-29T12:00:00')
    const results = computeWeeks({
      transactions: [tx], savings: [], budgetChanges: await db.budgetChanges.toArray(), settings: DEFAULT_SETTINGS,
      weekMeta: [], firstWeek: '2026-11-23', today: '2026-11-30',
    })
    expect(results.find((r) => r.weekStart === '2026-11-23')!.spent).toBe(14000)
    expect(results.find((r) => r.weekStart === '2026-11-30')!.spent).toBe(0)
  })

  it('editing keeps the original time when changing the date', async () => {
    await db.transactions.add({ id: 't9', kind: 'spend', amount: 5000, categoryId: 'c0', at: '2026-11-26T09:15:00', createdAt: stamp, updatedAt: stamp })
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/add?edit=t9']}>
        <Routes>
          <Route path="/history" element={<div>HISTORY</div>} />
          <Route path="/add" element={<AddTransaction />} />
        </Routes>
      </MemoryRouter>,
    )
    await user.click(await screen.findByRole('button', { name: 'Date: Today' }))
    fireEvent.change(screen.getByLabelText('Pick a date'), { target: { value: '2026-11-20' } })
    await user.click(screen.getByRole('button', { name: /^Save 5 DT$/ }))
    expect(await screen.findByText('HISTORY')).toBeInTheDocument()
    expect((await db.transactions.get('t9'))!.at).toBe('2026-11-20T09:15:00')
  })

  describe('income put-toward-goal sheet', () => {
    async function logIncome(user: ReturnType<typeof userEvent.setup>) {
      await db.goals.add({ id: 'g1', name: 'The car', target: 30000000, isMain: true, savingsShare: 100, createdAt: stamp, updatedAt: stamp })
      renderAdd()
      await user.click(await screen.findByRole('button', { name: 'Income' }))
      await user.click(screen.getByRole('button', { name: '1' }))
      await user.click(screen.getByRole('button', { name: '0' }))
      await user.click(screen.getByRole('button', { name: '0' }))
      await user.click(screen.getByRole('button', { name: /^Add 100 DT$/ }))
      await screen.findByText('Put some of this toward The car?')
    }

    it('a double tap transfers once', async () => {
      const user = userEvent.setup()
      await logIncome(user)
      const btn = screen.getByRole('button', { name: '10%' })
      // two taps in the same tick, before the first write resolves
      fireEvent.click(btn)
      fireEvent.click(btn)
      expect(await screen.findByText('HOME')).toBeInTheDocument()
      const sav = await db.savings.toArray()
      expect(sav).toHaveLength(1)
      expect(sav[0]).toMatchObject({ type: 'transfer', amount: 10000, goalId: 'g1' })
    })

    it('an invalid custom value shows an inline error and keeps the sheet open', async () => {
      const user = userEvent.setup()
      await logIncome(user)
      await user.click(screen.getByRole('button', { name: 'Custom' }))
      await user.type(screen.getByLabelText('Custom amount'), 'abc')
      await user.click(screen.getByRole('button', { name: 'Add' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('Enter an amount above 0')
      expect(screen.queryByText('HOME')).toBeNull()
      expect(await db.savings.count()).toBe(0)
      await user.clear(screen.getByLabelText('Custom amount'))
      await user.type(screen.getByLabelText('Custom amount'), '15')
      await user.click(screen.getByRole('button', { name: 'Add' }))
      expect(await screen.findByText('HOME')).toBeInTheDocument()
      expect((await db.savings.toArray())[0]).toMatchObject({ amount: 15000 })
    })
  })
})
