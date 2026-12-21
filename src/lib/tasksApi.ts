import { auth } from './firebase'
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

/** Downloads the user's own backup file. */
export async function downloadBackup(): Promise<void> {
  const token = await auth?.currentUser?.getIdToken()
  const res = await fetch('/api/export', { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!res.ok) throw new Error('export failed')
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = 'tasks-backup.json'
  a.click()
  URL.revokeObjectURL(url)
}
