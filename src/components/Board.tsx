import { BOARD_SIZE, squareCell, type BoardConfig, type Jump } from '../game/board'
import { PLAYER_COLORS, type ColorId } from '../game/engine'

const CELL = 100
const START_Y = 1050 // token parking area under the board
const VIEW_HEIGHT = 1100

const COLOR = {
  meadow: '#7fb069',
  meadowLight: '#a8d08d',
  leaf: '#4a7c3a',
  bark: '#8b5a2b',
  barkLight: '#c08552',
  sand: '#f4e9d0',
  berry: '#d1495b',
  ink: '#2b2d42',
}

interface Point {
  x: number
  y: number
}

function center(square: number): Point {
  const { col, row } = squareCell(square)
  return { x: col * CELL + CELL / 2, y: row * CELL + CELL / 2 }
}

export interface TokenView {
  id: number
  name: string
  color: ColorId
  position: number
  shield: boolean
}

interface Props {
  board: BoardConfig
  tokens: TokenView[]
  currentId: number | null
  reducedMotion: boolean
}

export default function Board({ board, tokens, currentId, reducedMotion }: Props) {
  return (
    <svg
      className="board"
      viewBox={`0 0 ${CELL * 10} ${VIEW_HEIGHT}`}
      role="img"
      aria-label="Game board: 10 by 10 squares, numbered 1 to 100 from the bottom left, with snakes, ladders, trees and logs"
    >
      <Tiles />
      {board.logs.map((l) => (
        <Log key={`log${l.from}`} jump={l} />
      ))}
      {board.ladders.map((l) => (
        <Ladder key={`lad${l.from}`} jump={l} />
      ))}
      {board.snakes.map((s, i) => (
        <Snake key={`snk${s.from}`} jump={s} flip={i % 2 === 0} />
      ))}
      {board.trees.map((t) => (
        <Tree key={`tree${t}`} square={t} />
      ))}
      <Numbers />
      <StartPad />
      <Tokens tokens={tokens} currentId={currentId} reducedMotion={reducedMotion} />
    </svg>
  )
}

function Tiles() {
  const tiles = []
  for (let sq = 1; sq <= BOARD_SIZE; sq++) {
    const { col, row } = squareCell(sq)
    const light = (col + row) % 2 === 0
    tiles.push(
      <rect
        key={sq}
        x={col * CELL + 3}
        y={row * CELL + 3}
        width={CELL - 6}
        height={CELL - 6}
        rx={12}
        fill={light ? COLOR.meadowLight : COLOR.meadow}
      />,
    )
  }
  return <g>{tiles}</g>
}

function Numbers() {
  const labels = []
  for (let sq = 1; sq <= BOARD_SIZE; sq++) {
    const { col, row } = squareCell(sq)
    labels.push(
      <text
        key={sq}
        x={col * CELL + 12}
        y={row * CELL + 28}
        fontSize={20}
        fontWeight={700}
        fill={COLOR.ink}
        stroke={COLOR.sand}
        strokeWidth={4}
        paintOrder="stroke"
        aria-hidden="true"
      >
        {sq}
      </text>,
    )
  }
  return <g>{labels}</g>
}

function Ladder({ jump }: { jump: Jump }) {
  const a = center(jump.from)
  const b = center(jump.to)
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  const ux = dx / len
  const uy = dy / len
  const nx = -uy
  const ny = ux
  const off = 14
  const rungs = Math.max(2, Math.floor(len / 40))
  const items = []
  for (let i = 1; i <= rungs; i++) {
    const t = i / (rungs + 1)
    const cx = a.x + dx * t
    const cy = a.y + dy * t
    items.push(
      <line
        key={i}
        x1={cx + nx * off}
        y1={cy + ny * off}
        x2={cx - nx * off}
        y2={cy - ny * off}
        stroke={COLOR.barkLight}
        strokeWidth={7}
        strokeLinecap="round"
      />,
    )
  }
  return (
    <g>
      <line x1={a.x + nx * off} y1={a.y + ny * off} x2={b.x + nx * off} y2={b.y + ny * off} stroke={COLOR.bark} strokeWidth={9} strokeLinecap="round" />
      <line x1={a.x - nx * off} y1={a.y - ny * off} x2={b.x - nx * off} y2={b.y - ny * off} stroke={COLOR.bark} strokeWidth={9} strokeLinecap="round" />
      {items}
    </g>
  )
}

