// The maths behind the date and time picker. Values are IST clock readings like "2026-12-21T17:00".

import { addDays, istInputToIso, isoToInput, toLocalInput } from './ist'

export const dayOf = (value: string) => value.slice(0, 10)
export const minuteOf = (value: string) => Number(value.slice(11, 13)) * 60 + Number(value.slice(14, 16))

const ms = (value: string) => Date.parse(istInputToIso(value)!)

/** Minutes from start to end; negative when they are the wrong way round. */
export const minutesBetween = (start: string, end: string) => (ms(end) - ms(start)) / 60_000

export const addMinutes = (value: string, minutes: number) => isoToInput(new Date(ms(value) + minutes * 60_000).toISOString())

/** Moving the start keeps the length. If the end was not after the start, it becomes one hour later. */
export function moveStart(start: string, end: string, next: string): { start: string; end: string } {
  const length = minutesBetween(start, end)
  return { start: next, end: addMinutes(next, length > 0 ? length : 60) }
}

/** Midnight to midnight on the day the task starts. */
export const allDay = (start: string) => ({ start: toLocalInput(dayOf(start), 0), end: toLocalInput(addDays(dayOf(start), 1), 0) })

/** "30 min", "1 h 30 min", "2 days 4 h". */
export function lengthLabel(minutes: number): string {
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const rest = minutes % 60
  return [days && `${days} day${days === 1 ? '' : 's'}`, hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(' ')
}

/** Reads a typed time: "5", "5:20 pm", "1730", "9.30a". Without am or pm, 1 to 12 stay in the same half of the day as
 *  `current`. Returns minutes from midnight, or null if it isn't a time. */
export function parseClock(text: string, current: number): number | null {
  const m = /^(\d{1,2})[:. ]?(\d{2})?\s*(?:([ap])\.?m?\.?)?$/i.exec(text.trim())
  if (!m) return null
  let h = Number(m[1])
  const min = Number(m[2] ?? 0)
  const half = m[3]?.toLowerCase()
  if (min > 59 || h > 23 || (half && (h < 1 || h > 12))) return null
  const clock24 = !half && (h > 12 || m[1].startsWith('0'))
  if (!clock24) h = (h % 12) + ((half ? half === 'p' : current >= 720) ? 12 : 0)
  return h * 60 + min
}

/** Change one part of a time and keep the others. */
export function setPart(minute: number, part: { hour?: number; min?: number; pm?: boolean }): number {
  const hour = (part.hour ?? Math.floor(minute / 60)) % 12
  const pm = part.pm ?? minute >= 720
  return (hour + (pm ? 12 : 0)) * 60 + (part.min ?? minute % 60)
}
