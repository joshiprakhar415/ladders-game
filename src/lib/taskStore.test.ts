import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./firebase', () => ({ auth: { currentUser: { uid: 'u1' } } }))
const listMonth = vi.fn()
const deleteTask = vi.fn()
vi.mock('./tasksApi', () => ({ listMonth: (m: string) => listMonth(m), deleteTask: (...args: unknown[]) => deleteTask(...args) }))

import { _resetForTests, addTaskToCache, flushPendingDeletes, isPendingDelete, loadMonth, scheduleDelete, undoDelete, UNDO_MS } from './taskStore'
import type { Task } from './tasksApi'

const t = (id: string, months = ['2026-12']): Task =>
  ({ id, name: id, start: '', end: '', months, days: [], dayCount: 1, type: 'tree' }) as Task

function fakeStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size
    },
  }
}

beforeEach(() => {
  vi.stubGlobal('sessionStorage', fakeStorage())
  vi.useFakeTimers()
  listMonth.mockReset()
  deleteTask.mockReset()
  _resetForTests()
})
afterEach(() => vi.useRealTimers())

describe('month cache', () => {
  it('fetches once, then serves from the cache', async () => {
    listMonth.mockResolvedValue({ tasks: [t('a')] })
    await loadMonth('2026-12')
    await loadMonth('2026-12')
    expect(listMonth).toHaveBeenCalledTimes(1)
  })
  it('refetches after the cache goes stale, or when forced', async () => {
    listMonth.mockResolvedValue({ tasks: [] })
    await loadMonth('2026-12')
    await loadMonth('2026-12', true)
    expect(listMonth).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(6 * 60 * 1000)
    await loadMonth('2026-12')
    expect(listMonth).toHaveBeenCalledTimes(3)
  })
  it('shares one request between callers', async () => {
    listMonth.mockResolvedValue({ tasks: [] })
    await Promise.all([loadMonth('2026-12'), loadMonth('2026-12')])
    expect(listMonth).toHaveBeenCalledTimes(1)
  })
  it('adds a new task to every cached month it touches, and no others', async () => {
    listMonth.mockResolvedValue({ tasks: [] })
    await loadMonth('2026-12')
    addTaskToCache(t('x', ['2026-12', '2027-01']))
    await loadMonth('2026-12')
    expect(listMonth).toHaveBeenCalledTimes(1)
    expect(JSON.parse(sessionStorage.getItem('tasks:u1:2026-12')!).tasks.map((x: Task) => x.id)).toEqual(['x'])
    expect(sessionStorage.getItem('tasks:u1:2027-01')).toBeNull()
  })
})

describe('delete with undo', () => {
  it('sends nothing during the undo window, and nothing at all after Undo', async () => {
    scheduleDelete(t('a'), () => {})
    vi.advanceTimersByTime(UNDO_MS - 1)
    expect(deleteTask).not.toHaveBeenCalled()
    undoDelete('a')
    vi.advanceTimersByTime(UNDO_MS * 2)
    expect(deleteTask).not.toHaveBeenCalled()
  })
  it('sends the delete once the window passes', async () => {
    deleteTask.mockResolvedValue({})
    scheduleDelete(t('a'), () => {})
    vi.advanceTimersByTime(UNDO_MS)
    expect(deleteTask).toHaveBeenCalledWith('a')
    expect(deleteTask).toHaveBeenCalledTimes(1)
  })
  it('reports a failed delete', async () => {
    deleteTask.mockRejectedValue(new Error('x'))
    const fail = vi.fn()
    scheduleDelete(t('a'), fail)
    await vi.advanceTimersByTimeAsync(UNDO_MS)
    expect(fail).toHaveBeenCalled()
  })
  it('ignores a second delete of the same task', () => {
    deleteTask.mockResolvedValue({})
    scheduleDelete(t('a'), () => {})
    scheduleDelete(t('a'), () => {})
    vi.advanceTimersByTime(UNDO_MS)
    expect(deleteTask).toHaveBeenCalledTimes(1)
  })
})

describe('flushing deletes', () => {
  it('sends waiting deletes straight away (log out, closing the tab) and does not send them twice', async () => {
    deleteTask.mockResolvedValue({})
    scheduleDelete(t('a'), () => undefined)
    expect(isPendingDelete('a')).toBe(true)
    await flushPendingDeletes()
    expect(deleteTask).toHaveBeenCalledWith('a', true)
    expect(isPendingDelete('a')).toBe(false)
    await vi.advanceTimersByTimeAsync(UNDO_MS + 100)
    expect(deleteTask).toHaveBeenCalledTimes(1)
  })
})
