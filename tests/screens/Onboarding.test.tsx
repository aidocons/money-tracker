import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Onboarding from '../../src/screens/Onboarding'
import App from '../../src/App'
import { db } from '../../src/db/schema'
import { DEFAULT_SETTINGS } from '../../src/db/repo'
import { baseAllowance } from '../../src/domain/weeks'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 26, 12, 0))
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('Onboarding', () => {
  it('onboarding writes goal, start balance, budget change, and sets onboarded', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(
      <MemoryRouter initialEntries={['/onboarding']}>
        <Routes>
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/" element={<div>HOME</div>} />
        </Routes>
      </MemoryRouter>,
    )
    // install step auto-skipped (non-iOS in jsdom)
    await user.type(screen.getByLabelText('Goal'), 'Car')
    await user.type(screen.getByLabelText('Target'), '30000')
    await user.type(screen.getByLabelText('Already saved'), '2500')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.type(screen.getByLabelText('Monthly spending budget'), '520')
    await user.type(screen.getByLabelText('Planned monthly savings'), '600')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('Notifications come later')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start' }))
    expect(await screen.findByText('HOME')).toBeInTheDocument()

    const goals = await db.goals.toArray()
    expect(goals).toHaveLength(1)
    expect(goals[0]).toMatchObject({ name: 'Car', target: 30000000, isMain: true, savingsShare: 100 })
    const sav = await db.savings.toArray()
    expect(sav).toHaveLength(1)
    expect(sav[0]).toMatchObject({ type: 'start', amount: 2500000, goalId: goals[0].id })
    const bc = await db.budgetChanges.toArray()
    expect(bc).toHaveLength(1)
    expect(bc[0]).toMatchObject({ monthlyBudget: 520000, effectiveFrom: '2026-11-23' })
    const s = await db.settings.get('settings')
    expect(s).toMatchObject({ onboarded: true, plannedMonthlySavings: 600000 })
    expect(await db.categories.count()).toBeGreaterThan(0)
  })

  it('onboarding on a Saturday gives the full weekly base for that week', async () => {
    vi.setSystemTime(new Date(2026, 10, 28, 12, 0)) // Saturday
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(
      <MemoryRouter initialEntries={['/onboarding']}>
        <Routes>
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/" element={<div>HOME</div>} />
        </Routes>
      </MemoryRouter>,
    )
    await user.type(screen.getByLabelText('Goal'), 'Car')
    await user.type(screen.getByLabelText('Target'), '30000')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.type(screen.getByLabelText('Monthly spending budget'), '600')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Start' }))
    expect(await screen.findByText('HOME')).toBeInTheDocument()
    const bc = await db.budgetChanges.toArray()
    expect(bc[0].effectiveFrom).toBe('2026-11-23')
    expect(baseAllowance('2026-11-23', bc)).toBe(140000) // 600 DT * 7 / 30, not 2 days' worth
  })

  it('validates the goal step', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<MemoryRouter><Onboarding /></MemoryRouter>)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(await db.goals.count()).toBe(0)
  })
})

describe('App onboarding redirect', () => {
  it('redirects to /onboarding while onboarded is false', async () => {
    await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: false })
    render(<MemoryRouter initialEntries={['/goals']}><App /></MemoryRouter>)
    expect(await screen.findByText('What are you saving for?')).toBeInTheDocument()
  })
})
