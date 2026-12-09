import { useEffect, useMemo, useRef, type KeyboardEvent } from 'react'
import { assignLanes, dayLayout, hourRangeToInput, type DayBar } from '../lib/board'
import { hourLabel } from '../lib/ist'
import type { Task } from '../lib/tasksApi'
import { Defs, LadderShape, LogShape, Pawn, SnakeShape, TreeShape } from './shapes'
import { KIND_LABEL } from './kinds'
import { inRange, useDragSelect } from './useDragSelect'

/** Pixels per hour, and the width of the strip where multi-day objects (snake, ladder, log) run. */
const PH = 56
const LANE_W = 64

interface Props {
  day: string
  tasks: Task[]
  isToday: boolean
  nowMinute: number
  drawMode: boolean
  onOpenTask: (task: Task) => void
  onDraw: (range: { start: string; end: string }) => void
}

const key = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    fn()
  }
}

/** 570 → "9:30 am"; 1440 → "12:00 am". */
function minuteLabel(min: number): string {
  const m = min % 1440
  const h = Math.floor(m / 60)
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

const describe = (b: DayBar) =>
  `${KIND_LABEL[b.task.type]}: ${b.task.name}, ${minuteLabel(b.startMin)} to ${minuteLabel(b.endMin)}${b.contBefore ? ', continues from before' : ''}${b.contAfter ? ', continues after' : ''}`

/** One day as a timeline: hour lines down the page, each task as tall as its real duration. */
export default function DayBoard({ day, tasks, isToday, nowMinute, drawMode, onOpenTask, onDraw }: Props) {
  const { bars } = useMemo(() => dayLayout(tasks, day), [tasks, day])
  const trees = bars.filter((b) => b.task.type === 'tree')
  const longs = bars.filter((b) => b.task.type !== 'tree')
  const treeLanes = useMemo(() => assignLanes(trees, (b) => [b.startMin, b.endMin - 1]), [trees])
  const longLanes = useMemo(() => assignLanes(longs, (b) => [b.startMin, b.endMin - 1]), [longs])
  const stripW = longs.length ? longLanes.count * LANE_W : 0

  const drag = useDragSelect(drawMode, (a, b) => onDraw(hourRangeToInput(day, a, b)))
  const nowRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (isToday) nowRef.current?.scrollIntoView({ block: 'center' })
  }, [isToday])

  const nowY = (nowMinute / 60) * PH

  return (
    <div className={`timeline${drawMode ? ' drawing' : ''}`} style={{ height: 24 * PH + 22 }} role="group" aria-label={`Timeline for ${day}`} {...drag.handlers}>
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        <Defs />
      </svg>
      <div className="tl-inner" style={{ height: 24 * PH }}>
        {Array.from({ length: 25 }, (_, h) => (
          <div key={`l${h}`} className="tl-line" style={{ top: h * PH }} />
        ))}
        {Array.from({ length: 24 }, (_, h) => (
          <div key={h} data-idx={h} className={`tl-hour${inRange(drag.range, h) ? ' sel' : ''}`} style={{ top: h * PH, height: PH }}>
            <span className="tl-label">{hourLabel(h)}</span>
          </div>
        ))}

        <div className="tl-events" style={{ right: stripW + (stripW ? 10 : 0) }}>
          {trees.map((b, i) => {
            const lanes = treeLanes.count
            const lane = treeLanes.lanes[i]
            const h = ((b.endMin - b.startMin) / 60) * PH
            const small = h < 40
            return (
              <button
                key={b.task.id}
                type="button"
                className={`tl-tree${small ? ' small' : ''}`}
                style={{ top: (b.startMin / 60) * PH + 1, height: h - 3, left: `${(lane / lanes) * 100}%`, width: `calc(${100 / lanes}% - 4px)` }}
                aria-label={describe(b)}
                onClick={() => !drawMode && onOpenTask(b.task)}
              >
                <svg viewBox="-24 -28 48 62" width="20" height="22" aria-hidden="true">
                  <TreeShape cx={0} cy={0} scale={0.75} />
                </svg>
                <strong>{b.task.name}</strong>
                {!small && <span>{minuteLabel(b.startMin)} – {minuteLabel(b.endMin)}</span>}
              </button>
            )
          })}
        </div>

        {longs.map((b, i) => {
          const lane = longLanes.lanes[i]
          const top = (b.startMin / 60) * PH
          const h = Math.max(((b.endMin - b.startMin) / 60) * PH, 24)
          const cx = LANE_W / 2
          const pts = [{ x: cx, y: 14 }, { x: cx, y: Math.max(h - 14, 30) }]
          const t = b.task
          return (
            <div
              key={t.id}
              className="tl-long"
              style={{ top, height: h, width: LANE_W, right: 8 + (longLanes.count - 1 - lane) * LANE_W }}
            >
              <button type="button" className="obj-btn" aria-label={describe(b)} onClick={() => !drawMode && onOpenTask(t)} onKeyDown={key(() => onOpenTask(t))}>
                <svg width={LANE_W} height={h} viewBox={`0 0 ${LANE_W} ${h}`} style={{ overflow: 'visible' }} aria-hidden="true">
                  {t.type === 'snake' ? <SnakeShape pts={pts} /> : t.type === 'ladder' ? <LadderShape pts={pts} /> : <LogShape pts={pts} />}
                </svg>
              </button>
            </div>
          )
        })}

        {isToday && (
          <div ref={nowRef} className="tl-now" style={{ top: nowY }} aria-label={`Now, ${minuteLabel(nowMinute)}`}>
            <span className="tl-dot" />
            <span className="tl-chip">
              <svg className="tl-pawn" width="34" height="42" viewBox="-20 -28 40 52" aria-hidden="true">
                <Pawn cx={0} cy={0} scale={1} glide />
              </svg>
              Now {minuteLabel(nowMinute)}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
