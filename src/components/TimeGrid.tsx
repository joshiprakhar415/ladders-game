import { useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { dayLayout, isLong, resizeEnd, rowLayout, shiftTimes, snap, SNAP, type Block } from '../lib/board'
import { clockRange, dayDiff, dayLabel, daysTouched, hourLabel, istDayMinute, minuteLabel, toLocalInput, weekdayShort } from '../lib/ist'
import { describeTask, statusAt } from '../lib/status'
import type { Task } from '../lib/tasksApi'
import { Pawn, StatusIcon } from './icons'
import { dataAt, pressDrag } from './pressDrag'
import TaskBar from './TaskBar'
import type { CalendarProps } from './types'

/** Pixels per hour, and the shortest block that still shows a name. */
const PH = 52
const MIN_BLOCK = 24
const MIN_BLOCK_MINUTES = (MIN_BLOCK / PH) * 60

const px = (minute: number) => (minute / 60) * PH

/** One day or a week as a timeline. Click a time to add, drag to add a longer task, drag a block to move it, and
 *  drag its bottom edge to change when it ends. Tasks of a day or more run along the top. */
export default function TimeGrid({ days, tasks, today, now, onAdd, onOpenDay, onOpenTask, onReschedule }: CalendarProps & { days: string[] }) {
  const long = useMemo(() => rowLayout(tasks.filter(isLong), days), [tasks, days])
  const short = useMemo(() => tasks.filter((t) => !isLong(t)), [tasks])
  const [draft, setDraft] = useState<{ day: string; from: number; to: number } | null>(null)
  const [ghost, setGhost] = useState<Task | null>(null)
  const [stripTarget, setStripTarget] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const nowMinute = istDayMinute(new Date(now).toISOString()).minute

  // Open at the part of the day that matters: now, or the morning on any other day.
  const id = days.join()
  const hasToday = days.includes(today)
  useEffect(() => {
    const minute = hasToday ? istDayMinute(new Date().toISOString()).minute - 120 : 7.5 * 60
    scroller.current?.scrollTo({ top: Math.max(0, px(minute)) })
  }, [id, hasToday])

  /** The day and minute under the pointer. */
  function at(x: number, y: number): { day: string; minute: number } {
    const box = body.current!.getBoundingClientRect()
    const col = Math.min(days.length - 1, Math.max(0, Math.floor(((x - box.left) / box.width) * days.length)))
    return { day: days[col], minute: Math.min(1440, Math.max(0, ((y - box.top) / PH) * 60)) }
  }

  /** Scrolls while dragging towards an edge, but not when the drag merely began next to one. */
  function scrollNearEdge(y: number, y0: number) {
    const el = scroller.current!
    const box = el.getBoundingClientRect()
    if (y > box.bottom - 30 && y > y0 + 20) el.scrollBy(0, 12)
    else if (y < box.top + 30 && y < y0 - 20) el.scrollBy(0, -12)
  }

  function press(e: PointerEvent) {
    const el = e.target as Element
    const task = tasks.find((t) => t.id === el.closest('[data-task]')?.getAttribute('data-task'))
    const from = at(e.clientX, e.clientY)

    if (!task) {
      let range = { day: from.day, from: 0, to: 0 }
      pressDrag(e, {
        onMove: (x, y) => {
          scrollNearEdge(y, e.clientY)
          const { minute } = at(x, y)
          const lo = Math.min(1440 - SNAP, Math.floor(Math.min(from.minute, minute) / SNAP) * SNAP)
          const hi = Math.max(lo + SNAP, Math.ceil(Math.max(from.minute, minute) / SNAP) * SNAP)
          range = { day: from.day, from: lo, to: hi }
          setDraft(range)
        },
        onDrop: () => onAdd({ start: toLocalInput(range.day, range.from), end: toLocalInput(range.day, range.to) }),
        onEnd: () => setDraft(null),
      })
      return
    }

    const change = el.closest('[data-resize]') ? resizeEnd : shiftTimes
    let times = { start: task.start, end: task.end }
    pressDrag(e, {
      onMove: (x, y) => {
        scrollNearEdge(y, e.clientY)
        const to = at(x, y)
        times = change(task, snap(to.minute - from.minute) + dayDiff(from.day, to.day) * 1440)
        setGhost({ ...task, ...times, days: daysTouched(times.start, times.end) })
      },
      onDrop: () => {
        if (Date.parse(times.start) !== Date.parse(task.start) || Date.parse(times.end) !== Date.parse(task.end)) onReschedule(task, times)
      },
      onEnd: () => setGhost(null),
    })
  }

  /** Bars in the top strip move by whole days. */
  function pressStrip(e: PointerEvent) {
    const task = tasks.find((t) => t.id === (e.target as Element).closest('[data-task]')?.getAttribute('data-task'))
    const from = dataAt(e.clientX, e.clientY, 'strip')
    if (!task || !from || days.length === 1) return
    let to = from
    pressDrag(e, {
      onMove: (x, y) => {
        to = dataAt(x, y, 'strip') ?? at(x, y).day
        setStripTarget(to)
      },
      onDrop: () => {
        if (to !== from) onReschedule(task, shiftTimes(task, dayDiff(from, to) * 1440))
      },
      onEnd: () => setStripTarget(null),
    })
  }

  function click(e: MouseEvent) {
    if ((e.target as Element).closest('[data-task]')) return
    const { day, minute } = at(e.clientX, e.clientY)
    const start = Math.min(1410, Math.floor(minute / 30) * 30)
    onAdd({ start: toLocalInput(day, start), end: toLocalInput(day, start + 60) })
  }

  const inside = (b: Block, height: number) => (
    <>
      <strong><StatusIcon status={statusAt(b.task, now)} size={14} />{b.task.name}</strong>
      {height >= 38 && <span>{clockRange(istDayMinute(b.task.start).minute, istDayMinute(b.task.end).minute)}</span>}
      {height >= 72 && b.task.description && <span className="block-desc">{b.task.description}</span>}
    </>
  )

  function block(b: Block) {
    const height = Math.max(MIN_BLOCK, px(b.endMin - b.startMin)) - 2
    return (
      <button
        key={b.task.id}
        type="button"
        data-task={b.task.id}
        className={`block${height < 38 ? ' short' : ''} s-${statusAt(b.task, now)}${b.contBefore ? ' cut-top' : ''}${b.contAfter ? ' cut-bottom' : ''}${ghost?.id === b.task.id ? ' dim' : ''}`}
        style={{ top: Math.min(px(b.startMin), 24 * PH - MIN_BLOCK) + 1, height, left: `${(b.lane / b.lanes) * 100}%`, width: `calc(${100 / b.lanes}% - 3px)` }}
        title={describeTask(b.task, now)}
        aria-label={describeTask(b.task, now)}
        onClick={() => onOpenTask(b.task)}
      >
        {inside(b, height)}
        {!b.contAfter && <i data-resize className="block-grip" aria-hidden="true" />}
      </button>
    )
  }

  function ghostBlock(b: Block) {
    const height = Math.max(MIN_BLOCK, px(b.endMin - b.startMin)) - 2
    return (
      <div key="ghost" className={`block ghost s-${statusAt(b.task, now)}`} style={{ top: px(b.startMin) + 1, height, left: 0, width: 'calc(100% - 3px)' }}>
        {inside(b, height)}
      </div>
    )
  }

  const columns = { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }
  return (
    <div className={`grid-view${days.length > 1 ? ' is-week' : ''}`} role="group" aria-label={days.length > 1 ? 'Week calendar' : 'Day timeline'}>
      {(days.length > 1 || long.length > 0) && (
        <div className="grid-top">
          {days.length > 1 && (
            <div className="grid-days" style={columns}>
              {days.map((d) => (
                <button key={d} type="button" className={d === today ? 'today' : undefined} aria-label={`Open ${dayLabel(d)}${d === today ? ', today' : ''}`} onClick={() => onOpenDay(d)}>
                  {weekdayShort(d)}<b>{Number(d.slice(8))}</b>
                </button>
              ))}
            </div>
          )}
          {long.length > 0 && (
            <div className="grid-strip" style={columns} onPointerDown={pressStrip}>
              {days.map((d, i) => <div key={d} data-strip={d} className={`strip-col${stripTarget === d ? ' target' : ''}`} style={{ gridColumn: i + 1 }} />)}
              {long.map((s) => <TaskBar key={s.task.id} segment={s} row={s.lane + 1} now={now} onOpen={onOpenTask} />)}
            </div>
          )}
        </div>
      )}
      <div className="grid-scroll" ref={scroller}>
      <div className="grid-main" style={{ height: 24 * PH }}>
        {Array.from({ length: 24 }, (_, h) => (
          <div key={h} className="hour" style={{ top: h * PH }}>{h > 0 && <span>{hourLabel(h)}</span>}</div>
        ))}
        <div className="grid-cols" ref={body} style={columns} onPointerDown={press} onClick={click}>
          {days.map((d) => (
            <div key={d} className={`grid-col${d === today ? ' today' : ''}`}>
              {dayLayout(short, d, MIN_BLOCK_MINUTES).map(block)}
              {ghost && dayLayout([ghost], d).map(ghostBlock)}
              {draft?.day === d && (
                <div className="block draft" style={{ top: px(draft.from), height: px(draft.to - draft.from) }}>{clockRange(draft.from, draft.to)}</div>
              )}
              {d === today && (
                <div className="now-line" style={{ top: px(nowMinute) }} role="img" aria-label={`Now, ${minuteLabel(nowMinute)}`}>
                  <Pawn size={26} />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      </div>
    </div>
  )
}
