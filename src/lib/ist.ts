// Times are stored in UTC by the API and shown in IST (UTC+5:30, no daylight saving).

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000

const dateTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

const dayOnly = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short' })

/** "2026-12-08T09:00" typed as IST (from a datetime-local input) → UTC ISO string, or null if it isn't valid. */
export function istInputToIso(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null
  const d = new Date(`${local}:00+05:30`)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** A UTC ISO string → "8 Dec 2026, 9:00 am" in IST. */
export function formatIst(iso: string): string {
  return dateTime.format(new Date(iso)).replace(/\s?(am|pm)/i, (_, ap: string) => ` ${ap.toLowerCase()}`)
}

/** "2026-12-08" → "8 Dec". */
export function formatDay(day: string): string {
  return dayOnly.format(new Date(`${day}T00:00:00Z`))
}

/** The current month in IST as "YYYY-MM". */
export function currentMonthIst(now: Date = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 7)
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

/** "2026-12-08" → "Tuesday, 8 December 2026". */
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
