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
