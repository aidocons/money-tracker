import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Review from '../../src/screens/Review'
import { db } from '../../src/db/schema'
import { DEFAULT_SETTINGS } from '../../src/db/repo'

const stamp = '2026-11-01T00:00:00'

// Today Thu 26 Nov 2026 -> closed week 16 Nov (Mon). Budget 520,000 mm/month.
async function seed(spend: number, tax = false) {
  await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: true, tone: 'brutal', overspendTax: { on: tax, percent: 15 } })
  await db.budgetChanges.add({ id: 'b1', monthlyBudget: 520000, effectiveFrom: '2026-01-01', createdAt: stamp })
  await db.categories.add({ id: 'c1', name: 'Eating out', kind: 'spend', createdAt: stamp, updatedAt: stamp })
  await db.goals.add({ id: 'g1', name: 'The car', target: 30000000, isMain: true, savingsShare: 100, createdAt: stamp, updatedAt: stamp })
  await db.transactions.add({ id: 't1', kind: 'spend', amount: spend, categoryId: 'c1', at: '2026-11-18T13:00:00', createdAt: stamp, updatedAt: stamp })
}

function renderReview(path = '/review') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/review/:weekStart?" element={<Review />} />
        <Route path="/" element={<p>home page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Review', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 26, 12, 0))
    await Promise.all(db.tables.map((t) => t.clear()))
  })
  afterEach(() => vi.useRealTimers())

  it('shows an empty state with no closed week', async () => {
    await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: true })
    renderReview()
    expect(await screen.findByText('Your first review lands next Monday.')).toBeInTheDocument()
  })

  it('sweep creates a sweep entry and hides the button', async () => {
    await seed(0)
    await db.transactions.clear()
    await db.transactions.add({ id: 't1', kind: 'spend', amount: 100000, categoryId: 'c1', at: '2026-11-18T13:00:00', createdAt: stamp, updatedAt: stamp })
    renderReview()
    expect(await screen.findByText('Week 47 review')).toBeInTheDocument()
    // leftover 21.333 DT is floored to whole DT for display and for the entry
    const btn = await screen.findByRole('button', { name: 'Move 21 DT to The car' })
    const user = userEvent.setup()
    await user.click(btn)
    await vi.waitFor(async () => expect(await db.savings.count()).toBe(1))
    const [entry] = await db.savings.toArray()
    expect(entry).toMatchObject({ type: 'sweep', goalId: 'g1', weekStart: '2026-11-16' })
    expect(entry.amount).toBe(21000)
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: /^Move/ })).toBeNull())
  })

  it('tax button appears only when tax is on and owed', async () => {
    await seed(200000, false) // over, tax off
    const first = renderReview()
    expect(await screen.findByText('79 DT over')).toBeInTheDocument() // 78.667 owed rounds up
    expect(screen.queryByRole('button', { name: /overspend tax/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Got it' })).toBeInTheDocument()
    first.unmount()
    await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: true, overspendTax: { on: true, percent: 15 } })
    renderReview()
    const pay = await screen.findByRole('button', { name: 'Pay 12 DT overspend tax' }) // 11.8 rounds up
    await userEvent.setup().click(pay)
    await vi.waitFor(async () => expect((await db.savings.toArray())[0]).toMatchObject({ type: 'tax', amount: 12000, goalId: 'g1', weekStart: '2026-11-16' }))
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: /overspend tax/ })).toBeNull())
  })

  it('shows the abuse line when emergencies exceed the limit', async () => {
    await seed(100000)
    for (let i = 0; i < 5; i++)
      await db.transactions.add({ id: `e${i}`, kind: 'spend', amount: 1000, categoryId: 'c1', at: '2026-11-10T10:00:00', outside: 'emergency', createdAt: stamp, updatedAt: stamp })
    renderReview()
    expect(await screen.findByText('5 "emergencies" this month.')).toBeInTheDocument()
  })
})