function Snake({ jump, flip }: { jump: Jump; flip: boolean }) {
  const head = center(jump.from)
  const tail = center(jump.to)
  const dx = tail.x - head.x
  const dy = tail.y - head.y
  const len = Math.hypot(dx, dy)
  const nx = -dy / len
  const ny = dx / len
  const amp = Math.min(70, len * 0.28) * (flip ? 1 : -1)
  const c1 = { x: head.x + dx / 3 + nx * amp, y: head.y + dy / 3 + ny * amp }
  const c2 = { x: head.x + (2 * dx) / 3 - nx * amp, y: head.y + (2 * dy) / 3 - ny * amp }
  const d = `M ${head.x} ${head.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${tail.x} ${tail.y}`

  // Head faces away from the body.
  const hx = head.x - c1.x
  const hy = head.y - c1.y
  const hl = Math.hypot(hx, hy) || 1
  const fx = hx / hl
  const fy = hy / hl
  const px = -fy
  const py = fx

  return (
    <g>
      <path d={d} fill="none" stroke={COLOR.leaf} strokeWidth={22} strokeLinecap="round" />
      <path d={d} fill="none" stroke={COLOR.meadow} strokeWidth={10} strokeLinecap="round" strokeDasharray="2 16" />
      <path
        d={`M ${head.x + fx * 16} ${head.y + fy * 16} l ${fx * 14} ${fy * 14} m ${-fx * 14} ${-fy * 14} l ${fx * 20 + px * 6} ${fy * 20 + py * 6} m ${-fx * 20 - px * 6} ${-fy * 20 - py * 6} l ${fx * 20 - px * 6} ${fy * 20 - py * 6}`}
        stroke={COLOR.berry}
        strokeWidth={3}
        fill="none"
        strokeLinecap="round"
      />
      <circle cx={head.x} cy={head.y} r={19} fill={COLOR.leaf} />
      <circle cx={head.x + fx * 6 + px * 8} cy={head.y + fy * 6 + py * 8} r={4.5} fill="#fff" />
      <circle cx={head.x + fx * 6 - px * 8} cy={head.y + fy * 6 - py * 8} r={4.5} fill="#fff" />
      <circle cx={head.x + fx * 7 + px * 8} cy={head.y + fy * 7 + py * 8} r={2} fill={COLOR.ink} />
      <circle cx={head.x + fx * 7 - px * 8} cy={head.y + fy * 7 - py * 8} r={2} fill={COLOR.ink} />
    </g>
  )
}

function Log({ jump }: { jump: Jump }) {
  const a = center(jump.from)
  const b = center(jump.to)
  const left = Math.min(a.x, b.x) - 30
  const right = Math.max(a.x, b.x) + 30
  const toRight = b.x > a.x
  const endX = toRight ? right - 14 : left + 14
  const mid = (left + right) / 2
  const dir = toRight ? 1 : -1
  return (
    <g>
      <rect x={left} y={a.y - 24} width={right - left} height={48} rx={24} fill={COLOR.bark} />
      <path d={`M ${left + 30} ${a.y - 9} H ${right - 40} M ${left + 40} ${a.y + 9} H ${right - 50}`} stroke="#5e3b1a" strokeWidth={3} strokeLinecap="round" />
      <ellipse cx={endX} cy={a.y} rx={13} ry={24} fill={COLOR.barkLight} />
      <ellipse cx={endX} cy={a.y} rx={6} ry={11} fill="none" stroke={COLOR.bark} strokeWidth={2.5} />
      <path
        d={`M ${mid - 8 * dir} ${a.y - 10} L ${mid + 8 * dir} ${a.y} L ${mid - 8 * dir} ${a.y + 10} Z`}
        fill={COLOR.sand}
        opacity={0.9}
      />
    </g>
  )
}

