// How dates are written. Every visible date goes through writeDate, so one setting changes them all.

export const ORDERS = ['DMY', 'MDY', 'YMD', 'YDM', 'DYM', 'MYD'] as const
export const MONTHS = ['number', 'short', 'long'] as const
export const YEARS = ['full', 'short'] as const
export const SEPARATORS = [' ', '-', '/', '.'] as const
export const WEEKDAYS = ['none', 'short', 'long'] as const
export const PLACES = ['before', 'after'] as const

export interface DateFormat {
  order: (typeof ORDERS)[number]
  month: (typeof MONTHS)[number]
  year: (typeof YEARS)[number]
  sep: (typeof SEPARATORS)[number]
  weekday: (typeof WEEKDAYS)[number]
  /** Where the weekday goes. */
  place: (typeof PLACES)[number]
}

/** "Mon, 21 Dec 2026" */
export const DEFAULT_FORMAT: DateFormat = { order: 'DMY', month: 'short', year: 'full', sep: ' ', weekday: 'short', place: 'before' }

type DatePart = Pick<DateFormat, 'order' | 'month' | 'year' | 'sep'>

/** The common ones, by the name people know them by. */
export const PRESETS: { name: string; format: DatePart }[] = [
  { name: 'DD-MM-YYYY', format: { order: 'DMY', month: 'number', year: 'full', sep: '-' } },
  { name: 'MM-DD-YYYY', format: { order: 'MDY', month: 'number', year: 'full', sep: '-' } },
  { name: 'YYYY-MM-DD', format: { order: 'YMD', month: 'number', year: 'full', sep: '-' } },
  { name: 'DD/MM/YYYY', format: { order: 'DMY', month: 'number', year: 'full', sep: '/' } },
  { name: 'MM/DD/YYYY', format: { order: 'MDY', month: 'number', year: 'full', sep: '/' } },
  { name: 'D Mon YYYY', format: { order: 'DMY', month: 'short', year: 'full', sep: ' ' } },
  { name: 'Month D, YYYY', format: { order: 'MDY', month: 'long', year: 'full', sep: ' ' } },
]

const name = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...options }).format(new Date(`${day}T00:00:00Z`))

/** Writes "2026-12-21" in the given format. The weekday and the year can be left out where space is short. */
export function writeDate(day: string, f: DateFormat, show: { weekday?: boolean; year?: boolean } = {}): string {
  const { weekday = true, year = true } = show
  const numeric = f.month === 'number'
  const part = {
    D: numeric ? day.slice(8) : String(Number(day.slice(8))),
    M: f.month === 'number' ? day.slice(5, 7) : name(day, { month: f.month }),
    Y: f.year === 'full' ? day.slice(0, 4) : day.slice(2, 4),
  }
  const order = [...f.order].filter((k) => year || k !== 'Y') as (keyof typeof part)[]
  // "December 21, 2026": the comma everyone expects between the day and the year.
  const text = !numeric && f.sep === ' ' && f.order === 'MDY' && year ? `${part.M} ${part.D}, ${part.Y}` : order.map((k) => part[k]).join(f.sep)
  if (!weekday || f.weekday === 'none') return text
  const w = name(day, { weekday: f.weekday })
  return f.place === 'before' ? `${w}, ${text}` : `${text}, ${w}`
}
