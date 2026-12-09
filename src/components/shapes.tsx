// The drawings: tree, snake, ladder and log. Everything is drawn in a 100-unit square so it scales with the board.

import type { ReactNode } from 'react'
import { densify, tangentAt, wavy, type Pt } from '../lib/board'

export type { Pt }

const INK = '#2b2d42'

/** Shared gradients and shadows. Render once inside each board's <defs>. */
export function Defs() {
  const grad = (id: string, a: string, b: string, cx = '35%', cy = '30%') => (
    <radialGradient id={id} cx={cx} cy={cy} r="75%">
      <stop offset="0" stopColor={a} />
      <stop offset="1" stopColor={b} />
    </radialGradient>
  )
  return (
    <defs>
      {grad('g-leaf', '#9be06f', '#2f8a3a')}
      {grad('g-pawn', '#ff9a8a', '#c0322a')}
      {grad('g-ball', '#ffffff', '#d9d9e6')}
      <linearGradient id="g-trunk" x1="0" x2="1">
        <stop offset="0" stopColor="#a0642d" />
        <stop offset="1" stopColor="#5e3517" />
      </linearGradient>
      <linearGradient id="g-head" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#3fcf9c" />
        <stop offset="1" stopColor="#12775c" />
      </linearGradient>
      <filter id="f-soft" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="2" dy="3" stdDeviation="0.5" floodColor={INK} floodOpacity="0.28" />
      </filter>
    </defs>
  )
}

