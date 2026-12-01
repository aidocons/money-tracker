import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App'

describe('App shell', () => {
  it('renders tab bar with Home, Goals, Review, Budget and a "Log a spend" link to /add', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    )
    for (const name of ['Home', 'Goals', 'Review', 'Budget']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument()
    }
    expect(screen.getByRole('link', { name: 'Log a spend' })).toHaveAttribute('href', '/add')
  })
})
