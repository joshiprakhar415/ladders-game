import { describe, expect, it } from 'vitest'
import { assignLanes, dayLayout, dayRangeToInput, isLong, monthsOf, monthWeeks, resizeEnd, rowLayout, shiftTimes, snap, weekOf } from './board'
import { daysTouched } from './ist'
import type { Task } from './tasksApi'

// IST clock to UTC ISO
const ist = (d: string, hm: string) => new Date(`${d}T${hm}:00+05:30`).toISOString()
function task(id: string, d1: string, t1: string, d2: string, t2: string): Task {
  const start = ist(d1, t1)
  const end = ist(d2, t2)
  const days = daysTouched(start, end)
  return { id, name: id, description: '', status: 'pending', start, end, days, months: monthsOf(days) }
}

describe('monthWeeks', () => {
  it('starts on Sunday and puts the 1st under its real weekday', () => {
    const w = monthWeeks('2026-12') // 1 December 2026 is a Tuesday
    expect(w).toHaveLength(5)
    expect(w[0]).toEqual([null, null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'])
    expect(w[4]).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null])
  })
  it('handles four and six week months', () => {
    expect(monthWeeks('2026-02')).toHaveLength(4) // starts on a Sunday with 28 days
    expect(monthWeeks('2027-05')).toHaveLength(6) // starts on a Saturday with 31 days
  })
})

describe('weekOf', () => {
  it('gives Sunday to Saturday, across a year end', () => {
    const w = weekOf('2027-01-01')
    expect([w[0], w[6]]).toEqual(['2026-12-27', '2027-01-02'])
    expect(monthsOf(w)).toEqual(['2026-12', '2027-01'])
    expect(weekOf(w[0])).toEqual(w)
  })
})

describe('assignLanes', () => {
  const run = (r: [number, number][]) => assignLanes(r, (x) => x)
  it('puts overlapping ranges side by side and reuses free lanes', () => {
    expect(run([[1, 5], [3, 8], [6, 9], [10, 12]])).toEqual({ lanes: [0, 1, 0, 0], count: 2 })
  })
  it('treats a shared end as overlapping, and fills gaps before earlier items', () => {
    expect(run([[1, 3], [3, 4]]).count).toBe(2)
    expect(run([[5, 6], [1, 2]]).lanes).toEqual([0, 0])
  })
  it('handles nothing', () => {
    expect(run([])).toEqual({ lanes: [], count: 1 })
  })
})

describe('rowLayout', () => {
  const [w1, w2] = monthWeeks('2026-12')
  it('cuts a task at the end of the week and marks both sides', () => {
    const t = task('a', '2026-12-04', '09:00', '2026-12-08', '18:00')
    expect(rowLayout([t], w1)).toMatchObject([{ from: 5, to: 6, lane: 0, contBefore: false, contAfter: true }])
    expect(rowLayout([t], w2)).toMatchObject([{ from: 0, to: 2, lane: 0, contBefore: true, contAfter: false }])
  })
  it('marks a task that carries on into the next month', () => {
    const t = task('a', '2026-12-30', '12:00', '2027-01-02', '12:00')
    expect(rowLayout([t], monthWeeks('2026-12')[4])).toMatchObject([{ from: 3, to: 4, contAfter: true }])
    expect(rowLayout([t], monthWeeks('2027-01')[0])).toMatchObject([{ from: 5, to: 6, contBefore: true, contAfter: false }])
  })
  it('puts longer tasks on top and leaves out other weeks', () => {
    const short = task('short', '2026-12-07', '08:00', '2026-12-07', '09:00')
    const long = task('long', '2026-12-07', '10:00', '2026-12-09', '09:00')
    const other = task('other', '2026-12-20', '10:00', '2026-12-20', '11:00')
    expect(rowLayout([short, long, other], w2).map((s) => [s.task.id, s.lane])).toEqual([['long', 0], ['short', 1]])
  })
})

describe('rowLayout with finished work', () => {
  it('puts completed tasks below open ones', () => {
    const done = { ...task('done', '2026-12-07', '08:00', '2026-12-09', '09:00'), status: 'completed' as const }
    const open = task('open', '2026-12-08', '10:00', '2026-12-08', '11:00')
    expect(rowLayout([done, open], monthWeeks('2026-12')[1]).map((s) => [s.task.id, s.lane])).toEqual([['open', 0], ['done', 1]])
  })
})

describe('dayLayout', () => {
  const D = '2026-12-08'
  it('only narrows blocks that overlap', () => {
    const a = task('a', D, '09:00', D, '11:00')
    const b = task('b', D, '10:00', D, '12:00')
    const c = task('c', D, '15:00', D, '16:00')
    expect(dayLayout([c, b, a], D).map((x) => [x.task.id, x.lane, x.lanes])).toEqual([['a', 0, 2], ['b', 1, 2], ['c', 0, 1]])
  })
  it('puts back-to-back tasks in one lane, unless the first is too short to draw', () => {
    const a = task('a', D, '09:00', D, '09:05')
    const b = task('b', D, '09:05', D, '10:00')
    expect(dayLayout([a, b], D).map((x) => x.lanes)).toEqual([1, 1])
    expect(dayLayout([a, b], D, 25).map((x) => x.lanes)).toEqual([2, 2])
  })
  it('clips an overnight task on both days', () => {
    const t = task('n', D, '23:00', '2026-12-09', '01:30')
    expect(dayLayout([t], D)).toMatchObject([{ startMin: 1380, endMin: 1440, contBefore: false, contAfter: true }])
    expect(dayLayout([t], '2026-12-09')).toMatchObject([{ startMin: 0, endMin: 90, contBefore: true, contAfter: false }])
  })
  it('does not continue a task that ends exactly at midnight', () => {
    const t = task('m', D, '22:00', '2026-12-09', '00:00')
    expect(dayLayout([t], D)).toMatchObject([{ endMin: 1440, contAfter: false }])
    expect(dayLayout([t], '2026-12-09')).toEqual([])
  })
})

describe('isLong', () => {
  it('is 24 hours or more', () => {
    expect(isLong(task('a', '2026-12-08', '09:00', '2026-12-09', '08:59'))).toBe(false)
    expect(isLong(task('a', '2026-12-08', '09:00', '2026-12-09', '09:00'))).toBe(true)
  })
})

describe('dragging', () => {
  it('turns days dragged in either direction into working hours', () => {
    const want = { start: '2026-12-08T09:00', end: '2026-12-10T18:00' }
    expect(dayRangeToInput('2026-12-08', '2026-12-10')).toEqual(want)
    expect(dayRangeToInput('2026-12-10', '2026-12-08')).toEqual(want)
  })
  it('snaps to 15 minutes', () => {
    expect([7, 8, 22, 23, -8].map(snap)).toEqual([0, 15, 15, 30, -15])
  })
  it('moves both ends', () => {
    const t = task('a', '2026-12-31', '23:00', '2026-12-31', '23:30')
    expect(shiftTimes(t, 1440 + 30)).toEqual({ start: ist('2027-01-01', '23:30'), end: ist('2027-01-02', '00:00') })
  })
  it('never lets the end reach the start', () => {
    const t = task('a', '2026-12-08', '09:00', '2026-12-08', '10:00')
    expect(resizeEnd(t, 45).end).toBe(ist('2026-12-08', '10:45'))
    expect(resizeEnd(t, -500).end).toBe(ist('2026-12-08', '09:15'))
  })
})
