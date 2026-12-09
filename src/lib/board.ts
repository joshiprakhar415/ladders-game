// Pure board maths: where squares go, which lane an object sits in, how long a bar is.
// No React and no drawing in here, so every rule can be tested.

import { addDays, daysInMonth, istDayMinute, toLocalInput, weekdayShort } from './ist'
import type { Task } from './tasksApi'

export interface Cell {
  n: number
  day: string
  row: number
  col: number
  rtl: boolean
  weekday: string
}

/** Zigzag: the first row runs left to right, the next right to left, and so on.
 *  Without `rows` the path starts at the top (month board). With `rows` it starts at the bottom and climbs,
 *  like a real snakes-and-ladders board (day board). `rtl` says which way the path runs along that row. */
export function zigzag(i: number, cols: number, rows?: number): { row: number; col: number; rtl: boolean } {
  const band = Math.floor(i / cols)
  const c = i % cols
  const rtl = band % 2 === 1
  return { row: rows === undefined ? band : rows - 1 - band, col: rtl ? cols - 1 - c : c, rtl }
}

export function monthCells(month: string, cols: number): Cell[] {
  return Array.from({ length: daysInMonth(month) }, (_, i) => {
    const day = `${month}-${String(i + 1).padStart(2, '0')}`
    return { n: i + 1, day, weekday: weekdayShort(day), ...zigzag(i, cols) }
  })
}

/** The month laid out like a wall calendar: weeks run left to right, Sunday first, the 1st under its real weekday. */
export function calendarCells(month: string): Cell[] {
  const first = new Date(`${month}-01T00:00:00Z`).getUTCDay()
  return Array.from({ length: daysInMonth(month) }, (_, i) => {
    const day = `${month}-${String(i + 1).padStart(2, '0')}`
    return { n: i + 1, day, weekday: weekdayShort(day), row: Math.floor((first + i) / 7), col: (first + i) % 7, rtl: false }
  })
}

export const rowsFor = (count: number, cols: number) => Math.ceil(count / cols)

/** Lanes so that things which share squares sit side by side. Returns a lane per item and the lane count. */
export function assignLanes<T>(items: T[], range: (t: T) => [number, number]): { lanes: number[]; count: number } {
  const order = items.map((_, i) => i).sort((a, b) => range(items[a])[0] - range(items[b])[0] || range(items[a])[1] - range(items[b])[1])
  const laneEnds: number[] = []
  const lanes = new Array<number>(items.length).fill(0)
  for (const i of order) {
    const [from, to] = range(items[i])
    let lane = laneEnds.findIndex((end) => end < from)
    if (lane === -1) lane = laneEnds.length
    laneEnds[lane] = to
    lanes[i] = lane
  }
  return { lanes, count: Math.max(1, laneEnds.length) }
}

export interface PathObject {
  task: Task
  fromN: number
  toN: number
  lane: number
  contBefore: boolean
  contAfter: boolean
}

export interface MonthLayout {
  trees: Map<number, Task[]>
  paths: PathObject[]
  laneCount: number
}

/** What to draw on a month board: trees inside a square, everything longer as a path across squares. */
export function monthLayout(tasks: Task[], month: string): MonthLayout {
  const trees = new Map<number, Task[]>()
  const raw: Omit<PathObject, 'lane'>[] = []
  for (const task of tasks) {
    const inMonth = task.days.filter((d) => d.startsWith(month)).map((d) => Number(d.slice(8)))
    if (inMonth.length === 0) continue
    if (task.type === 'tree') {
      const n = inMonth[0]
      trees.set(n, [...(trees.get(n) ?? []), task])
      continue
    }
    raw.push({
      task,
      fromN: Math.min(...inMonth),
      toN: Math.max(...inMonth),
      contBefore: task.days[0] < `${month}-01`,
      contAfter: task.days[task.days.length - 1] > `${month}-${String(daysInMonth(month)).padStart(2, '0')}`,
    })
  }
  const { lanes, count } = assignLanes(raw, (o) => [o.fromN, o.toN])
  return { trees, paths: raw.map((o, i) => ({ ...o, lane: lanes[i] })), laneCount: count }
}

