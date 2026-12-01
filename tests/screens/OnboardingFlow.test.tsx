import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../src/App'
import SavingsAction from '../../src/screens/SavingsAction'
import { Route, Routes } from 'react-router-dom'
import { db } from '../../src/db/schema'
import { DEFAULT_SETTINGS } from '../../src/db/repo'
import { splurgesAvailable } from '../../src/domain/goals'

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>
}

async function fillOnboarding(user: ReturnType<typeof userEvent.setup>, saved = '2500') {
  await user.type(await screen.findByLabelText('Goal'), 'Car')
  await user.type(screen.getByLabelText('Target'), '30000')
  await user.type(screen.getByLabelText('Already saved'), saved)
  await user.click(screen.getByRole('button', { name: 'Next' }))
  await user.type(screen.getByLabelText('Monthly spending budget'), '520')
  await user.type(screen.getByLabelText('Planned monthly savings'), '600')
  await user.click(screen.getByRole('button', { name: 'Next' }))
  await user.click(screen.getByRole('button', { name: 'Start' }))
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('Onboarding through the App gate', () => {
  it('Start lands on Home at / and stays there', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/onboarding']}>
        <App />
        <Where />
      </MemoryRouter>,
    )
    await fillOnboarding(user)
    expect(await screen.findByText('Left this week')).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/)
    // give any stale gate a chance to bounce us back
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/)
    expect(screen.queryByText('What are you saving for?')).not.toBeInTheDocument()
  })

  it('onboarding is unreachable once onboarded', async () => {
    await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: true })
    render(
      <MemoryRouter initialEntries={['/onboarding']}>
        <App />
        <Where />
      </MemoryRouter>,
    )
    expect(await screen.findByText('Left this week')).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/)
  })

  it('a starting balance at 41% pre-reaches milestones without celebrating or earning rich nights', async () => {
    const user = userEvent.setup()
    const { unmount } = render(
      <MemoryRouter initialEntries={['/onboarding']}>
        <App />
      </MemoryRouter>,
    )
    await fillOnboarding(user, '12300')
    await screen.findByText('Left this week')
    unmount()
    const [goal] = await db.goals.toArray()
    expect(goal.celebrated).toEqual([10, 25])

    render(
      <MemoryRouter initialEntries={[`/goals/${goal.id}/add`]}>
        <Routes>
          <Route path="/goals/:id/:action" element={<SavingsAction />} />
          <Route path="/goals/:id" element={<div>DETAIL</div>} />
        </Routes>
      </MemoryRouter>,
    )
    await user.type(await screen.findByPlaceholderText('0'), '1')
    await user.click(screen.getByRole('button', { name: 'Add savings' }))
    expect(await screen.findByText('DETAIL')).toBeInTheDocument()
    expect(screen.queryByText('Milestone')).not.toBeInTheDocument()
    await waitFor(async () => expect(await db.savings.count()).toBe(2))
    expect(splurgesAvailable(await db.goals.toArray(), await db.transactions.toArray())).toBe(0)
  })
})
