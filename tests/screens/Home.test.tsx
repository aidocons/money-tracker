import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Home from '../../src/screens/Home'
import { db } from '../../src/db/schema'
import { DEFAULT_SETTINGS } from '../../src/db/repo'

const stamp = '2026-11-01T00:00:00'

async function clear() {
  await Promise.all(db.tables.map((t) => t.clear()))
}

async function seedBase(spendAmount: number) {
  await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: true })
  await db.budgetChanges.add({ id: 'b1', monthlyBudget: 520000, effectiveFrom: '2026-01-01', createdAt: stamp })
  await db.categories.add({ id: 'c1', name: 'Eating out', kind: 'spend', createdAt: stamp, updatedAt: stamp })
  await db.transactions.add({
    id: 't1', kind: 'spend', amount: spendAmount, categoryId: 'c1', at: '2026-11-26T09:15:00',
    note: 'Lablabi', createdAt: stamp, updatedAt: stamp,
  })
}

function renderHome() {
  return render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>,
  )
}

describe('Home', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 10, 26, 12, 0))
    await clear()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows what is left this week', async () => {
    await seedBase(83000)
    renderHome()
    expect(await screen.findByText('38')).toBeInTheDocument()
    expect(screen.getByText(/On track · 9 DT a day till Sunday/)).toBeInTheDocument()
    expect(screen.getByText('Lablabi')).toBeInTheDocument()
    expect(screen.getByText('Today')).toBeInTheDocument()
  })

  it('day rows show only the time when the title is the category', async () => {
    await seedBase(83000)
    await db.transactions.add({
      id: 't2', kind: 'spend', amount: 5000, categoryId: 'c1', at: '2026-11-26T10:30:00', createdAt: stamp, updatedAt: stamp,
    })
    renderHome()
    expect(await screen.findByText('Eating out · 09:15')).toBeInTheDocument() // with a note
    expect(screen.getByText('10:30')).toBeInTheDocument() // no note: title is the category
    expect(screen.queryByText('Eating out · 10:30')).toBeNull()
  })

  it('shows DT over and no negative number when over budget', async () => {
    await seedBase(150000)
    renderHome()
    expect(await screen.findByText(/DT over/)).toBeInTheDocument()
    expect(screen.getByTestId('left-number')).toHaveTextContent('0')
  })

  it('prompts for a first goal when none exist', async () => {
    await seedBase(1000)
    renderHome()
    const link = await screen.findByRole('link', { name: /Set your first goal/ })
    expect(link).toHaveAttribute('href', '/goals?new=1')
  })

  it('shows the main goal card linking to the goal', async () => {
    await seedBase(1000)
    await db.goals.add({ id: 'g1', name: 'The car', target: 30000000, isMain: true, savingsShare: 100, createdAt: stamp, updatedAt: stamp })
    await db.savings.add({ id: 's1', goalId: 'g1', type: 'start', amount: 12300000, at: '2026-01-05T10:00:00', createdAt: stamp, updatedAt: stamp })
    renderHome()
    const link = await screen.findByRole('link', { name: /The car/ })
    expect(link).toHaveAttribute('href', '/goals/g1')
    expect(link).toHaveTextContent('41%')
    expect(link).toHaveTextContent('12,300 / 30,000 DT')
  })

  it('shows empty state when nothing logged today', async () => {
    await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: true })
    renderHome()
    expect(await screen.findByText('Nothing logged today.')).toBeInTheDocument()
  })

  it('redirects once to the latest unsettled closed week review', async () => {
    await seedBase(1000)
    await db.transactions.add({ id: 't0', kind: 'spend', amount: 5000, categoryId: 'c1', at: '2026-11-18T10:00:00', createdAt: stamp, updatedAt: stamp })
    const ui = (
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/review/:weekStart" element={<p>review page</p>} />
        </Routes>
      </MemoryRouter>
    )
    const first = render(ui)
    expect(await screen.findByText('review page')).toBeInTheDocument()
    const meta = await db.weekMeta.get('2026-11-16')
    expect(meta?.settledAt).toBeTruthy()
    first.unmount()
    render(ui)
    expect(await screen.findByText('Left this week')).toBeInTheDocument()
    expect(screen.queryByText('review page')).toBeNull()
  })

  it('redirects to the overspend video before the settle review', async () => {
    await seedBase(1000)
    await db.transactions.add({ id: 't0', kind: 'spend', amount: 900000, categoryId: 'c1', at: '2026-11-18T10:00:00', createdAt: stamp, updatedAt: stamp })
    await db.savings.add({ id: 's0', goalId: null, type: 'start', amount: 1000, at: '2026-11-10T10:00:00', createdAt: stamp, updatedAt: stamp })
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/overspend/:weekStart" element={<p>video page</p>} />
          <Route path="/review/:weekStart" element={<p>review page</p>} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText('video page')).toBeInTheDocument()
    expect(screen.queryByText('review page')).toBeNull()
    expect((await db.weekMeta.get('2026-11-16'))?.settledAt).toBeUndefined()
  })

  it('does not re-redirect to the video after the fallback was dismissed this session', async () => {
    await seedBase(900000)
    const ui = (
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/overspend/:weekStart" element={<p>video page</p>} />
        </Routes>
      </MemoryRouter>
    )
    sessionStorage.clear()
    sessionStorage.setItem('goalpost.videoDeferred', JSON.stringify(['2026-11-23']))
    const first = render(ui)
    expect(await screen.findByText('Left this week')).toBeInTheDocument()
    expect(screen.queryByText('video page')).toBeNull()
    first.unmount()
    sessionStorage.clear()
    render(ui)
    expect(await screen.findByText('video page')).toBeInTheDocument()
  })
})
