import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Keypad from '../../src/screens/add/Keypad'
import Icon from '../../src/ui/Icon'

describe('Icon', () => {
  it('keypad backspace uses the backspace icon, not the trash can', () => {
    render(<Keypad value="1" onChange={() => {}} />)
    const svg = screen.getByRole('button', { name: 'Delete' }).querySelector('svg')!
    expect(svg).toHaveAttribute('data-icon', 'backspace')
  })

  it('gear is a toothed cog (outline with teeth plus hub)', () => {
    const { container } = render(<Icon name="gear" />)
    const outline = container.querySelector('path')!
    // 8 teeth -> many vertices in the outline, and a hub circle
    expect((outline.getAttribute('d')!.match(/L/g) ?? []).length).toBeGreaterThanOrEqual(24)
    expect(container.querySelector('circle')).not.toBeNull()
  })
})
