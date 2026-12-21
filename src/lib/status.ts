// The one place that turns a task and the clock into what people see.
//
// Three statuses are stored: pending, in_progress and completed. What is shown follows the task's own times:
//   before the start         → Pending      (or In progress, if someone started it early)
//   between start and end    → In progress
//   after the end            → Overdue
//   any time, once finished  → Completed

import { rangeLabel } from './ist'
import type { StoredStatus, Task } from './tasksApi'

export type Status = StoredStatus | 'overdue'

/** Most urgent first; every list, count and column uses this order. */
export const STATUSES: Status[] = ['overdue', 'in_progress', 'pending', 'completed']
export const STATUS_LABEL: Record<Status, string> = { pending: 'Pending', in_progress: 'In progress', completed: 'Completed', overdue: 'Overdue' }

type Timed = Pick<Task, 'status' | 'start' | 'end'>

export function statusAt(t: Timed, now: number): Status {
  if (t.status === 'completed') return 'completed'
  if (now >= Date.parse(t.end)) return 'overdue'
  if (t.status === 'in_progress' || now >= Date.parse(t.start)) return 'in_progress'
  return 'pending'
}

/** The statuses that can be true for these times right now. The first is what the clock alone would say. */
export function allowedStatuses(t: Pick<Task, 'start' | 'end'>, now: number): Status[] {
  if (now >= Date.parse(t.end)) return ['overdue', 'completed']
  if (now >= Date.parse(t.start)) return ['in_progress', 'completed']
  return ['pending', 'in_progress', 'completed']
}

/** What to save when someone picks a status. Picking what the clock already says goes back to following the clock. */
export function toStored(choice: Status, t: Pick<Task, 'start' | 'end'>, now: number): StoredStatus {
  if (choice === 'overdue' || choice === allowedStatuses(t, now)[0]) return 'pending'
  return choice
}

/** Why a status can't be picked, in words. Null when it can. */
export function whyNot(choice: Status, t: Pick<Task, 'start' | 'end'>, now: number): string | null {
  if (allowedStatuses(t, now).includes(choice)) return null
  if (choice === 'overdue') return 'A task becomes overdue by itself when its end time passes.'
  if (now >= Date.parse(t.end)) return 'The end time has passed. Move the task to a later time to reopen it.'
  return 'This task has already started. Move it to a later time to make it pending.'
}

/** "20 min", "3 h", "2 days": rounded down, so a deadline never looks further away than it is. */
export function span(ms: number): string {
  const min = Math.floor(ms / 60_000)
  if (min < 1) return 'less than a minute'
  if (min < 60) return `${min} min`
  if (min < 24 * 60) return `${Math.floor(min / 60)} h`
  const days = Math.floor(min / (24 * 60))
  return `${days} day${days === 1 ? '' : 's'}`
}

/** The one line that says where a task stands: "Ends in 3 h", "Overdue by 2 days". */
export function timeNote(t: Timed, now: number): string {
  const s = statusAt(t, now)
  if (s === 'completed') return 'Done'
  if (s === 'overdue') return `Overdue by ${span(now - Date.parse(t.end))}`
  if (s === 'in_progress') return `Ends in ${span(Date.parse(t.end) - now)}`
  return `Starts in ${span(Date.parse(t.start) - now)}`
}

/** Everything about a task in one line: the tooltip, and what screen readers say. */
export const describeTask = (t: Task, now: number) =>
  `${t.name}. ${STATUS_LABEL[statusAt(t, now)]}, ${timeNote(t, now).toLowerCase()}. ${rangeLabel(t.start, t.end)}`

export function countByStatus(tasks: Timed[], now: number): Record<Status, number> {
  const out: Record<Status, number> = { overdue: 0, in_progress: 0, pending: 0, completed: 0 }
  for (const t of tasks) out[statusAt(t, now)]++
  return out
}
