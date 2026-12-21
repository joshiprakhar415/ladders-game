import { describe, expect, it } from 'vitest'
import { addMinutes, allDay, lengthLabel, minutesBetween, moveStart, parseClock, setPart } from './when'

describe('moving times', () => {
  it('keeps the length when the start moves, across a year end', () => {
    expect(moveStart('2026-12-21T17:00', '2026-12-21T18:30', '2026-12-31T23:00')).toEqual({ start: '2026-12-31T23:00', end: '2027-01-01T00:30' })
  })
  it('repairs an end that was not after the start', () => {
    expect(moveStart('2026-12-21T17:00', '2026-12-21T09:00', '2026-12-22T10:00').end).toBe('2026-12-22T11:00')
  })
  it('measures and adds minutes', () => {
    expect(minutesBetween('2026-12-21T17:00', '2026-12-22T17:30')).toBe(1470)
    expect(minutesBetween('2026-12-21T17:00', '2026-12-21T16:00')).toBe(-60)
    expect(addMinutes('2026-12-21T23:45', 30)).toBe('2026-12-22T00:15')
  })
  it('makes a whole day', () => {
    expect(allDay('2026-12-31T17:00')).toEqual({ start: '2026-12-31T00:00', end: '2027-01-01T00:00' })
  })
})

describe('lengthLabel', () => {
  it('leaves out empty parts', () => {
    expect([30, 60, 90, 1440, 2 * 1440 + 245].map(lengthLabel)).toEqual(['30 min', '1 h', '1 h 30 min', '1 day', '2 days 4 h 5 min'])
  })
})

describe('parseClock', () => {
  const AM = 9 * 60
  const PM = 17 * 60
  it('reads the usual ways to type a time', () => {
    for (const t of ['5:20 pm', '5:20PM', '5.20p', '520pm', '17:20', '1720']) expect(parseClock(t, AM)).toBe(1040)
    expect(parseClock('12 am', PM)).toBe(0)
    expect(parseClock('12 pm', AM)).toBe(720)
    expect(parseClock('0:30', PM)).toBe(30)
    expect(parseClock('07:00', PM)).toBe(420)
  })
  it('stays in the same half of the day without am or pm', () => {
    expect(parseClock('7', AM)).toBe(420)
    expect(parseClock('7', PM)).toBe(1140)
    expect(parseClock('12:15', PM)).toBe(735)
  })
  it('refuses anything else', () => {
    for (const t of ['', 'noon', '25', '5:75', '13 pm', '0 am', '123456']) expect(parseClock(t, AM)).toBeNull()
  })
})

describe('setPart', () => {
  it('changes one part and keeps the rest', () => {
    expect(setPart(17 * 60 + 5, { hour: 12 })).toBe(12 * 60 + 5)
    expect(setPart(9 * 60 + 5, { hour: 12 })).toBe(5)
    expect(setPart(17 * 60 + 5, { min: 30 })).toBe(17 * 60 + 30)
    expect(setPart(17 * 60 + 5, { pm: false })).toBe(5 * 60 + 5)
    expect(setPart(5, { pm: true })).toBe(12 * 60 + 5)
  })
})