export function TreeShape({ cx, cy, scale = 1 }: { cx: number; cy: number; scale?: number }) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale * 1.2})`} filter="url(#f-soft)">
      <ellipse cx="0" cy="30" rx="21" ry="6" fill={INK} opacity="0.2" />
      <rect x="-6" y="8" width="12" height="24" rx="3" fill="url(#g-trunk)" stroke={INK} strokeWidth="2" />
      <circle cx="-11" cy="4" r="16" fill="url(#g-leaf)" stroke={INK} strokeWidth="2" />
      <circle cx="11" cy="4" r="16" fill="url(#g-leaf)" stroke={INK} strokeWidth="2" />
      <circle cx="0" cy="-10" r="18" fill="url(#g-leaf)" stroke={INK} strokeWidth="2" />
      <ellipse cx="-6" cy="-16" rx="6" ry="3.5" fill="#fff" opacity="0.45" transform="rotate(-25 -6 -16)" />
    </g>
  )
}

export function Pawn({ cx, cy, scale = 1, glide }: { cx: number; cy: number; scale?: number; glide?: boolean }) {
  return (
    <g
      className="token"
      style={{ transform: `translate(${cx}px, ${cy}px) scale(${scale})`, transition: glide ? 'transform 1.2s ease' : undefined }}
      aria-label="You are here: now"
    >
      <g className="token-hop">
        <ellipse cx="0" cy="22" rx="16" ry="5" fill={INK} opacity="0.3" />
        <path d="M-14 22 Q-12 0 0 -6 Q12 0 14 22 Z" fill="url(#g-pawn)" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
        <circle cx="0" cy="-14" r="10" fill="url(#g-pawn)" stroke={INK} strokeWidth="2.2" />
        <circle cx="-3" cy="-17" r="2.8" fill="#fff" opacity="0.8" />
      </g>
    </g>
  )
}

function perp(a: Pt, b: Pt): Pt {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  return { x: -dy / len, y: dx / len }
}

const poly = (pts: Pt[]) => pts.map((p) => `${p.x},${p.y}`).join(' ')
const shift = (pts: Pt[], dx: number, dy: number) => pts.map((p) => ({ x: p.x + dx, y: p.y + dy }))

/** A round log lying on the board: bark tube, rings, and a cut end at each side. */
export function LogShape({ pts }: { pts: Pt[] }) {
  const line = pts.length === 1 ? [{ x: pts[0].x - 22, y: pts[0].y }, { x: pts[0].x + 22, y: pts[0].y }] : pts
  const first = line[0]
  const last = line[line.length - 1]
  return (
    <g filter="url(#f-soft)">
      <polyline points={poly(line)} fill="none" stroke={INK} strokeWidth="27" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={poly(line)} fill="none" stroke="#6b3d1a" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={poly(line)} fill="none" stroke="#4a2810" strokeWidth="22" strokeDasharray="2 22" strokeLinejoin="round" opacity="0.5" />
      <polyline points={poly(shift(line, -2, -3))} fill="none" stroke="#b97a42" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" opacity="0.85" />
      <polyline points={poly(shift(line, -3, -5))} fill="none" stroke="#e8b883" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.8" />
      {[first, last].map((p, i) => (
        <g key={i}>
          <circle cx={p.x} cy={p.y} r="10.5" fill="#e6bd82" stroke={INK} strokeWidth="2.2" />
          <circle cx={p.x} cy={p.y} r="6.5" fill="none" stroke="#9a6a38" strokeWidth="1.6" />
          <circle cx={p.x} cy={p.y} r="2.6" fill="#9a6a38" />
        </g>
      ))}
    </g>
  )
}

/** A wooden ladder with thick rails and rungs, outlined so it looks solid. */
export function LadderShape({ pts }: { pts: Pt[] }) {
  const line = pts.length === 1 ? [{ x: pts[0].x, y: pts[0].y - 34 }, { x: pts[0].x, y: pts[0].y + 34 }] : pts
  const rails: ReactNode[] = []
  const rungs: ReactNode[] = []
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]
    const b = line[i + 1]
    const n = perp(a, b)
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    const count = Math.max(2, Math.round(len / 20))
    for (const side of [-1, 1]) {
      const l = { x1: a.x + n.x * 12 * side, y1: a.y + n.y * 12 * side, x2: b.x + n.x * 12 * side, y2: b.y + n.y * 12 * side }
      rails.push(<line key={`o${i}${side}`} {...l} stroke={INK} strokeWidth="10" strokeLinecap="round" />)
      rails.push(<line key={`r${i}${side}`} {...l} stroke="#b9702a" strokeWidth="6" strokeLinecap="round" />)
      rails.push(<line key={`h${i}${side}`} x1={l.x1 - 1} y1={l.y1 - 1} x2={l.x2 - 1} y2={l.y2 - 1} stroke="#f0b672" strokeWidth="1.8" strokeLinecap="round" />)
    }
    for (let k = 0; k <= count; k++) {
      const t = (k + 0.5) / (count + 1)
      const px = a.x + (b.x - a.x) * t
      const py = a.y + (b.y - a.y) * t
      const r = { x1: px - n.x * 12, y1: py - n.y * 12, x2: px + n.x * 12, y2: py + n.y * 12 }
      rungs.push(<line key={`so${i}${k}`} {...r} stroke={INK} strokeWidth="8" strokeLinecap="round" />)
      rungs.push(<line key={`s${i}${k}`} {...r} stroke="#f0cd7e" strokeWidth="4.2" strokeLinecap="round" />)
    }
  }
  return (
    <g filter="url(#f-soft)">
      {rails}
      {rungs}
    </g>
  )
}

/** A real-looking snake: a tapered body that slithers from side to side, with saddle marks, a head, eyes and a tongue. */
export function SnakeShape({ pts, fresh }: { pts: Pt[]; fresh?: boolean }) {
  const base = pts.length === 1 ? [{ x: pts[0].x - 28, y: pts[0].y + 6 }, { x: pts[0].x + 28, y: pts[0].y + 6 }] : pts
  const body = wavy(densify(base, 5), 9, 46)
  const n = body.length
  const width = (i: number) => 8 + 10 * Math.sin(Math.min(1, (i / (n - 1)) * 1.15) * Math.PI * 0.5) // tail thin, head thick
  const segs = (stroke: string, k: number, dx = 0, dy = 0, op = 1) =>
    body.slice(0, -1).map((p, i) => (
      <line
        key={`${stroke}${i}`}
        x1={p.x + dx}
        y1={p.y + dy}
        x2={body[i + 1].x + dx}
        y2={body[i + 1].y + dy}
        stroke={stroke}
        strokeWidth={Math.max(2, width(i) * k)}
        strokeLinecap="round"
        opacity={op}
      />
    ))
  const head = body[n - 1]
  const { tx, ty } = tangentAt(body, n - 1)
  const ang = (Math.atan2(ty, tx) * 180) / Math.PI
  return (
    <g filter="url(#f-soft)" className={fresh ? 'slither' : undefined}>
      {segs(INK, 1.3)}
      {segs('#1d9a74', 1)}
      {body.map((p, i) =>
        i % 3 === 1 && i < n - 4 ? (
          <circle key={`d${i}`} cx={p.x} cy={p.y} r={Math.max(1.6, width(i) * 0.28)} fill={i % 6 === 1 ? '#f4d24c' : '#0e5f48'} opacity="0.9" />
        ) : null,
      )}
      {segs('#8ff0cb', 0.28, -1.5, -2.5, 0.7)}
      <g transform={`translate(${head.x} ${head.y}) rotate(${ang})`}>
        <path d="M14 0 L27 0 M27 0 L33 -4 M27 0 L33 4" stroke="#d8261c" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        <ellipse cx="3" cy="0" rx="17" ry="13" fill="url(#g-head)" stroke={INK} strokeWidth="2.2" />
        <circle cx="6" cy="-7" r="4.4" fill="#fff" stroke={INK} strokeWidth="1.4" />
        <circle cx="6" cy="7" r="4.4" fill="#fff" stroke={INK} strokeWidth="1.4" />
        <circle cx="7.4" cy="-7" r="2" fill={INK} />
        <circle cx="7.4" cy="7" r="2" fill={INK} />
        <circle cx="13" cy="-3" r="1" fill={INK} />
        <circle cx="13" cy="3" r="1" fill={INK} />
      </g>
    </g>
  )
}

/** A small arrow that shows an object carries on past the edge of the board or month. */
export function Arrow({ x, y, dir, color = '#2b2417' }: { x: number; y: number; dir: 1 | -1; color?: string }) {
  return <path d={`M${x} ${y - 9} L${x + 14 * dir} ${y} L${x} ${y + 9} Z`} fill={color} stroke="#fff" strokeWidth="2" />
}
