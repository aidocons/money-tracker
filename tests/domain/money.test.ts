import { describe, it, expect } from 'vitest'
import { parseDT, formatDT, formatWholeDT, wholeDT } from '../../src/domain/money'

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

describe('formatWholeDT', () => {
  it('floors by default and groups thousands', () => {
    expect(formatWholeDT(37999)).toBe('37 DT')
    expect(formatWholeDT(12300999, { mode: 'floor' })).toBe('12,300 DT')
    expect(formatWholeDT(0)).toBe('0 DT')
  })
  it('ceils owed amounts', () => {
    expect(formatWholeDT(14001, { mode: 'ceil' })).toBe('15 DT')
    expect(formatWholeDT(14000, { mode: 'ceil' })).toBe('14 DT')
  })
  it('rounds the magnitude and keeps the sign', () => {
    expect(formatWholeDT(-14500, { mode: 'floor' })).toBe('−14 DT')
    expect(formatWholeDT(-14500, { mode: 'ceil' })).toBe('−15 DT')
    expect(formatWholeDT(14500, { mode: 'ceil', sign: true })).toBe('+15 DT')
    expect(formatWholeDT(-400, { mode: 'floor', sign: true })).toBe('0 DT')
  })
  it('can omit the unit', () => {
    expect(formatWholeDT(1234567, { unit: false })).toBe('1,234')
  })
  it('wholeDT returns the rounded whole number', () => {
    expect(wholeDT(9999)).toBe(9)
    expect(wholeDT(9001, 'ceil')).toBe(10)
    expect(Object.is(wholeDT(-500), 0)).toBe(true)
  })
})
