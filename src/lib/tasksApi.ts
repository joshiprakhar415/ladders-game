import { apiFetch } from './api'

/** What is saved. "Overdue" is worked out from the clock: see status.ts. */
export type StoredStatus = 'pending' | 'in_progress' | 'completed'

export interface Task {
  id: string
  name: string
  description: string
  status: StoredStatus
  start: string
  end: string
  months: string[]
  days: string[]
}

export interface TaskFields {
  name: string
  description: string
  status: StoredStatus
  start: string
  end: string
}

export type SaveResult =
  | { saved: true; task: Task; overlaps: Task[] }
  | { saved: false; warning: 'overlap'; overlaps: Task[] }

export const createTask = (fields: TaskFields, confirm = false) =>
  apiFetch<SaveResult>('/api/tasks', { method: 'POST', json: { ...fields, confirm } })

export const updateTask = (id: string, changes: Partial<TaskFields>, confirm = false) =>
  apiFetch<SaveResult>(`/api/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', json: { ...changes, confirm } })

export const listMonth = (month: string) => apiFetch<{ tasks: Task[] }>(`/api/tasks?month=${encodeURIComponent(month)}`)

export const listOverdue = () => apiFetch<{ tasks: Task[] }>('/api/tasks/overdue')

export const deleteTask = (id: string, keepalive = false) =>
  apiFetch<unknown>(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE', keepalive })

/** A task as it is saved: like Task, without the days it touches. */
export type StoredTask = Omit<Task, 'days'>

/** Every task there is, for an export. */
export const listAll = () => apiFetch<{ tasks: StoredTask[] }>('/api/export')
