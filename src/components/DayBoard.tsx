import { useMemo, type KeyboardEvent } from 'react'
import { barPieces, dayLayout, hourRangeToInput, rowsFor, zigzag } from '../lib/board'
import { hourLabel, formatIst } from '../lib/ist'
import type { Task } from '../lib/tasksApi'
import { Arrow, Defs, Pawn } from './shapes'
import { KIND_COLOR, KIND_ICON, KIND_LABEL } from './kinds'
import { inRange, useDragSelect } from './useDragSelect'

const CELL = 100

interface Props {
  day: string
  tasks: Task[]
  isToday: boolean
  nowMinute: number
  cols: number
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

/** One day as 24 hour squares in a zigzag. A bar's length is the exact start-to-end time. */
export default function DayBoard({ day, tasks, isToday, nowMinute, cols, drawMode, onOpenTask, onDraw }: Props) {
  const { bars, laneCount } = useMemo(() => dayLayout(tasks, day), [tasks, day])
  const rows = rowsFor(24, cols)
  const drag = useDragSelect(drawMode, (a, b) => onDraw(hourRangeToInput(day, a, b)))

  const top = 30
  const area = CELL - top - 8
  const laneH = Math.min(30, area / laneCount)

  const nowHour = Math.floor(nowMinute / 60)
  const nowPos = zigzag(nowHour, cols, rows)
  const nowFrac = (nowMinute % 60) / 60

  return (
    <svg
      className={`board-svg${drawMode ? ' drawing' : ''}`}
      viewBox={`0 0 ${cols * CELL} ${rows * CELL}`}
      role="group"
      aria-label={`Hour board for ${day}`}
      {...drag.handlers}
    >
      <Defs />
      {Array.from({ length: 24 }, (_, h) => {
        const { row, col } = zigzag(h, cols, rows)
        const night = h < 6 || h >= 20
        const sel = inRange(drag.range, h)
        return (
          <g key={h} data-idx={h}>
            <rect x={col * CELL + 3} y={row * CELL + 12} width={CELL - 6} height={CELL - 14} rx="12" fill="#c98a4b" stroke="#2b2d42" strokeWidth="2.5" />
            <rect x={col * CELL + 3} y={row * CELL + 3} width={CELL - 6} height={CELL - 15} rx="12" fill={sel ? '#ffe9a8' : night ? '#e6e1ee' : '#fff8e6'} stroke={sel ? '#c98a2b' : '#2b2d42'} strokeWidth="2" data-idx={h} />
            <text x={col * CELL + 10} y={row * CELL + 22} className="sq-w" data-idx={h}>
              {hourLabel(h)}
            </text>
          </g>
        )
      })}

      {bars.map((b) => {
        const pieces = barPieces(b.startMin, b.endMin, cols)
        const t = b.task
        const label = `${KIND_LABEL[t.type]}: ${t.name}, ${formatIst(t.start)} to ${formatIst(t.end)}`
        const y = (row: number) => row * CELL + top + b.lane * laneH
        const firstP = pieces[0]
        const lastP = pieces[pieces.length - 1]
                return (
          <g key={t.id} className="obj" role="button" tabIndex={0} aria-label={label} onClick={() => onOpenTask(t)} onKeyDown={key(() => onOpenTask(t))}>
            {pieces.map((p, k) => {
              // Join neighbouring hours in the same row, so the bar looks like one piece.
              const sameRow = (q?: { row: number }) => !!q && q.row === p.row
              const rtl = p.rtl
              const joinsBefore = sameRow(pieces[k - 1])
              const joinsAfter = sameRow(pieces[k + 1])
              const left = (rtl ? joinsAfter : joinsBefore) ? 3 : 0
              const right = (rtl ? joinsBefore : joinsAfter) ? 3 : 0
              const x = p.col * CELL + 3 + p.x0 * (CELL - 6) - left
              return (
                <rect key={p.hour} x={x} y={y(p.row)} width={(p.x1 - p.x0) * (CELL - 6) + left + right} height={laneH - 3} rx="5" fill={KIND_COLOR[t.type]} stroke="#2b2d42" strokeWidth="2.5" filter="url(#f-soft)" />
              )
            })}
            <text x={Math.min(...[firstP.x0, firstP.x1].map((v) => firstP.col * CELL + 3 + v * (CELL - 6))) + 8} y={y(firstP.row) + (laneH - 3) / 2 + 5} className="bar-icon">
              {KIND_ICON[t.type]}
            </text>
            {b.contBefore && <Arrow x={firstP.col * CELL + ((firstP.rtl ? -1 : 1) === 1 ? 4 : CELL - 4)} y={y(firstP.row) + (laneH - 3) / 2} dir={(firstP.rtl ? -1 : 1)} color="#fff8e6" />}
            {b.contAfter && <Arrow x={lastP.col * CELL + ((lastP.rtl ? -1 : 1) === 1 ? CELL - 18 : 18)} y={y(lastP.row) + (laneH - 3) / 2} dir={(lastP.rtl ? -1 : 1)} color="#fff8e6" />}
            {pieces.map((p) => (
              <rect key={`h${p.hour}`} x={p.col * CELL + 3} y={y(p.row) - 6} width={CELL - 6} height={laneH + 8} fill="transparent" />
            ))}
          </g>
        )
      })}

      {isToday && (
        <Pawn
          cx={nowPos.col * CELL + 3 + (nowPos.rtl ? 1 - nowFrac : nowFrac) * (CELL - 6)}
          cy={nowPos.row * CELL + CELL - 24}
          scale={0.62}
          glide
        />
      )}
      {isToday && (
        <g aria-label="Now" className="now">
          <line
            x1={nowPos.col * CELL + (nowPos.rtl ? 1 - nowFrac : nowFrac) * CELL}
            x2={nowPos.col * CELL + (nowPos.rtl ? 1 - nowFrac : nowFrac) * CELL}
            y1={nowPos.row * CELL + 4}
            y2={nowPos.row * CELL + CELL - 4}
            stroke="#d12f2f"
            strokeWidth="3"
            strokeDasharray="5 4"
          />
          <path
            d={`M${nowPos.col * CELL + (nowPos.rtl ? 1 - nowFrac : nowFrac) * CELL - 8} ${nowPos.row * CELL + 1} h16 l-8 11 z`}
            fill="#d12f2f"
          />
        </g>
      )}
    </svg>
  )
}
