import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_BOARD } from '../game/board'
import {
  PLAYER_COLORS,
  applyRoll,
  createGame,
  rollDie,
  type GameEvent,
  type PlayerSetup,
} from '../game/engine'
import Board, { type TokenView } from './Board'

const DIE_FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅']

// Animation timings in milliseconds.
const HOP_MS = 200
const JUMP_MS = 700
const NOTE_MS = 600

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  return reduced
}

interface Props {
  setups: PlayerSetup[]
  onPlayAgain: () => void
  onNewGame: () => void
}

interface Shown {
  positions: number[]
  shields: boolean[]
}

export default function Game({ setups, onPlayAgain, onNewGame }: Props) {
  const [state, setState] = useState(() => createGame(setups))
  const [shown, setShown] = useState<Shown>(() => ({
    positions: state.players.map((p) => p.position),
    shields: state.players.map((p) => p.shield),
  }))
  const [busy, setBusy] = useState(false)
  const [lastRoll, setLastRoll] = useState<number | null>(null)
  const [messages, setMessages] = useState<string[]>([])
  const reducedMotion = useReducedMotion()

  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const say = useCallback((text: string) => {
    setMessages((m) => [...m.slice(-5), text])
  }, [])

  const wait = useCallback(
    (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, reducedMotion ? 0 : ms)),
    [reducedMotion],
  )

  const roll = useCallback(async () => {
    if (busy || state.winner !== null) return
    setBusy(true)

    const idx = state.current
    const name = state.players[idx].name
    const die = rollDie()
    setLastRoll(die)
    const result = applyRoll(state, die)

    const place = (position: number) =>
      setShown((s) => ({ ...s, positions: s.positions.map((x, i) => (i === idx ? position : x)) }))
    const setShield = (value: boolean) =>
      setShown((s) => ({ ...s, shields: s.shields.map((x, i) => (i === idx ? value : x)) }))

    say(`${name} rolled a ${die}.`)
    await wait(NOTE_MS)

    const play = async (ev: GameEvent) => {
      switch (ev.type) {
        case 'hop':
          for (const sq of ev.path) {
            if (!alive.current) return
            place(sq)
            await wait(HOP_MS)
          }
          if (ev.bounced) say(`${name} bounced back from 100!`)
          break
        case 'ladder':
          say(`${name} climbed a ladder to ${ev.to}!`)
          await wait(NOTE_MS)
          place(ev.to)
          await wait(JUMP_MS)
          break
        case 'snake':
          say(`${name} was bitten by a snake and slid to ${ev.to}.`)
          await wait(NOTE_MS)
          place(ev.to)
          await wait(JUMP_MS)
          break
        case 'log':
          say(`${name} floated on a log to ${ev.to}.`)
          await wait(NOTE_MS)
          place(ev.to)
          await wait(JUMP_MS)
          break
        case 'shield-gained':
          say(`${name} found a tree and has a shield against the next snake!`)
          setShield(true)
          await wait(NOTE_MS)
          break
        case 'shield-used':
          say(`A snake lunged at ${name}, but the shield blocked it!`)
          setShield(false)
          await wait(NOTE_MS)
          break
        case 'extra-turn':
          say(`${name} rolled a 6 and goes again.`)
          break
        case 'win':
          say(`${name} reached 100 and wins!`)
          break
      }
    }

    for (const ev of result.events) {
      if (!alive.current) return
      await play(ev)
    }
    if (!alive.current) return

    setState(result.state)
    setBusy(false)
  }, [busy, state, say, wait])

  // Space bar rolls, unless a button or field has focus (they handle Space themselves).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.code !== 'Space') return
      const el = e.target as HTMLElement | null
      if (el && /^(BUTTON|INPUT|TEXTAREA|SELECT|SUMMARY)$/.test(el.tagName)) return
      e.preventDefault()
      void roll()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [roll])

  const tokens: TokenView[] = useMemo(
    () =>
      state.players.map((p, i) => ({
        id: i,
        name: p.name,
        color: p.color,
        position: shown.positions[i],
        shield: shown.shields[i],
      })),
    [state.players, shown],
  )

  const current = state.players[state.current]
  const currentHex = PLAYER_COLORS.find((c) => c.id === current.color)?.hex
  const winner = state.winner !== null ? state.players[state.winner] : null
  const winnerHex = winner ? PLAYER_COLORS.find((c) => c.id === winner.color)?.hex : undefined

  return (
    <div className="game">
      <div className="board-wrap">
        <Board board={DEFAULT_BOARD} tokens={tokens} currentId={winner ? null : state.current} reducedMotion={reducedMotion} />
      </div>

      <aside className="panel">
        <ul className="roster" aria-label="Players">
          {state.players.map((p, i) => (
            <li key={i} className={i === state.current && !winner ? 'roster-item roster-on' : 'roster-item'}>
              <span className="dot" style={{ background: PLAYER_COLORS.find((c) => c.id === p.color)?.hex }} />
              <span className="roster-name">{p.name}</span>
              <span className="roster-pos">
                {shown.shields[i] && <span title="Has a shield" aria-label="has a shield">🛡️ </span>}
                {shown.positions[i] === 0 ? 'Start' : shown.positions[i]}
              </span>
            </li>
          ))}
        </ul>

        {winner ? (
          <div className="win" role="alert">
            <div className="trophy" aria-hidden="true">🏆</div>
            <h2 style={{ color: winnerHex }}>{winner.name} wins!</h2>
            <p>Reached square 100 in {state.turn - 1} rolls.</p>
            <div className="win-actions">
              <button type="button" className="btn btn-primary" onClick={onPlayAgain}>
                Play again
              </button>
              <button type="button" className="btn" onClick={onNewGame}>
                New game
              </button>
            </div>
          </div>
        ) : (
          <div className="turn">
            <p className="turn-label">
              <span className="dot" style={{ background: currentHex }} /> {current.name}&rsquo;s turn
            </p>
            <div className="die" aria-hidden="true">
              {lastRoll ? DIE_FACES[lastRoll - 1] : '🎲'}
            </div>
            <button type="button" className="btn btn-primary btn-roll" disabled={busy} onClick={() => void roll()}>
              {busy ? 'Moving…' : 'Roll'}
            </button>
            <p className="hint">or press Space</p>
          </div>
        )}

        <div className="log" aria-live="polite" aria-atomic="false">
          {messages.length === 0 ? <p className="muted">{current.name}, roll the die to begin!</p> : null}
          {messages.map((m, i) => (
            <p key={`${i}-${m}`} className={i === messages.length - 1 ? 'msg msg-new' : 'msg'}>
              {m}
            </p>
          ))}
        </div>

        {!winner && (
          <button type="button" className="btn btn-quiet" onClick={onNewGame}>
            Quit to setup
          </button>
        )}
      </aside>
    </div>
  )
}