function Tree({ square }: { square: number }) {
  const c = center(square)
  return (
    <g transform={`translate(${c.x} ${c.y + 6}) scale(0.78)`}>
      <rect x={-9} y={8} width={18} height={36} rx={4} fill={COLOR.bark} />
      <circle cx={-22} cy={0} r={20} fill={COLOR.meadow} stroke={COLOR.leaf} strokeWidth={3} />
      <circle cx={22} cy={0} r={20} fill={COLOR.meadow} stroke={COLOR.leaf} strokeWidth={3} />
      <circle cx={0} cy={-12} r={30} fill={COLOR.leaf} />
      <circle cx={-10} cy={-16} r={5} fill={COLOR.berry} />
      <circle cx={13} cy={-4} r={5} fill={COLOR.berry} />
      <circle cx={-18} cy={4} r={4} fill={COLOR.berry} />
    </g>
  )
}

function StartPad() {
  return (
    <g>
      <rect x={3} y={CELL * 10 + 8} width={CELL * 10 - 6} height={VIEW_HEIGHT - CELL * 10 - 14} rx={14} fill={COLOR.sand} stroke={COLOR.meadow} strokeWidth={3} strokeDasharray="10 8" />
      <text x={CELL * 5} y={CELL * 10 + 32} textAnchor="middle" fontSize={20} fontWeight={700} fill={COLOR.leaf} aria-hidden="true">
        START
      </text>
    </g>
  )
}

const CROWD_OFFSETS: Point[] = [
  { x: -20, y: -14 },
  { x: 20, y: -14 },
  { x: -20, y: 18 },
  { x: 20, y: 18 },
]

function tokenPoint(token: TokenView, all: TokenView[]): Point {
  if (token.position === 0) {
    return { x: 125 + token.id * 250, y: START_Y + 12 }
  }
  const c = center(token.position)
  const sharing = all.filter((t) => t.position === token.position)
  if (sharing.length === 1) return c
  const slot = sharing.findIndex((t) => t.id === token.id)
  const o = CROWD_OFFSETS[slot % CROWD_OFFSETS.length]
  return { x: c.x + o.x, y: c.y + o.y }
}

function Tokens({ tokens, currentId, reducedMotion }: { tokens: TokenView[]; currentId: number | null; reducedMotion: boolean }) {
  return (
    <g>
      {tokens.map((t) => {
        const p = tokenPoint(t, tokens)
        const hex = PLAYER_COLORS.find((c) => c.id === t.color)?.hex ?? COLOR.ink
        const active = t.id === currentId
        return (
          <g
            key={t.id}
            style={{
              transform: `translate(${p.x}px, ${p.y}px)`,
              transition: reducedMotion ? 'none' : 'transform 0.18s ease-out',
            }}
          >
            <title>{`${t.name}${t.position ? `, square ${t.position}` : ', at the start'}${t.shield ? ', has a shield' : ''}`}</title>
            <ellipse cx={0} cy={26} rx={22} ry={7} fill={COLOR.ink} opacity={0.22} />
            {t.shield && <circle cx={0} cy={2} r={34} fill="none" stroke="#f2c14e" strokeWidth={5} strokeDasharray="6 6" />}
            {active && <circle cx={0} cy={2} r={38} fill="none" stroke="#fff" strokeWidth={4} opacity={0.9} />}
            <path d="M -16 26 Q 0 -22 16 26 Z" fill={hex} stroke={COLOR.ink} strokeWidth={4} strokeLinejoin="round" />
            <circle cx={0} cy={-18} r={13} fill={hex} stroke={COLOR.ink} strokeWidth={4} />
          </g>
        )
      })}
    </g>
  )
}
