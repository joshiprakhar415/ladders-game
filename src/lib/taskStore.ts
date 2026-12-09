// One place that holds the tasks the page is showing.
//  - Month cache: a month is fetched once, then reused for a few minutes, so flipping around the board costs no
//    database reads. Creating or deleting updates the cache by hand.
//  - Undo delete: a deleted task disappears at once, but the DELETE call is only sent after 5 seconds, so Undo is free.

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { auth } from './firebase'
import { ApiError } from './api'
import { deleteTask, listMonth, type Task } from './tasksApi'

const FRESH_MS = 5 * 60 * 1000
export const UNDO_MS = 5000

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

const key = (month: string) => `tasks:${auth?.currentUser?.uid ?? 'anon'}:${month}`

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

/** Load a month unless a fresh copy is cached. `force` always asks the server. */
export function loadMonth(month: string, force = false): Promise<void> {
  const known = cache.get(month) ?? readSession(month)
  if (known && !cache.has(month)) cache.set(month, known)
  if (!force && known && Date.now() - known.at < FRESH_MS) return Promise.resolve()
  const running = inflight.get(month)
  if (running) return running
  const p = listMonth(month)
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

/** Put a freshly saved task into every cached month it touches. */
export function addTaskToCache(task: Task) {
  for (const m of task.months) {
    const e = cache.get(m)
    if (e) setEntry(m, [...e.tasks.filter((t) => t.id !== task.id), task])
  }
  emit()
}

function removeFromCache(id: string) {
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
        onFail(e instanceof ApiError && e.status === 404 ? 'That task was already gone.' : 'Could not delete the task. It is back on the board.')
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

/** Tasks touching a month (without ones waiting to be deleted), plus loading and error state. */
export function useMonthTasks(month: string) {
  useSyncExternalStore(subscribe, snapshot)
  useEffect(() => {
    void loadMonth(month)
  }, [month])
  const entry = cache.get(month) ?? readSession(month)
  const hidden = new Set(pending.keys())
  const tasks = entry ? entry.tasks.filter((t) => !hidden.has(t.id)) : null
  const reload = useCallback(() => loadMonth(month, true), [month])
  return { tasks, loading: inflight.has(month), error: errors.get(month) ?? null, reload }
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
