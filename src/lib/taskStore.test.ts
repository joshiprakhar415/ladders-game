import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./firebase', () => ({ auth: { currentUser: { uid: 'u1' } } }))
const listMonth = vi.fn()
const deleteTask = vi.fn()
const updateTask = vi.fn()
const listOverdue = vi.fn()
vi.mock('./tasksApi', () => ({
  listMonth: (m: string) => listMonth(m),
  listOverdue: () => listOverdue(),
  updateTask: (...args: unknown[]) => updateTask(...args),
  deleteTask: (...args: unknown[]) => deleteTask(...args),
}))

import { _resetForTests, changeTask, flushPendingDeletes, isPendingDelete, loadMonth, OVERDUE, putTask, scheduleDelete, undoDelete, UNDO_MS } from './taskStore'
import type { Task } from './tasksApi'

const t = (id: string, months = ['2026-12']): Task =>
  ({ id, name: id, description: '', status: 'pending', start: '2026-12-08T03:30:00Z', end: '2026-12-08T04:30:00Z', months, days: ['2026-12-08'] })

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
  updateTask.mockReset()
  listOverdue.mockReset()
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
    putTask(t('x', ['2026-12', '2027-01']))
    await loadMonth('2026-12')
    expect(listMonth).toHaveBeenCalledTimes(1)
    expect(JSON.parse(sessionStorage.getItem('tasks:v2:u1:2026-12')!).tasks.map((x: Task) => x.id)).toEqual(['x'])
    expect(sessionStorage.getItem('tasks:v2:u1:2027-01')).toBeNull()
  })
})

const cached = (key: string): Task[] => JSON.parse(sessionStorage.getItem(`tasks:v2:u1:${key}`)!).tasks

describe('changing a task', () => {
  const JAN = { start: '2027-01-04T03:30:00Z', end: '2027-01-04T04:30:00Z' }
  beforeEach(async () => {
    listMonth.mockImplementation(async (m: string) => ({ tasks: m === '2026-12' ? [t('a')] : [] }))
    await loadMonth('2026-12')
    await loadMonth('2027-01')
  })

  it('shows at once and moves the task between months', async () => {
    updateTask.mockReturnValue(new Promise(() => {}))
    void changeTask(t('a'), JAN)
    expect(cached('2026-12')).toEqual([])
    expect(cached('2027-01')[0]).toMatchObject({ id: 'a', days: ['2027-01-04'], months: ['2027-01'] })
    expect(updateTask).toHaveBeenCalledWith('a', JAN, true)
  })
  it('puts the old version back when saving fails', async () => {
    updateTask.mockRejectedValue(new Error('x'))
    await expect(changeTask(t('a'), JAN)).rejects.toThrow()
    expect(cached('2026-12')).toEqual([t('a')])
    expect(cached('2027-01')).toEqual([])
  })
  it('ignores a slow reply to an older change', async () => {
    let answerFirst: (v: unknown) => void = () => {}
    updateTask.mockReturnValueOnce(new Promise((r) => (answerFirst = r)))
    updateTask.mockResolvedValueOnce({ saved: true, task: { ...t('a'), status: 'completed' } })
    const first = changeTask(t('a'), { status: 'in_progress' })
    await changeTask(t('a'), { status: 'completed' })
    answerFirst({ saved: true, task: { ...t('a'), status: 'in_progress' } })
    await first
    expect(cached('2026-12')[0].status).toBe('completed')
  })
  it('keeps the overdue list right', async () => {
    vi.setSystemTime(new Date('2026-12-20T00:00:00Z'))
    listOverdue.mockResolvedValue({ tasks: [t('a')] })
    await loadMonth(OVERDUE)
    putTask({ ...t('a'), status: 'completed' })
    expect(cached(OVERDUE)).toEqual([])
    putTask(t('a'))
    expect(cached(OVERDUE).map((x) => x.id)).toEqual(['a'])
    putTask({ ...t('a'), ...JAN, months: ['2027-01'] })
    expect(cached(OVERDUE)).toEqual([])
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
