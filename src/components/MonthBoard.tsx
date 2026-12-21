import { useMemo, useState, type PointerEvent } from 'react'
import { dayRangeToInput, monthWeeks, rowLayout, shiftTimes } from '../lib/board'
import { addDays, dayDiff, dayLabel } from '../lib/ist'
import { Pawn } from './icons'
import { dataAt, pressDrag } from './pressDrag'
import TaskBar from './TaskBar'
import type { CalendarProps } from './types'

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
/** Bars shown per day before the rest fold into "+2 more". */
const MAX_BARS = 3

/** The month as a wall calendar. Click a day to add, drag across days to add a longer task, drag a bar to move it. */
export default function MonthBoard({ month, tasks, today, now, onAdd, onOpenDay, onOpenTask, onReschedule }: CalendarProps & { month: string }) {
  const weeks = useMemo(() => monthWeeks(month), [month])
  const [target, setTarget] = useState<{ from: string; to: string; id?: string } | null>(null)

  function press(e: PointerEvent) {
    const from = dataAt(e.clientX, e.clientY, 'day')
    if (!from) return
    const id = (e.target as Element).closest('[data-task]')?.getAttribute('data-task')
    const task = tasks.find((t) => t.id === id)
    let to = from
    pressDrag(e, {
      onMove: (x, y) => {
        to = dataAt(x, y, 'day') ?? to
        if (task) {
          const by = dayDiff(from, to)
          setTarget({ id: task.id, from: addDays(task.days[0], by), to: addDays(task.days[task.days.length - 1], by) })
        } else setTarget(from <= to ? { from, to } : { from: to, to: from })
      },
      onDrop: () => {
        if (!task) onAdd(dayRangeToInput(from, to))
        // Whole days, so the clock times stay the same (India has no daylight saving).
        else if (to !== from) onReschedule(task, shiftTimes(task, dayDiff(from, to) * 1440))
      },
      onEnd: () => setTarget(null),
    })
  }

  return (
    <div className="month" role="group" aria-label="Month calendar" onPointerDown={press}>
      <div className="week-head" aria-hidden="true">
        {WEEK.map((w) => <span key={w}>{w}</span>)}
      </div>
      {weeks.map((days, w) => {
        const segments = rowLayout(tasks, days)
        return (
          <div className="week" key={w}>
            {days.map((day, col) => {
              if (!day) return <div key={col} className="cell blank" style={{ gridColumn: col + 1 }} />
              const here = segments.filter((s) => s.from <= col && col <= s.to)
              const hidden = here.filter((s) => s.lane >= MAX_BARS).length
              const isTarget = target && day >= target.from && day <= target.to
              const label = dayLabel(day)
              return (
                <div
                  key={col}
                  data-day={day}
                  style={{ gridColumn: col + 1 }}
                  className={`cell${col === 0 || col === 6 ? ' weekend' : ''}${day === today ? ' today' : ''}${isTarget ? ' target' : ''}`}
                >
                  <button type="button" className="cell-add" aria-label={`Add a task on ${label}`} onClick={() => onAdd(null, day)} />
                  <button
                    type="button"
                    className="cell-n"
                    aria-label={`Open ${label}${day === today ? ', today' : ''}, ${here.length} task${here.length === 1 ? '' : 's'}`}
                    onClick={() => onOpenDay(day)}
                  >
                    {Number(day.slice(8))}
                  </button>
                  {day === today && <Pawn size={24} />}
                  {hidden > 0 && (
                    <button type="button" className="cell-more" aria-label={`${hidden} more on ${label}`} onClick={() => onOpenDay(day)}>
                      +{hidden}<span> more</span>
                    </button>
                  )}
                </div>
              )
            })}
            {segments.filter((s) => s.lane < MAX_BARS).map((s) => (
              <TaskBar key={s.task.id} segment={s} row={s.lane + 2} now={now} dim={target?.id === s.task.id} onOpen={onOpenTask} />
            ))}
          </div>
        )
      })}
    </div>
  )
}
