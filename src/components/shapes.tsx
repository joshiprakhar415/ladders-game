// The drawings: tree, snake, ladder and log. Everything is drawn in a 100-unit square so it scales with the board.

import type { ReactNode } from 'react'

export type Pt = { x: number; y: number }

/** Shared gradients and shadows. Render once inside each board's <defs>. */
export function Defs() {
  return (
    <defs>
      <radialGradient id="g-leaf" cx="35%" cy="30%" r="75%">
        <stop offset="0" stopColor="#8fd16a" />
        <stop offset="1" stopColor="#2f7d32" />
      </radialGradient>
      <radialGradient id="g-pawn" cx="35%" cy="30%" r="75%">
        <stop offset="0" stopColor="#ff9a8a" />
        <stop offset="1" stopColor="#b3261e" />
      </radialGradient>
      <filter id="f-soft" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="1.5" dy="3" stdDeviation="2.2" floodColor="#2b2417" floodOpacity="0.35" />
      </filter>
    </defs>
  )
}

export function TreeShape({ cx, cy, scale = 1 }: { cx: number; cy: number; scale?: number }) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale})`} filter="url(#f-soft)">
      <ellipse cx="0" cy="30" rx="20" ry="6" fill="#2b2417" opacity="0.18" />
      <rect x="-5" y="8" width="10" height="24" rx="3" fill="#7a4a22" />
      <circle cx="-10" cy="4" r="16" fill="url(#g-leaf)" />
      <circle cx="10" cy="4" r="16" fill="url(#g-leaf)" />
      <circle cx="0" cy="-10" r="18" fill="url(#g-leaf)" />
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
        <ellipse cx="0" cy="22" rx="16" ry="5" fill="#2b2417" opacity="0.28" />
        <path d="M-14 22 Q-12 0 0 -6 Q12 0 14 22 Z" fill="url(#g-pawn)" stroke="#7d1812" strokeWidth="1.5" />
        <circle cx="0" cy="-14" r="10" fill="url(#g-pawn)" stroke="#7d1812" strokeWidth="1.5" />
        <circle cx="-3" cy="-17" r="2.5" fill="#fff" opacity="0.7" />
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

export function LogShape({ pts }: { pts: Pt[] }) {
  const line = pts.length === 1 ? [{ x: pts[0].x - 22, y: pts[0].y }, { x: pts[0].x + 22, y: pts[0].y }] : pts
  const first = line[0]
  const last = line[line.length - 1]
  return (
    <g filter="url(#f-soft)">
      <polyline points={poly(line)} fill="none" stroke="#7a4a22" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={poly(line)} fill="none" stroke="#4d2c12" strokeWidth="22" strokeDasharray="2 26" strokeLinejoin="round" opacity="0.55" />
      <polyline points={poly(line.map((p) => ({ x: p.x - 3, y: p.y - 4 })))} fill="none" stroke="#c48a52" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" opacity="0.8" />
      {[first, last].map((p, i) => (
        <g key={i}>
          <circle cx={p.x} cy={p.y} r="9" fill="#d9a86c" stroke="#4d2c12" strokeWidth="2" />
          <circle cx={p.x} cy={p.y} r="4.5" fill="none" stroke="#8a5a2c" strokeWidth="1.5" />
        </g>
      ))}
    </g>
  )
}

export function LadderShape({ pts }: { pts: Pt[] }) {
  const parts: ReactNode[] = []
  const line = pts.length === 1 ? [{ x: pts[0].x, y: pts[0].y - 34 }, { x: pts[0].x, y: pts[0].y + 34 }] : pts
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]
    const b = line[i + 1]
    const n = perp(a, b)
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    const rungs = Math.max(2, Math.round(len / 20))
    for (const side of [-1, 1])
      parts.push(
        <line key={`r${i}${side}`} x1={a.x + n.x * 11 * side} y1={a.y + n.y * 11 * side} x2={b.x + n.x * 11 * side} y2={b.y + n.y * 11 * side} stroke="#b4691b" strokeWidth="6" strokeLinecap="round" />,
      )
    for (let k = 0; k <= rungs; k++) {
      const t = (k + 0.5) / (rungs + 1)
      const px = a.x + (b.x - a.x) * t
      const py = a.y + (b.y - a.y) * t
      parts.push(<line key={`s${i}${k}`} x1={px - n.x * 11} y1={py - n.y * 11} x2={px + n.x * 11} y2={py + n.y * 11} stroke="#e3b560" strokeWidth="4.5" strokeLinecap="round" />)
    }
  }
  return <g filter="url(#f-soft)">{parts}</g>
}

export function SnakeShape({ pts, fresh }: { pts: Pt[]; fresh?: boolean }) {
  const line = pts.length === 1 ? [{ x: pts[0].x - 26, y: pts[0].y + 6 }, { x: pts[0].x + 26, y: pts[0].y + 6 }] : pts
  let d = `M${line[0].x} ${line[0].y}`
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]
    const b = line[i + 1]
    const n = perp(a, b)
    const s = i % 2 === 0 ? 1 : -1
    const amp = 16 * s
    d += ` C${a.x + (b.x - a.x) / 3 + n.x * amp} ${a.y + (b.y - a.y) / 3 + n.y * amp}, ${a.x + (2 * (b.x - a.x)) / 3 - n.x * amp} ${a.y + (2 * (b.y - a.y)) / 3 - n.y * amp}, ${b.x} ${b.y}`
  }
  const head = line[line.length - 1]
  const prev = line[line.length - 2] ?? { x: head.x - 1, y: head.y }
  const ang = (Math.atan2(head.y - prev.y, head.x - prev.x) * 180) / Math.PI
  return (
    <g filter="url(#f-soft)" className={fresh ? 'slither' : undefined}>
      <path d={d} pathLength={100} fill="none" stroke="#16806a" strokeWidth="17" strokeLinecap="round" strokeLinejoin="round" className="snake-body" />
      <path d={d} fill="none" stroke="#f0d24a" strokeWidth="6" strokeDasharray="5 13" strokeLinecap="round" opacity="0.9" />
      <path d={d} fill="none" stroke="#7fd6bd" strokeWidth="4" strokeLinecap="round" opacity="0.45" transform="translate(-2 -3)" />
      <g transform={`translate(${head.x} ${head.y}) rotate(${ang})`}>
        <line x1="12" y1="0" x2="24" y2="0" stroke="#c4271c" strokeWidth="2.5" strokeLinecap="round" />
        <ellipse cx="2" cy="0" rx="15" ry="12" fill="#16806a" stroke="#0d5645" strokeWidth="1.5" />
        <circle cx="5" cy="-5" r="3.2" fill="#fff" />
        <circle cx="5" cy="5" r="3.2" fill="#fff" />
        <circle cx="6" cy="-5" r="1.5" fill="#222" />
        <circle cx="6" cy="5" r="1.5" fill="#222" />
      </g>
    </g>
  )
}

/** A small arrow that shows an object carries on past the edge of the board or month. */
export function Arrow({ x, y, dir, color = '#2b2417' }: { x: number; y: number; dir: 1 | -1; color?: string }) {
  return <path d={`M${x} ${y - 9} L${x + 14 * dir} ${y} L${x} ${y + 9} Z`} fill={color} stroke="#fff8e6" strokeWidth="1.5" />
}
