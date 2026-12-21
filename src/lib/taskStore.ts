// One place that holds the tasks the page is showing.
//  - Month cache: a month is fetched once, then reused for a few minutes, so flipping around the board costs no
//    database reads. Creating, editing or deleting updates the cache by hand.
//  - Overdue list: unfinished tasks from any month, cached the same way under the key "overdue".
//  - Quick changes: a new status or time shows at once and is undone if the server refuses it.
//  - Undo delete: a deleted task disappears at once, but the DELETE call is only sent after 5 seconds, so Undo is free.

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { auth } from './firebase'
import { ApiError } from './api'
import { daysTouched } from './ist'
import { deleteTask, listMonth, listOverdue, updateTask, type Task, type TaskFields } from './tasksApi'

const FRESH_MS = 5 * 60 * 1000
export const UNDO_MS = 5000
export const OVERDUE = 'overdue'

interface Entry {
  tasks: Task[]
  at: number
}

const cache = new Map<string, Entry>()
const inflight = new Map<string, Promise<void>>()
const pending = new Map<string, { task: Task; timer: ReturnType<typeof setTimeout> }>()
const errors = new Map<string, string>()
const listeners = new Set<() => void>()
let version = 0
let pendingList: Task[] = []

function emit() {
  version++
  pendingList = [...pending.values()].map((p) => p.task)
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
const snapshot = () => version

// v2: tasks have a status and a description. Older cached copies are ignored.
const prefix = () => `tasks:v2:${auth?.currentUser?.uid ?? 'anon'}:`
const key = (month: string) => prefix() + month

function readSession(month: string): Entry | null {
  try {
    const raw = sessionStorage.getItem(key(month))
    return raw ? (JSON.parse(raw) as Entry) : null
  } catch {
    return null
  }
}
function writeSession(month: string, entry: Entry) {
  try {
    sessionStorage.setItem(key(month), JSON.stringify(entry))
  } catch {
    /* storage full or blocked: the in-memory cache still works */
  }
}

function setEntry(month: string, tasks: Task[]) {
  const entry = { tasks, at: Date.now() }
  cache.set(month, entry)
  writeSession(month, entry)
}

/** Bring months cached before a page reload back into memory, so a change reaches every copy of a task. */
function hydrate() {
  try {
    const p = prefix()
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i)
      const month = k?.startsWith(p) ? k.slice(p.length) : null
      if (month && !cache.has(month)) {
        const e = readSession(month)
        if (e) cache.set(month, e)
      }
    }
  } catch {
    /* storage blocked: nothing to bring back */
  }
}

/** Load a month (or the overdue list) unless a fresh copy is cached. `force` always asks the server. */
export function loadMonth(month: string, force = false): Promise<void> {
  const known = cache.get(month) ?? readSession(month)
  if (known && !cache.has(month)) cache.set(month, known)
  if (!force && known && Date.now() - known.at < FRESH_MS) return Promise.resolve()
  const running = inflight.get(month)
  if (running) return running
  const p = (month === OVERDUE ? listOverdue() : listMonth(month))
    .then((r) => {
      setEntry(month, r.tasks)
      errors.delete(month)
    })
    .catch((e: unknown) => {
      errors.set(month, e instanceof ApiError && e.status === 0 ? 'offline' : e instanceof ApiError ? e.message : 'failed')
    })
    .finally(() => {
      inflight.delete(month)
      emit()
    })
  inflight.set(month, p)
  emit()
  return p
}

const belongs = (task: Task, key: string) =>
  key === OVERDUE ? task.status !== 'completed' && Date.parse(task.end) <= Date.now() : task.months.includes(key)

/** Put a saved task into every cached month it touches, and take it out of the ones it left. */
export function putTask(task: Task) {
  hydrate()
  for (const [m, e] of cache) {
    const here = belongs(task, m)
    if (here || e.tasks.some((t) => t.id === task.id)) {
      const rest = e.tasks.filter((t) => t.id !== task.id)
      // Editing keeps the age of the copy, so it is still refreshed from the server on time.
      const entry = { tasks: here ? [...rest, task] : rest, at: e.at }
      cache.set(m, entry)
      writeSession(m, entry)
    }
  }
  emit()
}

