import { describe, expect, it } from 'vitest'
import { clockRange, dayDiff, daysTouched, isoToInput, rangeLabel, formatDay, formatIst, istInputToIso, nextHourIst } from './ist'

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

describe('nextHourIst', () => {
  it('rounds up to the next whole hour in IST', () => {
    expect(nextHourIst(new Date('2026-12-08T03:40:00Z'))).toBe('2026-12-08T10:00') // 09:10 IST → 10:00
    expect(nextHourIst(new Date('2026-12-08T03:40:00Z'), 1)).toBe('2026-12-08T11:00')
  })
  it('rolls over midnight', () => {
    expect(nextHourIst(new Date('2026-12-08T18:40:00Z'))).toBe('2026-12-09T01:00') // 00:10 IST on the 9th → 01:00
  })
})

import { addDays, addMonths, daysInMonth, dayLabel, hourLabel, istDayMinute, minutesIst, monthLabel, todayIst, toLocalInput, weekdayShort } from './ist'

describe('calendar helpers', () => {
  it('todayIst and minutesIst use IST', () => {
    const t = new Date('2026-12-31T20:00:00Z') // 01:30 IST on 1 Jan
    expect(todayIst(t)).toBe('2027-01-01')
    expect(minutesIst(t)).toBe(90)
  })
  it('addMonths crosses the year both ways', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2027-01', -1)).toBe('2026-12')
    expect(addMonths('2026-01', -13)).toBe('2024-12')
  })
  it('daysInMonth handles leap years', () => {
    expect(daysInMonth('2028-02')).toBe(29)
    expect(daysInMonth('2027-02')).toBe(28)
    expect(daysInMonth('2026-12')).toBe(31)
  })
  it('labels', () => {
    expect(monthLabel('2026-12')).toBe('December 2026')
    expect(weekdayShort('2026-12-08')).toBe('Tue')
    expect(dayLabel('2026-12-08')).toContain('8 December 2026')
    expect(hourLabel(0)).toBe('12 am')
    expect(hourLabel(12)).toBe('12 pm')
    expect(hourLabel(15)).toBe('3 pm')
  })
  it('addDays crosses month ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
  })
  it('istDayMinute moves UTC evenings into the next IST day', () => {
    expect(istDayMinute('2026-12-08T19:00:00Z')).toEqual({ day: '2026-12-09', minute: 30 })
  })
  it('toLocalInput handles end of day', () => {
    expect(toLocalInput('2026-12-08', 570)).toBe('2026-12-08T09:30')
    expect(toLocalInput('2026-12-31', 1440)).toBe('2027-01-01T00:00')
  })
})

describe('daysTouched', () => {
  it('counts IST days, without the day a task ends on at midnight', () => {
    expect(daysTouched('2026-12-08T19:00:00Z', '2026-12-08T20:00:00Z')).toEqual(['2026-12-09'])
    expect(daysTouched('2026-12-31T03:30:00Z', '2027-01-01T03:30:00Z')).toEqual(['2026-12-31', '2027-01-01'])
    expect(daysTouched('2026-12-08T03:30:00Z', '2026-12-08T18:30:00Z')).toEqual(['2026-12-08'])
  })
})

describe('form and label helpers', () => {
  it('round-trips an input value', () => {
    expect(isoToInput(istInputToIso('2026-12-09T00:30')!)).toBe('2026-12-09T00:30')
  })
  it('names the days only when there is more than one', () => {
    expect(rangeLabel('2026-12-08T03:30:00Z', '2026-12-08T18:30:00Z')).toBe('9 am – 12 am')
    expect(rangeLabel('2026-12-07T18:30:00Z', '2026-12-08T18:30:00Z')).toBe('All day')
    expect(rangeLabel('2026-12-08T03:30:00Z', '2026-12-09T06:30:00Z')).toBe('8 Dec, 9 am – 9 Dec, 12 pm')
  })
  it('says am or pm once when both ends share it', () => {
    expect([clockRange(540, 690), clockRange(690, 780), clockRange(0, 45), clockRange(1380, 60)]).toEqual(['9 – 11:30 am', '11:30 am – 1 pm', '12 – 12:45 am', '11 pm – 1 am'])
  })
  it('counts whole days between dates', () => {
    expect(dayDiff('2026-12-30', '2027-01-02')).toBe(3)
    expect(dayDiff('2026-12-10', '2026-12-08')).toBe(-2)
  })
})
