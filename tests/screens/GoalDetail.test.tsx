import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import GoalDetail from '../../src/screens/GoalDetail'
import { db } from '../../src/db/schema'
import { DEFAULT_SETTINGS } from '../../src/db/repo'

const stamp = '2026-11-01T00:00:00'

describe('GoalDetail', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 26, 12, 0))
    await Promise.all(db.tables.map((t) => t.clear()))
    await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: true })
    await db.budgetChanges.add({ id: 'b1', monthlyBudget: 520000, effectiveFrom: '2026-01-01', createdAt: stamp })
    await db.goals.add({ id: 'g1', name: 'The car', target: 30000000, isMain: true, savingsShare: 100, createdAt: stamp, updatedAt: stamp })
    await db.savings.bulkAdd([
      { id: 's1', goalId: 'g1', type: 'transfer', amount: 14000000, at: '2026-10-01T09:00:00', createdAt: stamp, updatedAt: stamp },
      { id: 's2', goalId: 'g1', type: 'withdrawal', amount: -300000, at: '2026-11-12T09:00:00', reason: 'Car repair', emergency: true, payback: true, createdAt: stamp, updatedAt: stamp },
    ])
  })

  it('shows progress, projection and payback', async () => {
    render(
      <MemoryRouter initialEntries={['/goals/g1']}>
        <Routes><Route path="/goals/:id" element={<GoalDetail />} /></Routes>
      </MemoryRouter>,
    )
    expect((await screen.findAllByText('13,700')).length).toBeGreaterThan(0)
    expect(screen.getByText('45% · next milestone 50%')).toBeInTheDocument()
    expect(screen.getByText('16,300 DT to go')).toBeInTheDocument()
    expect(screen.getByText('Paid back 0 DT of 300 DT')).toBeInTheDocument()
    expect(screen.getByText('Withdrawal · Emergency')).toBeInTheDocument()
  })
})
