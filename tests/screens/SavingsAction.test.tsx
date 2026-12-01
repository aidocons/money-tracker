import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SavingsAction from '../../src/screens/SavingsAction'
import GoalDetail from '../../src/screens/GoalDetail'
import { db } from '../../src/db/schema'
import { DEFAULT_SETTINGS } from '../../src/db/repo'

const stamp = '2026-11-01T00:00:00'
const entry = (id: string, goalId: string | null, type: 'start' | 'transfer', amount: number, at = '2026-10-01T09:00:00') =>
  ({ id, goalId, type, amount, at, createdAt: stamp, updatedAt: stamp })

async function seed(saved = 14000000) {
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: true })
  await db.goals.add({ id: 'g1', name: 'The car', target: 30000000, isMain: true, savingsShare: 100, createdAt: stamp, updatedAt: stamp })
  await db.savings.add(entry('s1', 'g1', 'transfer', saved))
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/goals/:id" element={<GoalDetail />} />
        <Route path="/goals/:id/:action" element={<SavingsAction />} />
        <Route path="/savings/reconcile" element={<SavingsAction mode="reconcile" />} />
        <Route path="/goals" element={<div>GOALS</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('SavingsAction', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 26, 12, 0))
  })

  it('withdraw requires a reason', async () => {
    await seed()
    const user = userEvent.setup()
    renderAt('/goals/g1/withdraw')
    await user.type(await screen.findByLabelText('Amount'), '300')
    await user.click(screen.getByRole('button', { name: 'Withdraw' }))
    expect(await screen.findByText('Add a reason')).toBeInTheDocument()
    expect(await db.savings.count()).toBe(1)
  })

  it('emergency withdrawal lowers saved and shows payback', async () => {
    await seed()
    const user = userEvent.setup()
    renderAt('/goals/g1/withdraw')
    await user.type(await screen.findByLabelText('Amount'), '300')
    await user.type(screen.getByLabelText('Reason'), 'Car repair')
    await user.click(screen.getByRole('button', { name: 'Emergency' }))
    await user.click(screen.getByRole('switch', { name: 'Pay it back from leftovers' }))
    await user.click(screen.getByRole('button', { name: 'Withdraw' }))
    await waitFor(async () => expect(await db.savings.count()).toBe(2))
    expect((await screen.findAllByText('13,700')).length).toBeGreaterThan(0)
    expect(screen.getByText('Paid back 0 DT of 300 DT')).toBeInTheDocument()
    const w = (await db.savings.toArray()).find((e) => e.type === 'withdrawal')!
    expect(w.amount).toBe(-300000)
    expect(w.emergency).toBe(true)
    expect(w.payback).toBe(true)
  })

  it('reconcile writes the difference as adjust to unassigned', async () => {
    await seed()
    const user = userEvent.setup()
    renderAt('/savings/reconcile')
    await user.type(await screen.findByLabelText('Real balance'), '14100')
    await user.click(screen.getByRole('button', { name: 'Save balance' }))
    await waitFor(async () => expect(await db.savings.count()).toBe(2))
    const a = (await db.savings.toArray()).find((e) => e.type === 'adjust')!
    expect(a.goalId).toBeNull()
    expect(a.amount).toBe(100000)
  })

  it('crossing 50% shows the milestone sheet once', async () => {
    await seed()
    await db.goals.update('g1', { celebrated: [10, 25] })
    const user = userEvent.setup()
    renderAt('/goals/g1/add')
    await user.type(await screen.findByLabelText('Amount'), '1500')
    await user.click(screen.getByRole('button', { name: 'Add savings' }))
    expect(await screen.findByText('50% of The car. Rich night unlocked: 80 DT')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'OK' }))
    expect((await db.goals.get('g1'))!.celebrated).toContain(50)
    expect(await screen.findByText('The car')).toBeInTheDocument()

    // Drop back below 50%, then cross it again: must not celebrate twice.
    await db.savings.add({ id: 'w1', goalId: 'g1', type: 'withdrawal', amount: -1000000, at: '2026-11-20T09:00:00', reason: 'x', createdAt: stamp, updatedAt: stamp })
    await user.click(screen.getByRole('button', { name: 'Add savings' }))
    await user.type(await screen.findByLabelText('Amount'), '1000')
    await user.click(screen.getByRole('button', { name: 'Add savings' }))
    await waitFor(async () => expect(await db.savings.count()).toBe(4))
    expect(await screen.findByRole('button', { name: 'Withdraw' })).toBeInTheDocument()
    expect(screen.queryByText(/Rich night unlocked/)).not.toBeInTheDocument()
  })

  it('one save crossing two milestones shows the highest and persists both', async () => {
    await seed(2000000)
    const user = userEvent.setup()
    renderAt('/goals/g1/add')
    await user.type(await screen.findByLabelText('Amount'), '6000')
    await user.click(screen.getByRole('button', { name: 'Add savings' }))
    expect(await screen.findByText('25% of The car. Rich night unlocked: 80 DT')).toBeInTheDocument()
    expect((await db.goals.get('g1'))!.celebrated).toEqual([10, 25])
  })

  it('withdrawal larger than saved is rejected', async () => {
    await seed()
    const user = userEvent.setup()
    renderAt('/goals/g1/withdraw')
    await user.type(await screen.findByLabelText('Amount'), '20000')
    await user.type(screen.getByLabelText('Reason'), 'Too much')
    await user.click(screen.getByRole('button', { name: 'Withdraw' }))
    expect(await screen.findByText('You only have 14,000 DT in this goal.')).toBeInTheDocument()
    expect(await db.savings.count()).toBe(1)
  })
})
