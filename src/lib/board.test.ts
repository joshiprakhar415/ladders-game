import { describe, expect, it } from 'vitest'
import { calendarCells, assignLanes, barPieces, densify, tangentAt, wavy, dayLayout, dayRangeToInput, hourRangeToInput, monthCells, monthLayout, zigzag } from './board'
import type { Task } from './tasksApi'

function task(over: Partial<Task> & Pick<Task, 'start' | 'end' | 'days' | 'type'>): Task {
  return { id: over.id ?? Math.random().toString(36), name: 'x', months: [], dayCount: over.days.length, ...over }
}
// helper: IST clock to UTC ISO
const ist = (d: string, hm: string) => new Date(`${d}T${hm}:00+05:30`).toISOString()

describe('zigzag', () => {
  it('runs left to right then right to left', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((i) => zigzag(i, 3))).toEqual([
      { row: 0, col: 0, rtl: false }, { row: 0, col: 1, rtl: false }, { row: 0, col: 2, rtl: false },
      { row: 1, col: 2, rtl: true }, { row: 1, col: 1, rtl: true }, { row: 1, col: 0, rtl: true },
      { row: 2, col: 0, rtl: false },
    ])
  })
  it('starts at the bottom and climbs when given the row count (day board)', () => {
    expect([0, 2, 3, 5, 6].map((i) => zigzag(i, 3, 3))).toEqual([
      { row: 2, col: 0, rtl: false }, { row: 2, col: 2, rtl: false },
      { row: 1, col: 2, rtl: true }, { row: 1, col: 0, rtl: true },
      { row: 0, col: 0, rtl: false },
    ])
  })
  it('numbers the month from the top-left with weekdays', () => {
    const cells = monthCells('2026-12', 7)
    expect(cells).toHaveLength(31)
    expect(cells[0]).toMatchObject({ n: 1, day: '2026-12-01', weekday: 'Tue', row: 0, col: 0 })
    expect(cells[7]).toMatchObject({ n: 8, row: 1, col: 6 }) // second row starts on the right
    expect(cells[30].day).toBe('2026-12-31')
  })
})

describe('assignLanes', () => {
  it('puts overlapping ranges side by side and reuses free lanes', () => {
    const { lanes, count } = assignLanes([[1, 5], [3, 8], [6, 9], [10, 12]], (r) => r as [number, number])
    expect(lanes).toEqual([0, 1, 0, 0])
    expect(count).toBe(2)
  })
  it('treats a shared boundary day as overlapping', () => {
    expect(assignLanes([[1, 3], [3, 4]], (r) => r as [number, number]).count).toBe(2)
  })
  it('handles nothing', () => {
    expect(assignLanes([], () => [0, 0])).toEqual({ lanes: [], count: 1 })
  })
})

