import { describe, it, expect } from 'vitest'
import { parseDT, formatDT } from '../../src/domain/money'

describe('parseDT', () => {
  it('parses whole and decimal keypad strings', () => {
    expect(parseDT('14')).toBe(14000)
    expect(parseDT('12.5')).toBe(12500)
    expect(parseDT('0')).toBe(0)
    expect(parseDT('12.')).toBe(12000)
    expect(parseDT('0.001')).toBe(1)
    expect(parseDT('1.05')).toBe(1050)
  })
  it('rejects invalid input', () => {
    expect(parseDT('.')).toBeNull()
    expect(parseDT('')).toBeNull()
    expect(parseDT('abc')).toBeNull()
    expect(parseDT('-5')).toBeNull()
    expect(parseDT('1.2345')).toBeNull()
    expect(parseDT('1.2.3')).toBeNull()
  })
})

describe('formatDT', () => {
  it('formats with separators and signs', () => {
    expect(formatDT(-14000, { sign: true })).toBe('−14 DT')
    expect(formatDT(600000, { sign: true })).toBe('+600 DT')
    expect(formatDT(12300000)).toBe('12,300 DT')
    expect(formatDT(0, { sign: true })).toBe('0 DT')
  })
  it('shows negatives without opts and up to 3 decimals', () => {
    expect(formatDT(-14000)).toBe('−14 DT')
    expect(formatDT(12500)).toBe('12.5 DT')
    expect(formatDT(12345)).toBe('12.345 DT')
    expect(formatDT(1050)).toBe('1.05 DT')
  })
})
