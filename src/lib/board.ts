// Pure calendar maths: where days go, which lane a bar sits in, how long a block is.
// No React and no drawing in here, so every rule can be tested.

import { addDays, daysInMonth, istDayMinute, toLocalInput } from './ist'
import type { Task } from './tasksApi'

/** The weeks of a month, Sunday first. Days outside the month are null. */
export function monthWeeks(month: string): (string | null)[][] {
  const first = new Date(`${month}-01T00:00:00Z`).getUTCDay()
  const count = daysInMonth(month)
  return Array.from({ length: Math.ceil((first + count) / 7) }, (_, w) =>
    Array.from({ length: 7 }, (_, c) => {
      const n = w * 7 + c - first + 1
      return n >= 1 && n <= count ? `${month}-${String(n).padStart(2, '0')}` : null
    }),
  )
}

/** The seven days of the week a day is in, Sunday first. */
export function weekOf(day: string): string[] {
  const start = addDays(day, -new Date(`${day}T00:00:00Z`).getUTCDay())
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

export const monthsOf = (days: string[]): string[] => [...new Set(days.map((d) => d.slice(0, 7)))]

/** Lanes so that things which share space sit side by side. Items are placed in the order given. */
export function assignLanes<T>(items: T[], range: (t: T) => [number, number]): { lanes: number[]; count: number } {
  const taken: [number, number][][] = []
  const lanes = items.map((item) => {
    const [from, to] = range(item)
    let lane = taken.findIndex((l) => l.every(([a, b]) => to < a || from > b))
    if (lane === -1) lane = taken.push([]) - 1
    taken[lane].push([from, to])
    return lane
  })
  return { lanes, count: Math.max(1, taken.length) }
}

export interface Segment {
  task: Task
  /** Columns in this row, both included. */
  from: number
  to: number
  lane: number
  contBefore: boolean
  contAfter: boolean
}

/** The bars for one row of days (a week of the month, or the strip above the timeline). Longer bars go on top and
 *  completed ones go last, so when a day is full it is finished work that folds away. */
export function rowLayout(tasks: Task[], days: (string | null)[]): Segment[] {
  const raw: Omit<Segment, 'lane'>[] = []
  for (const task of tasks) {
    const cols = days.flatMap((d, i) => (d && task.days.includes(d) ? [i] : []))
    if (cols.length === 0) continue
    const from = cols[0]
    const to = cols[cols.length - 1]
    raw.push({ task, from, to, contBefore: task.days[0] < days[from]!, contAfter: task.days[task.days.length - 1] > days[to]! })
  }
  const done = (s: (typeof raw)[number]) => Number(s.task.status === 'completed')
  raw.sort((a, b) => done(a) - done(b) || a.from - b.from || b.to - b.from - (a.to - a.from) || a.task.start.localeCompare(b.task.start) || a.task.id.localeCompare(b.task.id))
  const { lanes } = assignLanes(raw, (s) => [s.from, s.to])
  return raw.map((s, i) => ({ ...s, lane: lanes[i] }))
}

export interface Block {
  task: Task
  startMin: number
  endMin: number
  lane: number
  /** How many lanes the group of overlapping blocks needs, so only blocks that clash get narrower. */
  lanes: number
  contBefore: boolean
  contAfter: boolean
}

/** Tasks of 24 hours or more go in the strip above the timeline, like all-day events. */
export const isLong = (t: Task) => Date.parse(t.end) - Date.parse(t.start) >= 24 * 60 * 60 * 1000

/** The part of each task that falls inside one IST day, in minutes from midnight.
 *  `minLength` is the shortest block that can be drawn: shorter tasks still claim that much room. */
export function dayLayout(tasks: Task[], day: string, minLength = 0): Block[] {
  const raw: Omit<Block, 'lane' | 'lanes'>[] = []
  for (const task of tasks) {
    if (!task.days.includes(day)) continue
    const s = istDayMinute(task.start)
    const e = istDayMinute(task.end)
    const contBefore = s.day < day
    const contAfter = e.day > addDays(day, 1) || (e.day > day && e.minute > 0) // ending exactly at midnight does not continue
    raw.push({ task, startMin: contBefore ? 0 : s.minute, endMin: e.day > day ? 1440 : e.minute, contBefore, contAfter })
  }
  raw.sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin || a.task.id.localeCompare(b.task.id))

  const out: Block[] = []
  let group: typeof raw = []
  let groupEnd = -1
  const drawnEnd = (b: (typeof raw)[number]) => Math.max(b.endMin, b.startMin + minLength)
  const flush = () => {
    const { lanes, count } = assignLanes(group, (b) => [b.startMin, drawnEnd(b) - 1])
    group.forEach((b, i) => out.push({ ...b, lane: lanes[i], lanes: count }))
    group = []
  }
  for (const b of raw) {
    if (group.length && b.startMin >= groupEnd) flush()
    groupEnd = group.length ? Math.max(groupEnd, drawnEnd(b)) : drawnEnd(b)
    group.push(b)
  }
  if (group.length) flush()
  return out
}

/** A drag over days (either order) → times for the add form: 9 am on the first day to 6 pm on the last. */
export function dayRangeToInput(a: string, b: string): { start: string; end: string } {
  const [first, last] = a <= b ? [a, b] : [b, a]
  return { start: toLocalInput(first, 9 * 60), end: toLocalInput(last, 18 * 60) }
}

export const SNAP = 15
export const snap = (minute: number) => Math.round(minute / SNAP) * SNAP

/** Move both ends of a task by a number of minutes. */
export function shiftTimes(t: Pick<Task, 'start' | 'end'>, minutes: number): { start: string; end: string } {
  const by = (iso: string) => new Date(Date.parse(iso) + minutes * 60_000).toISOString()
  return { start: by(t.start), end: by(t.end) }
}

/** Move only the end, never closer than one snap step to the start. */
export function resizeEnd(t: Pick<Task, 'start' | 'end'>, minutes: number): { start: string; end: string } {
  const end = Math.max(Date.parse(t.start) + SNAP * 60_000, Date.parse(t.end) + minutes * 60_000)
  return { start: t.start, end: new Date(end).toISOString() }
}
