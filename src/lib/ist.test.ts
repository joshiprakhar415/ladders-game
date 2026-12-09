import { describe, expect, it } from 'vitest'
import { currentMonthIst, formatDay, formatIst, istInputToIso, nextHourIst } from './ist'

describe('istInputToIso', () => {
  it('turns an IST clock reading into UTC', () => {
    expect(istInputToIso('2026-12-08T09:00')).toBe('2026-12-08T03:30:00.000Z')
  })
  it('moves to the previous UTC day for early-morning IST times', () => {
    expect(istInputToIso('2026-12-09T00:30')).toBe('2026-12-08T19:00:00.000Z')
  })
  it('handles the Dec to Jan year change', () => {
    expect(istInputToIso('2027-01-01T02:00')).toBe('2026-12-31T20:30:00.000Z')
  })
  it('rejects incomplete or impossible values', () => {
    expect(istInputToIso('')).toBeNull()
    expect(istInputToIso('2026-12-08')).toBeNull()
    expect(istInputToIso('2026-13-08T09:00')).toBeNull()
    expect(istInputToIso('2026-12-08T25:00')).toBeNull()
  })
})

describe('formatIst', () => {
  it('shows UTC times in IST', () => {
    expect(formatIst('2026-12-08T03:30:00Z')).toBe('8 Dec 2026, 9:00 am')
    expect(formatIst('2026-12-08T19:00:00Z')).toBe('9 Dec 2026, 12:30 am')
    expect(formatIst('2026-12-08T11:30:00Z')).toBe('8 Dec 2026, 5:00 pm')
  })
})

describe('formatDay', () => {
  it('formats a calendar day without shifting it', () => {
    expect(formatDay('2026-12-08')).toBe('8 Dec')
    expect(formatDay('2027-01-01')).toBe('1 Jan')
  })
})

describe('currentMonthIst', () => {
  it('uses IST, not UTC, to decide the month', () => {
    expect(currentMonthIst(new Date('2026-12-31T20:00:00Z'))).toBe('2027-01') // already 1 Jan in India
    expect(currentMonthIst(new Date('2026-12-31T18:00:00Z'))).toBe('2026-12')
  })
})

describe('nextHourIst', () => {
  it('rounds up to the next whole hour in IST', () => {
    expect(nextHourIst(new Date('2026-12-08T03:40:00Z'))).toBe('2026-12-08T10:00') // 09:10 IST → 10:00
    expect(nextHourIst(new Date('2026-12-08T03:40:00Z'), 1)).toBe('2026-12-08T11:00')
  })
  it('rolls over midnight', () => {
    expect(nextHourIst(new Date('2026-12-08T18:40:00Z'))).toBe('2026-12-09T01:00') // 00:10 IST on the 9th → 01:00
  })
})
