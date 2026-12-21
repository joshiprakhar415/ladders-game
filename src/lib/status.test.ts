import { describe, expect, it } from 'vitest'
import { allowedStatuses, countByStatus, span, statusAt, timeNote, toStored, whyNot } from './status'
import type { StoredStatus } from './tasksApi'

const T = (hm: string) => Date.parse(`2026-12-08T${hm}:00Z`)
const task = (status: StoredStatus = 'pending') => ({ status, start: '2026-12-08T10:00:00Z', end: '2026-12-08T12:00:00Z' })

describe('statusAt', () => {
  it('follows the start and end times', () => {
    expect(statusAt(task(), T('09:59'))).toBe('pending')
    expect(statusAt(task(), T('10:00'))).toBe('in_progress')
    expect(statusAt(task(), T('11:59'))).toBe('in_progress')
    expect(statusAt(task(), T('12:00'))).toBe('overdue')
  })
  it('shows a task started early as in progress, and still lets it become overdue', () => {
    expect(statusAt(task('in_progress'), T('08:00'))).toBe('in_progress')
    expect(statusAt(task('in_progress'), T('13:00'))).toBe('overdue')
  })
  it('keeps a completed task completed whatever the time', () => {
    for (const hm of ['08:00', '11:00', '23:00']) expect(statusAt(task('completed'), T(hm))).toBe('completed')
  })
})

describe('picking a status', () => {
  it('only offers what can be true right now', () => {
    expect(allowedStatuses(task(), T('09:00'))).toEqual(['pending', 'in_progress', 'completed'])
    expect(allowedStatuses(task(), T('11:00'))).toEqual(['in_progress', 'completed'])
    expect(allowedStatuses(task(), T('13:00'))).toEqual(['overdue', 'completed'])
  })
  it('explains every status it does not offer', () => {
    expect(whyNot('overdue', task(), T('09:00'))).toMatch(/by itself/)
    expect(whyNot('pending', task(), T('11:00'))).toMatch(/already started/)
    expect(whyNot('in_progress', task(), T('13:00'))).toMatch(/end time has passed/)
    expect(whyNot('completed', task(), T('13:00'))).toBeNull()
  })
  it('always ends up showing what was picked', () => {
    for (const hm of ['09:00', '11:00', '13:00'])
      for (const s of allowedStatuses(task(), T(hm))) expect(statusAt({ ...task(), status: toStored(s, task(), T(hm)) }, T(hm))).toBe(s)
  })
  it('goes back to following the clock when the pick is what the clock says', () => {
    expect(toStored('in_progress', task(), T('11:00'))).toBe('pending')
    expect(toStored('in_progress', task(), T('09:00'))).toBe('in_progress')
  })
})

describe('words', () => {
  it('rounds down', () => {
    const min = 60_000
    expect([span(20_000), span(59 * min), span(60 * min), span(119 * min), span(1439 * min), span(1440 * min), span(2 * 1440 * min)]).toEqual([
      'less than a minute', '59 min', '1 h', '1 h', '23 h', '1 day', '2 days',
    ])
  })
  it('says where a task stands', () => {
    expect(timeNote(task(), T('07:00'))).toBe('Starts in 3 h')
    expect(timeNote(task(), T('11:30'))).toBe('Ends in 30 min')
    expect(timeNote(task(), T('15:00'))).toBe('Overdue by 3 h')
    expect(timeNote(task('completed'), T('15:00'))).toBe('Done')
  })
  it('counts every task once', () => {
    expect(countByStatus([task(), task('completed'), task('in_progress')], T('13:00'))).toEqual({ overdue: 2, in_progress: 0, pending: 0, completed: 1 })
  })
})
