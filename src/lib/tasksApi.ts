import { auth } from './firebase'
import { apiFetch } from './api'

export type ObjectKind = 'tree' | 'ladder' | 'log' | 'snake'

export interface Task {
  id: string
  name: string
  start: string
  end: string
  months: string[]
  days: string[]
  dayCount: number
  type: ObjectKind
}

export interface Classification {
  type: ObjectKind
  dayCount: number
  days: string[]
  months: string[]
}

export interface ObjectTypeInfo {
  type: ObjectKind
  label: string
  priority: number
  rule: string
}

export type CreateResult =
  | { saved: true; task: Task; overlaps: Task[] }
  | { saved: false; warning: 'overlap'; overlaps: Task[] }

export const createTask = (name: string, start: string, end: string, confirm = false) =>
  apiFetch<CreateResult>('/api/tasks', { method: 'POST', json: { name, start, end, confirm } })

export const listMonth = (month: string) => apiFetch<{ tasks: Task[] }>(`/api/tasks?month=${encodeURIComponent(month)}`)

export const deleteTask = (id: string, keepalive = false) =>
  apiFetch<unknown>(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE', keepalive })

export const classify = (start: string, end: string) =>
  apiFetch<Classification>(`/api/tasks/classify?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`)

export const objectTypes = () => apiFetch<{ types: ObjectTypeInfo[] }>('/api/object-types')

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
