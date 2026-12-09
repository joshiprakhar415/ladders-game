import { useMemo, type KeyboardEvent } from 'react'
import { monthCells, monthLayout, rowsFor, dayRangeToInput } from '../lib/board'
import { formatDay } from '../lib/ist'
import type { Task } from '../lib/tasksApi'
import { Arrow, Defs, LadderShape, LogShape, Pawn, SnakeShape, TreeShape, type Pt } from './shapes'
import { KIND_COLOR, KIND_LABEL } from './kinds'
import { inRange, useDragSelect } from './useDragSelect'

const CELL = 100
const LANE_GAP = 12

interface Props {
  month: string
  tasks: Task[]
  today: string
  cols: number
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

/** The month as a zigzag board: day squares numbered from the top-left. */
export default function MonthBoard({ month, tasks, today, cols, drawMode, freshId, onOpenDay, onOpenTask, onDraw }: Props) {
  const cells = useMemo(() => monthCells(month, cols), [month, cols])
  const layout = useMemo(() => monthLayout(tasks, month), [tasks, month])
  const rows = rowsFor(cells.length, cols)
  const centre = (n: number): Pt => ({ x: cells[n - 1].col * CELL + CELL / 2, y: cells[n - 1].row * CELL + CELL / 2 })
  const off = (lane: number) => (lane - (layout.laneCount - 1) / 2) * LANE_GAP

  const drag = useDragSelect(drawMode, (a, b) => onDraw(dayRangeToInput(month, a, b)))
  const todayCell = cells.find((c) => c.day === today)

  return (
    <svg
      className={`board-svg${drawMode ? ' drawing' : ''}`}
      viewBox={`0 0 ${cols * CELL} ${rows * CELL}`}
      role="group"
      aria-label={`Month board for ${month}`}
      {...drag.handlers}
    >
      <Defs />
      <polyline
        points={cells.map((c) => `${c.col * CELL + 50},${c.row * CELL + 50}`).join(' ')}
        fill="none"
        stroke="#d8c493"
        strokeWidth="10"
        strokeDasharray="2 14"
        strokeLinecap="round"
      />
      {cells.map((c) => {
        const weekend = c.weekday === 'Sat' || c.weekday === 'Sun'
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
            <rect
              x={c.col * CELL + 3}
              y={c.row * CELL + 3}
              width={CELL - 6}
              height={CELL - 6}
              rx="14"
              fill={sel ? '#ffe9a8' : weekend ? '#f3e3bd' : (c.row + c.col) % 2 ? '#fbf1d6' : '#fff8e6'}
              stroke={c.day === today ? '#d9a21b' : sel ? '#c98a2b' : '#e2d2a6'}
              strokeWidth={c.day === today ? 5 : 2}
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
              <rect x={x - 22} y={c.y - 28} width="44" height="64" fill="transparent" />
              {i === 2 && more > 0 && (
                <text x={x + 14} y={c.y + 36} className="more">
                  +{more}
                </text>
              )}
            </g>
          )
        }),
      )}

      {layout.paths.map((p) => {
        const pts: Pt[] = []
        for (let n = p.fromN; n <= p.toN; n++) {
          const c = centre(n)
          pts.push({ x: c.x + off(p.lane), y: c.y + off(p.lane) })
        }
        const t = p.task
        const Shape = t.type === 'log' ? LogShape : t.type === 'ladder' ? LadderShape : SnakeShape
        const first = cells[p.fromN - 1]
        const last = cells[p.toN - 1]
        // A right-pointing arrow in a left-to-right row, flipped in right-to-left rows.
        const dirOf = (row: number): 1 | -1 => (row % 2 === 0 ? 1 : -1)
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
            {t.type === 'snake' ? <SnakeShape pts={pts} fresh={t.id === freshId} /> : <Shape pts={pts} />}
            {p.contBefore && <Arrow x={pts[0].x - 40 * dirOf(first.row)} y={pts[0].y} dir={dirOf(first.row)} color={KIND_COLOR[t.type]} />}
            {p.contAfter && <Arrow x={pts[pts.length - 1].x + 26 * dirOf(last.row)} y={pts[pts.length - 1].y} dir={dirOf(last.row)} color={KIND_COLOR[t.type]} />}
            <polyline points={pts.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="transparent" strokeWidth="46" strokeLinecap="round" strokeLinejoin="round" />
            {pts.length === 1 && <circle cx={pts[0].x} cy={pts[0].y} r="30" fill="transparent" />}
          </g>
        )
      })}

      {/* Numbers sit on top so objects never hide which day a square is. */}
      <g aria-hidden="true" pointerEvents="none">
        {cells.map((c) => (
          <g key={c.n}>
            <text x={c.col * CELL + 12} y={c.row * CELL + 30} className="sq-n">{c.n}</text>
            <text x={c.col * CELL + CELL - 10} y={c.row * CELL + 24} textAnchor="end" className="sq-w">{c.weekday}</text>
          </g>
        ))}
      </g>

      {todayCell && <Pawn key={month} cx={todayCell.col * CELL + 24} cy={todayCell.row * CELL + CELL - 30} scale={0.62} />}
    </svg>
  )
}
