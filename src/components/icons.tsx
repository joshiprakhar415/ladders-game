import type { Status } from '../lib/status'

/** The four board pieces, one per status. They take the text colour of whatever they sit in.
 *  Pending = a log lying still, In progress = the player, Completed = a ladder climbed, Overdue = a snake. */
export function StatusIcon({ status, size = 16 }: { status: Status; size?: number }) {
  return (
    <svg className="s-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {status === 'pending' && (
        <>
          <path d="M6 7h12c2 0 3.5 2.2 3.5 5S20 17 18 17H6" />
          <ellipse cx="6" cy="12" rx="3.5" ry="5" />
        </>
      )}
      {status === 'in_progress' && (
        <g fill="currentColor" strokeWidth="1.5">
          <circle cx="12" cy="7" r="4.5" />
          <path d="M4.5 21.5c1-6 3.5-8.5 7.5-9.5 4 1 6.5 3.5 7.5 9.5z" />
        </g>
      )}
      {status === 'completed' && <path d="M7 2v20M17 2v20M7 7h10M7 12h10M7 17h10" />}
      {status === 'overdue' && (
        <>
          <path d="M3 20h11c5 0 5-7 0-7H9c-5 0-5-7 0-7h6" strokeWidth="3.4" />
          <circle cx="17.5" cy="6" r="3.5" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  )
}

export function GearIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
      <circle cx="12" cy="12" r="8.6" strokeWidth="3.4" strokeDasharray="3.4 3.35" />
      <circle cx="12" cy="12" r="5" strokeWidth="3.6" />
    </svg>
  )
}

/** The red player token: it always stands on "now". */
export function Pawn({ size = 26 }: { size?: number }) {
  return (
    <svg className="pawn" width={size * 0.8} height={size} viewBox="-18 -28 36 54" aria-hidden="true">
      <ellipse cx="0" cy="22" rx="16" ry="4" fill="#2b2d42" opacity="0.3" />
      <path d="M-14 22Q-12 0 0-6Q12 0 14 22Z" fill="#e8523f" stroke="#2b2d42" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="0" cy="-14" r="10.5" fill="#e8523f" stroke="#2b2d42" strokeWidth="3" />
      <circle cx="-3" cy="-17" r="2.8" fill="#fff" opacity="0.8" />
    </svg>
  )
}
