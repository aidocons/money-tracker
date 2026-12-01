import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App'
import { db } from '../src/db/schema'
import { DEFAULT_SETTINGS } from '../src/db/repo'

describe('App shell', () => {
  it('renders tab bar with Home, Goals, Review, Budget and a "Log a spend" link to /add', async () => {
    await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: true })
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    )
    for (const name of ['Home', 'Goals', 'Review', 'Budget']) {
      expect(await screen.findByRole('link', { name })).toBeInTheDocument()
    }
    expect(screen.getByRole('link', { name: 'Log a spend' })).toHaveAttribute('href', '/add')
  })
})
