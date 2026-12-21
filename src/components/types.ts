import type { Task } from '../lib/tasksApi'

/** What every calendar view needs. The page decides what each action does. */
export interface CalendarProps {
  tasks: Task[]
  today: string
  /** The current time in milliseconds; ticks every minute. */
  now: number
  /** Open the add form with these times (IST clock readings like 2026-12-21T17:00). */
  onAdd: (range: { start: string; end: string }) => void
  onOpenDay: (day: string) => void
  onOpenTask: (task: Task) => void
  onReschedule: (task: Task, times: { start: string; end: string }) => void
}
