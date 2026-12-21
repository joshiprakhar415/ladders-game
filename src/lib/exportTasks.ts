// Picks tasks for an export and writes them as a CSV or JSON file.

import { writeDate, type DateFormat } from './dateFormat'
import { istDayMinute, minuteLabel } from './ist'
import { STATUS_LABEL, statusAt, type Status } from './status'
import type { StoredTask } from './tasksApi'

export interface ExportFilter {
  statuses: Status[]
  /** First and last day (IST), both included. Null means no limit. */
  from: string | null
  to: string | null
  text: string
}

/** A task is in when any part of it falls inside the dates, its status is picked, and its name or description has the text. */
export function filterTasks<T extends StoredTask>(tasks: T[], f: ExportFilter, now: number): T[] {
  const text = f.text.trim().toLowerCase()
  return tasks.filter((t) => {
    // Ending exactly at midnight does not touch the next day.
    const last = istDayMinute(new Date(Date.parse(t.end) - 1).toISOString()).day
    return (
      f.statuses.includes(statusAt(t, now)) &&
      (!f.from || last >= f.from) &&
      (!f.to || istDayMinute(t.start).day <= f.to) &&
      (!text || `${t.name}\n${t.description}`.toLowerCase().includes(text))
    )
  })
}

/** Quotes a value for CSV. A leading = + - @ would run as a formula in a spreadsheet, so it is made plain text. */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

export function toCsv(tasks: StoredTask[], format: DateFormat, now: number): string {
  const when = (iso: string) => {
    const { day, minute } = istDayMinute(iso)
    return [writeDate(day, format, { weekday: false }), minuteLabel(minute)]
  }
  const rows = tasks.map((t) => [t.name, STATUS_LABEL[statusAt(t, now)], ...when(t.start), ...when(t.end), t.description])
  const head = ['Name', 'Status', 'Start date', 'Start time (IST)', 'End date', 'End time (IST)', 'Description']
  // The mark at the front makes Excel read names in any language correctly.
  return '\uFEFF' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

export const toJson = (tasks: StoredTask[], now: number) =>
  JSON.stringify(
    {
      exportedAt: new Date(now).toISOString(),
      tasks: tasks.map((t) => ({ name: t.name, description: t.description, status: statusAt(t, now), start: t.start, end: t.end })),
    },
    null,
    2,
  )

export function saveFile(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
