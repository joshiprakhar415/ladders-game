import { describe, expect, it } from 'vitest'
import { DEFAULT_FORMAT, MONTHS, ORDERS, PRESETS, SEPARATORS, writeDate, YEARS } from './dateFormat'
import { filterTasks, toCsv, toJson, type ExportFilter } from './exportTasks'
import { parsePrefs } from './prefs'
import { STATUSES } from './status'
import type { StoredTask } from './tasksApi'

const DAY = '2026-12-08' // a Tuesday

describe('writeDate', () => {
  it('writes every preset', () => {
    expect(PRESETS.map((p) => writeDate(DAY, { ...DEFAULT_FORMAT, ...p.format }, { weekday: false }))).toEqual([
      '08-12-2026', '12-08-2026', '2026-12-08', '08/12/2026', '12/08/2026', '8 Dec 2026', 'December 8, 2026',
    ])
  })
  it('puts the weekday before, after or nowhere', () => {
    expect(writeDate(DAY, DEFAULT_FORMAT)).toBe('Tue, 8 Dec 2026')
    expect(writeDate(DAY, { ...DEFAULT_FORMAT, weekday: 'long', place: 'after' })).toBe('8 Dec 2026, Tuesday')
    expect(writeDate(DAY, { ...DEFAULT_FORMAT, weekday: 'none' })).toBe('8 Dec 2026')
  })
  it('drops the year cleanly in every combination', () => {
    for (const order of ORDERS) for (const month of MONTHS) for (const sep of SEPARATORS) for (const year of YEARS) {
      const text = writeDate(DAY, { ...DEFAULT_FORMAT, order, month, sep, year }, { weekday: false, year: false })
      expect(text.split(sep)).toHaveLength(2)
      expect(text).not.toContain('26')
    }
  })
})

describe('parsePrefs', () => {
  it('uses the defaults for anything missing or damaged', () => {
    const plain = { theme: 'light', date: DEFAULT_FORMAT }
    for (const raw of [null, '', 'nope', 'null', '[]', '{"theme":"pink","date":{"order":"XYZ"}}']) expect(parsePrefs(raw)).toEqual(plain)
  })
  it('keeps what is valid', () => {
    const p = parsePrefs('{"theme":"dark","date":{"order":"YMD","sep":"-"}}')
    expect([p.theme, p.date.order, p.date.sep, p.date.month]).toEqual(['dark', 'YMD', '-', 'short'])
  })
})

const NOW = Date.parse('2026-12-10T06:30:00Z')
const task = (name: string, start: string, end: string, more: Partial<StoredTask> = {}): StoredTask => ({
  id: name, name, description: '', status: 'pending', start, end, months: [], ...more,
})
const TASKS = [
  task('Late', '2026-12-08T03:30:00Z', '2026-12-08T04:30:00Z'),
  task('Until midnight', '2026-12-09T03:30:00Z', '2026-12-09T18:30:00Z', { status: 'completed' }),
  task('Running', '2026-12-09T03:30:00Z', '2026-12-12T04:30:00Z'),
  task('Next', '2026-12-20T03:30:00Z', '2026-12-20T04:30:00Z', { description: 'Bring the Report' }),
]
const all: ExportFilter = { statuses: STATUSES, from: null, to: null, text: '' }
const names = (f: Partial<ExportFilter>) => filterTasks(TASKS, { ...all, ...f }, NOW).map((t) => t.name)

describe('filterTasks', () => {
  it('filters by the status people see, including overdue', () => {
    expect(names({})).toHaveLength(4)
    expect(names({ statuses: ['overdue'] })).toEqual(['Late'])
    expect(names({ statuses: ['in_progress', 'completed'] })).toEqual(['Until midnight', 'Running'])
    expect(names({ statuses: [] })).toEqual([])
  })
  it('keeps tasks that touch the dates', () => {
    expect(names({ from: '2026-12-10' })).toEqual(['Running', 'Next'])
    expect(names({ to: '2026-12-08' })).toEqual(['Late'])
    expect(names({ from: '2026-12-10', to: '2026-12-11' })).toEqual(['Running'])
  })
  it('searches names and descriptions', () => {
    expect(names({ text: ' report ' })).toEqual(['Next'])
  })
})

describe('files', () => {
  it('writes CSV with the chosen dates, quoting and no live formulas', () => {
    const t = task('=1+1', '2026-12-08T03:30:00Z', '2026-12-08T04:30:00Z', { description: 'say "hi",\nthen go' })
    const csv = toCsv([t], { ...DEFAULT_FORMAT, ...PRESETS[0].format }, NOW)
    expect(csv.startsWith('\uFEFFName,Status,')).toBe(true)
    expect(csv).toContain('\'=1+1,Overdue,08-12-2026,9:00 am,08-12-2026,10:00 am,"say ""hi"",\nthen go"')
  })
  it('writes JSON with the status people see', () => {
    expect(JSON.parse(toJson(TASKS, NOW)).tasks.map((t: { status: string }) => t.status)).toEqual(['overdue', 'completed', 'in_progress', 'pending'])
  })
})
