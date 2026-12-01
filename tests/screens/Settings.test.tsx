import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import Settings from '../../src/screens/Settings'
import { db } from '../../src/db/schema'
import { DEFAULT_SETTINGS } from '../../src/db/repo'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: true })
})

describe('Settings', () => {
  it('saves tone immediately and clamps tax percent to 5-50', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><Settings /></MemoryRouter>)
    await user.click(await screen.findByRole('radio', { name: 'Brutal' }))
    expect((await db.settings.get('settings'))!.tone).toBe('brutal')
    await user.click(screen.getByRole('switch', { name: 'Overspend tax' }))
    const input = await screen.findByLabelText(/Tax percent/)
    await user.clear(input)
    await user.type(input, '99')
    await user.tab()
    await screen.findByDisplayValue('50')
    expect((await db.settings.get('settings'))!.overspendTax).toEqual({ on: true, percent: 50 })
  })

  it('shows an error and keeps data for an invalid import file', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><Settings /></MemoryRouter>)
    const file = new File(['nope'], 'x.json', { type: 'application/json' })
    Object.defineProperty(file, 'text', { value: async () => 'nope' })
    await user.upload(await screen.findByLabelText('Backup file'), file)
    expect(await screen.findByText('That file is not valid JSON.')).toBeInTheDocument()
    expect(screen.queryByText('Replace everything on this phone?')).toBeNull()
  })
})
