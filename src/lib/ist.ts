// Times are stored in UTC by the API and shown in IST (UTC+5:30, no daylight saving).

import { writeDate } from './dateFormat'
import { getPrefs } from './prefs'

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000

/** "2026-12-08T09:00" typed as IST (from a datetime-local input) → UTC ISO string, or null if it isn't valid. */
export function istInputToIso(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null
  const d = new Date(`${local}:00+05:30`)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** A UTC ISO string → "8 Dec 2026, 9:00 am" in IST. */
export function formatIst(iso: string): string {
  const { day, minute } = istDayMinute(iso)
  return `${writeDate(day, getPrefs().date, { weekday: false })}, ${minuteLabel(minute)}`
}

/** "2026-12-08" → "8 Dec", in the chosen date format. Without a year unless asked. */
export const formatDay = (day: string, year = false) => writeDate(day, getPrefs().date, { weekday: false, year })

/** "2026-12-08" → "Tue, 8 Dec 2026", in the chosen date format. */
export const formatFullDay = (day: string) => writeDate(day, getPrefs().date)

/** The calendar days (IST) a task touches. Ending exactly at midnight does not touch the next day.
 *  The API sends this too; the app only works it out itself while a change is still being saved. */
export function daysTouched(start: string, end: string): string[] {
  const last = istDayMinute(new Date(Date.parse(end) - 1).toISOString()).day
  const out = [istDayMinute(start).day]
  while (out[out.length - 1] < last) out.push(addDays(out[out.length - 1], 1))
  return out
}

/** A UTC ISO time → the value a datetime-local input shows (IST clock). */
export function isoToInput(iso: string): string {
  const { day, minute } = istDayMinute(iso)
  return toLocalInput(day, minute)
}

/** 570 → "9:30 am"; 1440 → "12:00 am". */
export function minuteLabel(min: number): string {
  const h = Math.floor(min / 60) % 24
  return `${h % 12 === 0 ? 12 : h % 12}:${pad(min % 60)} ${h < 12 ? 'am' : 'pm'}`
}

/** "9 am", "9:30 am": no ":00", so times stay short enough to scan. */
const shortClock = (min: number) => minuteLabel(min).replace(':00', '')

/** "9 – 11 am", "11:30 am – 1 pm". */
export function clockRange(from: number, to: number): string {
  const [a, b] = [shortClock(from), shortClock(to)]
  return `${a.slice(-2) === b.slice(-2) && from < to ? a.slice(0, -3) : a} – ${b}`
}

/** "9 – 11 am" on one day, "14 Dec, 8 am – 16 Dec, 8 pm" over several, "All day" from midnight to midnight. */
export function rangeLabel(start: string, end: string): string {
  const s = istDayMinute(start)
  const e = istDayMinute(end)
  if (Date.parse(end) - Date.parse(start) === 86_400_000 && s.minute === 0) return 'All day'
  if (daysTouched(start, end).length === 1) return clockRange(s.minute, e.minute)
  return `${formatDay(s.day)}, ${shortClock(s.minute)} – ${formatDay(e.day)}, ${shortClock(e.minute)}`
}

/** The next whole hour in IST as a datetime-local value, plus `plusHours`. */
export function nextHourIst(now: Date = new Date(), plusHours = 0): string {
  const hour = 60 * 60 * 1000
  const shifted = Math.floor((now.getTime() + IST_OFFSET_MS) / hour) * hour + hour * (1 + plusHours)
  return new Date(shifted).toISOString().slice(0, 16)
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Today in IST as "YYYY-MM-DD". */
export function todayIst(now: Date = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10)
}

/** Minutes since midnight IST for the given moment. */
export function minutesIst(now: Date = new Date()): number {
  const d = new Date(now.getTime() + IST_OFFSET_MS)
  return d.getUTCHours() * 60 + d.getUTCMinutes()
}

/** "2026-12" + n months → "2027-01". */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const idx = y * 12 + (m - 1) + n
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

/** "2026-12" → "December 2026". */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(Date.UTC(y, m - 1, 1)))
}

/** "2026-12-08" → "Tue". */
export function weekdayShort(day: string): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', weekday: 'short' }).format(new Date(`${day}T00:00:00Z`))
}

/** "2026-12-08" → "Tuesday, 8 December 2026". For screen readers: what people see is formatFullDay. */
export function dayLabel(day: string): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(`${day}T00:00:00Z`),
  )
}

export function addDays(day: string, n: number): string {
  return new Date(new Date(`${day}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10)
}

/** The IST calendar day and minute-of-day for a UTC ISO time. */
export function istDayMinute(iso: string): { day: string; minute: number } {
  const d = new Date(new Date(iso).getTime() + IST_OFFSET_MS)
  return { day: d.toISOString().slice(0, 10), minute: d.getUTCHours() * 60 + d.getUTCMinutes() }
}

/** A datetime-local value (IST clock) for a day and minute-of-day. Minute 1440 becomes 00:00 of the next day. */
export function toLocalInput(day: string, minute: number): string {
  const d = minute >= 1440 ? addDays(day, 1) : day
  const m = minute >= 1440 ? minute - 1440 : minute
  return `${d}T${pad(Math.floor(m / 60))}:${pad(m % 60)}`
}

/** "9 am", "12 pm" for an hour 0-23. */
export function hourLabel(h: number): string {
  const ap = h < 12 ? 'am' : 'pm'
  return `${h % 12 === 0 ? 12 : h % 12} ${ap}`
}

/** Whole days from a to b: dayDiff('2026-12-08', '2026-12-10') is 2. */
export const dayDiff = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)