export interface DayBar {
  task: Task
  startMin: number
  endMin: number
  contBefore: boolean
  contAfter: boolean
  lane: number
}

/** The part of each task that falls inside one IST day, in minutes from midnight. */
export function dayLayout(tasks: Task[], day: string): { bars: DayBar[]; laneCount: number } {
  const raw: Omit<DayBar, 'lane'>[] = []
  for (const task of tasks) {
    if (!task.days.includes(day)) continue
    const s = istDayMinute(task.start)
    const e = istDayMinute(task.end)
    const contBefore = s.day < day
    let endMin = e.minute
    let contAfter = false
    if (e.day > day) {
      endMin = 1440
      contAfter = !(e.day === addDays(day, 1) && e.minute === 0) // ending exactly at midnight does not continue
    }
    raw.push({ task, startMin: contBefore ? 0 : s.minute, endMin, contBefore, contAfter })
  }
  const { lanes, count } = assignLanes(raw, (b) => [b.startMin, b.endMin - 1])
  return { bars: raw.map((b, i) => ({ ...b, lane: lanes[i] })), laneCount: count }
}

export interface Piece {
  hour: number
  row: number
  col: number
  rtl: boolean
  /** Position inside the square, 0 to 1 from the left edge, already mirrored for right-to-left rows. */
  x0: number
  x1: number
}

/** Cuts a bar into one piece per hour square, so its length matches the exact start and end minutes. */
export function barPieces(startMin: number, endMin: number, cols: number): Piece[] {
  const rows = rowsFor(24, cols)
  const out: Piece[] = []
  for (let h = Math.floor(startMin / 60); h < Math.ceil(endMin / 60); h++) {
    const a = (Math.max(startMin, h * 60) - h * 60) / 60
    const b = (Math.min(endMin, (h + 1) * 60) - h * 60) / 60
    const { row, col, rtl } = zigzag(h, cols, rows)
    out.push({ hour: h, row, col, rtl, x0: rtl ? 1 - b : a, x1: rtl ? 1 - a : b })
  }
  return out
}

/** A drag over days n1..n2 (either order) → a full-day task range for the create form. */
export function dayRangeToInput(month: string, n1: number, n2: number): { start: string; end: string } {
  const lo = Math.min(n1, n2)
  const hi = Math.max(n1, n2)
  const first = `${month}-${String(lo).padStart(2, '0')}`
  const last = `${month}-${String(hi).padStart(2, '0')}`
  return { start: toLocalInput(first, 0), end: toLocalInput(addDays(last, 1), 0) }
}

/** A drag over hour squares h1..h2 → start and end for the create form, snapped to whole hours. */
export function hourRangeToInput(day: string, h1: number, h2: number): { start: string; end: string } {
  const lo = Math.min(h1, h2)
  const hi = Math.max(h1, h2)
  return { start: toLocalInput(day, lo * 60), end: toLocalInput(day, (hi + 1) * 60) }
}

export interface Pt {
  x: number
  y: number
}

/** Fills a polyline with points about `step` apart, so it can be bent smoothly. */
export function densify(path: Pt[], step: number): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i]
    const b = path[i + 1]
    const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / step))
    for (let k = 0; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n })
  }
  out.push(path[path.length - 1])
  return out
}

/** The unit direction the path runs in at point i. */
export function tangentAt(pts: Pt[], i: number): { tx: number; ty: number } {
  const next = pts[Math.min(i + 1, pts.length - 1)]
  const prev = pts[Math.max(i - 1, 0)]
  const dx = next.x - prev.x
  const dy = next.y - prev.y
  const len = Math.hypot(dx, dy) || 1
  return { tx: dx / len, ty: dy / len }
}

/** Swings a path from side to side like a slithering snake. The first and last points stay where they are. */
export function wavy(pts: Pt[], amp: number, period: number): Pt[] {
  let travelled = 0
  return pts.map((p, i) => {
    if (i > 0) travelled += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y)
    const { tx, ty } = tangentAt(pts, i)
    const ease = Math.min(1, i / 3, (pts.length - 1 - i) / 3)
    const off = Math.sin((travelled / period) * Math.PI * 2) * amp * ease
    return { x: p.x - ty * off, y: p.y + tx * off }
  })
}