const latest = new Map<string, number>()

/** Change a task and show it straight away. If saving fails the old version comes back and the error is thrown. */
export async function changeTask(task: Task, changes: Partial<TaskFields>): Promise<void> {
  const turn = (latest.get(task.id) ?? 0) + 1
  latest.set(task.id, turn)
  const next = { ...task, ...changes }
  next.days = daysTouched(next.start, next.end)
  next.months = [...new Set(next.days.map((d) => d.slice(0, 7)))]
  putTask(next)
  try {
    const r = await updateTask(task.id, changes, true)
    // A newer change may already be on screen: only the last one gets to update it.
    if (r.saved && latest.get(task.id) === turn) putTask(r.task)
  } catch (e) {
    if (latest.get(task.id) === turn) putTask(task)
    throw e
  }
}

function removeFromCache(id: string) {
  hydrate()
  for (const [m, e] of cache) if (e.tasks.some((t) => t.id === id)) setEntry(m, e.tasks.filter((t) => t.id !== id))
}

/** Hide the task now; really delete it after the undo window. */
export function scheduleDelete(task: Task, onFail: (message: string) => void) {
  if (pending.has(task.id)) return
  const timer = setTimeout(() => {
    deleteTask(task.id)
      .then(() => {
        removeFromCache(task.id)
        pending.delete(task.id)
        emit()
      })
      .catch((e: unknown) => {
        pending.delete(task.id)
        emit()
        onFail(e instanceof ApiError && e.status === 404 ? 'That task was already gone.' : 'Could not delete the task. It is back on the calendar.')
        if (e instanceof ApiError && e.status === 404) removeFromCache(task.id)
      })
  }, UNDO_MS)
  pending.set(task.id, { task, timer })
  emit()
}

/** Send every waiting delete now. Used on log out and when the page is closing, so "Deleted" always means deleted. */
export function flushPendingDeletes(): Promise<unknown> {
  const jobs = [...pending.values()].map((p) => {
    clearTimeout(p.timer)
    return deleteTask(p.task.id, true).then(
      () => removeFromCache(p.task.id),
      () => undefined,
    )
  })
  pending.clear()
  emit()
  return Promise.all(jobs)
}

export const isPendingDelete = (id: string) => pending.has(id)

export function undoDelete(id: string) {
  const p = pending.get(id)
  if (!p) return
  clearTimeout(p.timer)
  pending.delete(id)
  emit()
}

/** Forget everything: used on log out so the next person never sees someone else's tasks. */
export function clearTaskCache() {
  cache.clear()
  errors.clear()
  latest.clear()
  for (const p of pending.values()) clearTimeout(p.timer)
  pending.clear()
  try {
    const mine: string[] = []
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i)
      if (k?.startsWith('tasks:')) mine.push(k)
    }
    mine.forEach((k) => sessionStorage.removeItem(k))
  } catch {
    /* ignore */
  }
  emit()
}

export function usePendingDeletes(): Task[] {
  useSyncExternalStore(subscribe, snapshot)
  return pendingList
}

/** Tasks from the given months or the overdue list (without ones waiting to be deleted), plus loading and error state.
 *  `tasks` is null until every one of them has loaded once. */
export function useTasks(keys: string[]) {
  useSyncExternalStore(subscribe, snapshot)
  const id = keys.join()
  useEffect(() => {
    for (const k of id.split(',')) void loadMonth(k)
  }, [id])
  const entries = keys.map((k) => cache.get(k) ?? readSession(k))
  const byId = new Map<string, Task>()
  for (const e of entries) for (const t of e?.tasks ?? []) if (!pending.has(t.id)) byId.set(t.id, t)
  const reload = useCallback(() => Promise.all(id.split(',').map((k) => loadMonth(k, true))), [id])
  return {
    tasks: entries.every(Boolean) ? [...byId.values()].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end)) : null,
    loading: keys.some((k) => inflight.has(k)),
    error: keys.map((k) => errors.get(k)).find(Boolean) ?? null,
    reload,
  }
}

/** Test hook. */
export function _resetForTests() {
  clearTaskCache()
}

// Closing or leaving the tab inside the undo window must still delete: send the requests with keepalive.
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (pending.size) void flushPendingDeletes()
  })
}
