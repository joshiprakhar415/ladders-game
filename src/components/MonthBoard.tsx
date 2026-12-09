import { useMemo, type KeyboardEvent } from 'react'
import { calendarCells, monthLayout, rowsFor, dayRangeToInput } from '../lib/board'
import { formatDay } from '../lib/ist'
import type { Task } from '../lib/tasksApi'
import { Arrow, Defs, LadderShape, LogShape, Pawn, SnakeShape, TreeShape, type Pt } from './shapes'
import { KIND_COLOR, KIND_LABEL } from './kinds'
import { inRange, useDragSelect } from './useDragSelect'

const CELL = 100
const LANE_GAP = 12
const COLS = 7
const HEAD = 0
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

interface Props {
  month: string
  tasks: Task[]
  today: string
  selectedDay?: string | null
  drawMode: boolean
  freshId?: string | null
  onOpenDay: (day: string) => void
  onOpenTask: (task: Task) => void
  onDraw: (range: { start: string; end: string }) => void
}

const key = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    fn()
  }
}

function describe(t: Task) {
  return `${KIND_LABEL[t.type]}: ${t.name}, ${formatDay(t.days[0])}${t.days.length > 1 ? ` to ${formatDay(t.days[t.days.length - 1])}` : ''}`
}

/** The month as a real wall calendar (Sunday first), with the objects drawn across the day squares. */
export default function MonthBoard({ month, tasks, today, selectedDay, drawMode, freshId, onOpenDay, onOpenTask, onDraw }: Props) {
  const cells = useMemo(() => calendarCells(month), [month])
  const layout = useMemo(() => monthLayout(tasks, month), [tasks, month])
  const rows = rowsFor(cells[0].col + cells.length, COLS)
  const centre = (n: number): Pt => ({ x: cells[n - 1].col * CELL + CELL / 2, y: HEAD + cells[n - 1].row * CELL + CELL / 2 })
  const off = (lane: number) => (lane - (layout.laneCount - 1) / 2) * LANE_GAP

  const drag = useDragSelect(drawMode, (a, b) => onDraw(dayRangeToInput(month, a, b)))
  const todayCell = cells.find((c) => c.day === today)

  return (
    <>
    <div className="cal-head" aria-hidden="true">
      {WEEK.map((w, i) => (
        <span key={w} className={i === 0 || i === 6 ? 'wk' : undefined}>{w}</span>
      ))}
    </div>
    <svg
      className={`board-svg${drawMode ? ' drawing' : ''}`}
      viewBox={`0 0 ${COLS * CELL} ${HEAD + rows * CELL}`}
      role="group"
      aria-label={`Month board for ${month}`}
      {...drag.handlers}
    >
      <Defs />
      {cells.map((c) => {
        const weekend = c.col === 0 || c.col === 6
        const sel = inRange(drag.range, c.n)
        const count = tasks.filter((t) => t.days.includes(c.day)).length
        return (
          <g
            key={c.n}
            data-idx={c.n}
            role="button"
            tabIndex={0}
            aria-label={`${c.n} ${c.weekday}${count ? `, ${count} task${count > 1 ? 's' : ''}` : ''}${c.day === today ? ', today' : ''}`}
            className="sq"
            onClick={() => !drawMode && onOpenDay(c.day)}
            onKeyDown={key(() => onOpenDay(c.day))}
          >
            <rect x={c.col * CELL + 3} y={HEAD + c.row * CELL + 12} width={CELL - 6} height={CELL - 14} rx="14" fill="#c98a4b" stroke="#2b2d42" strokeWidth="2.5" />
            <rect
              x={c.col * CELL + 3}
              y={HEAD + c.row * CELL + 3}
              width={CELL - 6}
              height={CELL - 15}
              rx="14"
              fill={sel || c.day === selectedDay ? '#ffe9a8' : weekend ? '#fdebc2' : '#fffaf0'}
              stroke={c.day === today ? '#d9a21b' : '#2b2d42'}
              strokeWidth={c.day === today ? 5 : 2.5}
              data-idx={c.n}
            />
          </g>
        )
      })}

      {[...layout.trees].map(([n, list]) =>
        list.slice(0, 3).map((t, i, shown) => {
          const c = centre(n)
          const more = list.length - 3
          const many = shown.length
          const x = c.x + (i - (many - 1) / 2) * (many === 1 ? 0 : 30)
          return (
            <g
              key={t.id}
              className="obj"
              role="button"
              tabIndex={0}
              aria-label={describe(t)}
              onClick={() => onOpenTask(t)}
              onKeyDown={key(() => onOpenTask(t))}
            >
              <TreeShape cx={x} cy={c.y + 8} scale={many === 1 ? 0.9 : 0.55} />
              <rect x={x - 30} y={c.y - 36} width="60" height="80" fill="transparent" />
              {i === 2 && more > 0 && (
                <text x={x + 14} y={c.y + 36} className="more">
                  +{more}
                </text>
              )}
            </g>
          )
        }),
      )}

      {layout.paths.flatMap((p) => {
        const t = p.task
        const Shape = t.type === 'log' ? LogShape : t.type === 'ladder' ? LadderShape : SnakeShape
        // A real calendar wraps at the end of each week, so a long object is drawn as one piece per week.
        const rowsHit = [...new Set(cells.slice(p.fromN - 1, p.toN).map((c) => c.row))]
        return rowsHit.map((r, k) => {
          const inRow = cells.slice(p.fromN - 1, p.toN).filter((c) => c.row === r)
          const pts: Pt[] = inRow.map((c) => ({ x: centre(c.n).x + off(p.lane), y: centre(c.n).y + off(p.lane) }))
          const before = k > 0 || p.contBefore
          const after = k < rowsHit.length - 1 || p.contAfter
          return (
            <g
              key={`${t.id}-${r}`}
              className="obj"
              role="button"
              tabIndex={0}
              aria-label={describe(t)}
              onClick={() => onOpenTask(t)}
              onKeyDown={key(() => onOpenTask(t))}
            >
              {t.type === 'snake' ? <SnakeShape pts={pts} fresh={t.id === freshId} /> : <Shape pts={pts} />}
              {before && <Arrow x={pts[0].x - 40} y={pts[0].y} dir={1} color={KIND_COLOR[t.type]} />}
              {after && <Arrow x={pts[pts.length - 1].x + 26} y={pts[pts.length - 1].y} dir={1} color={KIND_COLOR[t.type]} />}
              <polyline points={pts.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="transparent" strokeWidth="72" strokeLinecap="round" strokeLinejoin="round" />
              {pts.length === 1 && <circle cx={pts[0].x} cy={pts[0].y} r="40" fill="transparent" />}
            </g>
          )
        })
      })}

      {/* Numbers sit on top so objects never hide which day a square is. */}
      <g aria-hidden="true" pointerEvents="none">
        {cells.map((c) => (
          <g key={c.n}>
            <text x={c.col * CELL + 12} y={HEAD + c.row * CELL + 30} className="sq-n">{c.n}</text>
          </g>
        ))}
      </g>

      {todayCell && <Pawn key={month} cx={todayCell.col * CELL + 24} cy={HEAD + todayCell.row * CELL + CELL - 38} scale={0.62} />}
    </svg>
    </>
  )
}