describe('monthLayout', () => {
  const tree = task({ type: 'tree', start: ist('2026-12-08', '09:00'), end: ist('2026-12-08', '10:00'), days: ['2026-12-08'] })
  const log = task({ type: 'log', start: ist('2026-12-02', '09:00'), end: ist('2026-12-06', '09:00'), days: ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'] })
  const ladder = task({ type: 'ladder', start: ist('2026-12-30', '12:00'), end: ist('2027-01-01', '12:00'), days: ['2026-12-30', '2026-12-31', '2027-01-01'] })

  it('splits trees from paths', () => {
    const l = monthLayout([tree, log], '2026-12')
    expect(l.trees.get(8)).toEqual([tree])
    expect(l.paths).toHaveLength(1)
    expect(l.paths[0]).toMatchObject({ fromN: 2, toN: 6, lane: 0, contBefore: false, contAfter: false })
  })
  it('clips a task that crosses into the next month and marks it', () => {
    const dec = monthLayout([ladder], '2026-12').paths[0]
    expect(dec).toMatchObject({ fromN: 30, toN: 31, contAfter: true, contBefore: false })
    const jan = monthLayout([ladder], '2027-01').paths[0]
    expect(jan).toMatchObject({ fromN: 1, toN: 1, contBefore: true, contAfter: false })
  })
  it('ignores tasks that do not touch the month', () => {
    const l = monthLayout([ladder], '2026-11')
    expect(l.paths).toEqual([])
    expect(l.trees.size).toBe(0)
  })
  it('gives overlapping paths their own lanes', () => {
    const other = { ...log, id: 'other' }
    const l = monthLayout([log, other], '2026-12')
    expect(l.paths.map((p) => p.lane).sort()).toEqual([0, 1])
    expect(l.laneCount).toBe(2)
  })
})

describe('dayLayout', () => {
  const day = '2026-12-08'
  it('measures a tree in exact minutes', () => {
    const t = task({ type: 'tree', start: ist(day, '09:15'), end: ist(day, '10:45'), days: [day] })
    const { bars } = dayLayout([t], day)
    expect(bars[0]).toMatchObject({ startMin: 555, endMin: 645, contBefore: false, contAfter: false })
  })
  it('shows a multi-day task entering and leaving at the board edges', () => {
    const t = task({ type: 'log', start: ist('2026-12-07', '20:00'), end: ist('2026-12-10', '08:00'), days: ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'] })
    expect(dayLayout([t], day).bars[0]).toMatchObject({ startMin: 0, endMin: 1440, contBefore: true, contAfter: true })
  })
  it('a task ending exactly at midnight does not continue', () => {
    const t = task({ type: 'snake', start: ist('2026-12-07', '20:00'), end: ist('2026-12-09', '00:00'), days: ['2026-12-07', '2026-12-08'] })
    expect(dayLayout([t], day).bars[0]).toMatchObject({ startMin: 0, endMin: 1440, contBefore: true, contAfter: false })
  })
  it('uses IST, not UTC, for the day', () => {
    const t = task({ type: 'tree', start: '2026-12-08T19:00:00.000Z', end: '2026-12-08T20:00:00.000Z', days: ['2026-12-09'] })
    expect(dayLayout([t], '2026-12-09').bars[0]).toMatchObject({ startMin: 30, endMin: 90 })
    expect(dayLayout([t], '2026-12-08').bars).toEqual([])
  })
  it('stacks overlapping tasks in lanes', () => {
    const a = task({ type: 'tree', start: ist(day, '09:00'), end: ist(day, '11:00'), days: [day] })
    const b = task({ type: 'tree', start: ist(day, '10:00'), end: ist(day, '12:00'), days: [day] })
    const c = task({ type: 'tree', start: ist(day, '11:00'), end: ist(day, '12:00'), days: [day] })
    const l = dayLayout([a, b, c], day)
    expect(l.laneCount).toBe(2)
    expect(l.bars.map((x) => x.lane)).toEqual([0, 1, 0])
  })
})

describe('barPieces', () => {
  it('cuts by hour with exact fractions', () => {
    const p = barPieces(555, 645, 12) // 9:15 to 10:45, both inside a left-to-right row
    expect(p).toHaveLength(2)
    expect(p[0]).toMatchObject({ hour: 9, x0: 0.25, x1: 1 })
    expect(p[1]).toMatchObject({ hour: 10, x0: 0, x1: 0.75 })
  })
  it('mirrors inside right-to-left rows', () => {
    const p = barPieces(6 * 60 + 15, 6 * 60 + 45, 6) // 6 columns, 4 rows: hour 6 starts the second band, running right to left
    expect(p[0]).toMatchObject({ row: 2, col: 5, rtl: true })
    expect(p[0].x0).toBeCloseTo(0.25)
    expect(p[0].x1).toBeCloseTo(0.75)
    const q = barPieces(6 * 60, 6 * 60 + 30, 6)
    expect(q[0].x0).toBeCloseTo(0.5) // the first half of the hour sits on the right
    expect(q[0].x1).toBeCloseTo(1)
  })
  it('covers a full day with 24 pieces', () => {
    expect(barPieces(0, 1440, 4)).toHaveLength(24)
  })
})

describe('drag ranges', () => {
  it('turns a day drag into whole days, either direction', () => {
    expect(dayRangeToInput('2026-12', 3, 5)).toEqual({ start: '2026-12-03T00:00', end: '2026-12-06T00:00' })
    expect(dayRangeToInput('2026-12', 5, 3)).toEqual({ start: '2026-12-03T00:00', end: '2026-12-06T00:00' })
    expect(dayRangeToInput('2026-12', 31, 31)).toEqual({ start: '2026-12-31T00:00', end: '2027-01-01T00:00' })
  })
  it('turns an hour drag into whole hours', () => {
    expect(hourRangeToInput('2026-12-08', 9, 11)).toEqual({ start: '2026-12-08T09:00', end: '2026-12-08T12:00' })
    expect(hourRangeToInput('2026-12-08', 23, 23)).toEqual({ start: '2026-12-08T23:00', end: '2026-12-09T00:00' })
  })
})

describe('curve helpers', () => {
  it('densify keeps the end points and spaces the rest', () => {
    const pts = densify([{ x: 0, y: 0 }, { x: 100, y: 0 }], 10)
    expect(pts).toHaveLength(11)
    expect(pts[0]).toEqual({ x: 0, y: 0 })
    expect(pts[10]).toEqual({ x: 100, y: 0 })
    expect(pts[5].x).toBeCloseTo(50)
  })
  it('densify follows a corner', () => {
    const pts = densify([{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }], 10)
    expect(pts[pts.length - 1]).toEqual({ x: 20, y: 20 })
    expect(pts).toContainEqual({ x: 20, y: 0 })
  })
  it('tangent points along the path', () => {
    const t = tangentAt([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }], 1)
    expect(t.tx).toBeCloseTo(1)
    expect(t.ty).toBeCloseTo(0)
  })
  it('wavy pins both ends and swings sideways in between', () => {
    const line = densify([{ x: 0, y: 0 }, { x: 120, y: 0 }], 4)
    const w = wavy(line, 8, 60)
    expect(w[0]).toEqual(line[0])
    expect(w[w.length - 1].y).toBeCloseTo(0)
    expect(w[w.length - 1].x).toBeCloseTo(120)
    const swing = Math.max(...w.map((p) => Math.abs(p.y)))
    expect(swing).toBeGreaterThan(6)
    expect(swing).toBeLessThanOrEqual(8.01)
  })
})

describe('calendarCells', () => {
  it('puts the 1st under its real weekday (Sunday first)', () => {
    const c = calendarCells('2026-12') // 1 Dec 2026 is a Tuesday
    expect(c[0]).toMatchObject({ n: 1, row: 0, col: 2 })
    expect(c[4]).toMatchObject({ n: 5, row: 0, col: 6 })
    expect(c[5]).toMatchObject({ n: 6, row: 1, col: 0 })
    expect(c[30]).toMatchObject({ n: 31, row: 4, col: 4 })
  })
  it('handles a month that starts on Sunday', () => {
    expect(calendarCells('2026-02')[0]).toMatchObject({ row: 0, col: 0 }) // 1 Feb 2026 is a Sunday
  })
})
