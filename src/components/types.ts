import type { Task } from '../lib/tasksApi'

/** What every calendar view needs. The page decides what each action does. */
export interface CalendarProps {
  tasks: Task[]
  today: string
  /** The current time in milliseconds; ticks every minute. */
  now: number
  /** Open the add form: with exact times, or with a sensible hour on a day. Times are datetime-local values (IST). */
  onAdd: (range: { start: string; end: string } | null, day?: string) => void
  onOpenDay: (day: string) => void
  onOpenTask: (task: Task) => void
  onReschedule: (task: Task, times: { start: string; end: string }) => void
}
