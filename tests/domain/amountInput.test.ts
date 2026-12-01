import { describe, expect, it } from 'vitest'
import { pressKey } from '../../src/domain/amountInput'

describe('amount input rules', () => {
  it('follows the keypad rules', () => {
    expect(pressKey('0', '0')).toBe('0')
    expect(pressKey('0', '5')).toBe('5')
    expect(pressKey('12', '.')).toBe('12.')
    expect(pressKey('12.', '.')).toBe('12.')
    expect(pressKey('12.505', '1')).toBe('12.505')
    expect(pressKey('999999', '1')).toBe('999999')
    expect(pressKey('7', 'back')).toBe('0')
    expect(pressKey('12.', 'back')).toBe('12')
    expect(pressKey('0', '.')).toBe('0.')
  })
})
