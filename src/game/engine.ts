// Pure game rules. No React, no browser APIs: the same code can later run on
// the API for online play.

import { BOARD_SIZE, DEFAULT_BOARD, type BoardConfig } from './board'

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 4
/** Rolling this many 6s in a row ends the streak: no further extra turn. */
export const MAX_SIXES_IN_A_ROW = 3

export const PLAYER_COLORS = [
  { id: 'sky', label: 'Sky', hex: '#6cc3d5' },
  { id: 'berry', label: 'Berry', hex: '#d1495b' },
  { id: 'sun', label: 'Sun', hex: '#f2c14e' },
  { id: 'plum', label: 'Plum', hex: '#7b5ea7' },
] as const

export type ColorId = (typeof PLAYER_COLORS)[number]['id']

export interface PlayerSetup {
  name: string
  color: ColorId
}

export interface Player extends PlayerSetup {
  /** 0 means "not on the board yet". */
  position: number
  /** True after landing on a tree, until a snake is blocked. */
  shield: boolean
}

export interface GameState {
  players: Player[]
  /** Index of the player whose turn it is. */
  current: number
  /** Consecutive 6s rolled by the current player. */
  sixes: number
  /** Index of the winner, or null while the game is on. */
  winner: number | null
  turn: number
}

/** What happened during a roll, in order, so the UI can animate it. */
export type GameEvent =
  | { type: 'hop'; path: number[]; bounced: boolean }
  | { type: 'ladder'; from: number; to: number }
  | { type: 'snake'; from: number; to: number }
  | { type: 'log'; from: number; to: number }
  | { type: 'shield-gained'; square: number }
  | { type: 'shield-used'; square: number }
  | { type: 'extra-turn' }
  | { type: 'win' }

export interface RollResult {
  state: GameState
  events: GameEvent[]
  roll: number
}

export function createGame(setups: PlayerSetup[]): GameState {
  if (setups.length < MIN_PLAYERS || setups.length > MAX_PLAYERS) {
    throw new Error(`A game needs ${MIN_PLAYERS}-${MAX_PLAYERS} players`)
  }
  return {
    players: setups.map((s) => ({ ...s, position: 0, shield: false })),
    current: 0,
    sixes: 0,
    winner: null,
    turn: 1,
  }
}

/** Roll a six-sided die. `random` is injectable for tests. */
export function rollDie(random: () => number = Math.random): number {
  return Math.min(6, Math.floor(random() * 6) + 1)
}

export function applyRoll(state: GameState, roll: number, board: BoardConfig = DEFAULT_BOARD): RollResult {
  if (state.winner !== null) throw new Error('The game is already over')
  if (!Number.isInteger(roll) || roll < 1 || roll > 6) throw new Error(`Invalid roll: ${roll}`)

  const index = state.current
  const player = state.players[index]
  const events: GameEvent[] = []

  // 1. Move, bouncing back from 100 when the roll overshoots.
  const raw = player.position + roll
  const bounced = raw > BOARD_SIZE
  const path: number[] = []
  let landed = raw
  if (bounced) {
    for (let s = player.position + 1; s <= BOARD_SIZE; s++) path.push(s)
    const back = raw - BOARD_SIZE
    for (let i = 1; i <= back; i++) path.push(BOARD_SIZE - i)
    landed = BOARD_SIZE - back
  } else {
    for (let s = player.position + 1; s <= raw; s++) path.push(s)
  }
  events.push({ type: 'hop', path, bounced })

  // 2. Resolve the square we landed on.
  let position = landed
  let shield = player.shield

  const ladder = board.ladders.find((j) => j.from === landed)
  const snake = board.snakes.find((j) => j.from === landed)
  const log = board.logs.find((j) => j.from === landed)

  if (ladder) {
    events.push({ type: 'ladder', from: ladder.from, to: ladder.to })
    position = ladder.to
  } else if (snake) {
    if (shield) {
      events.push({ type: 'shield-used', square: snake.from })
      shield = false
    } else {
      events.push({ type: 'snake', from: snake.from, to: snake.to })
      position = snake.to
    }
  } else if (log) {
    events.push({ type: 'log', from: log.from, to: log.to })
    position = log.to
  } else if (board.trees.includes(landed)) {
    events.push({ type: 'shield-gained', square: landed })
    shield = true
  }

  // 3. Win, extra turn, or pass the dice.
  const players = state.players.map((p, i) => (i === index ? { ...p, position, shield } : p))
  const won = position === BOARD_SIZE

  let current = index
  let sixes = 0
  let winner: number | null = null

  if (won) {
    winner = index
    events.push({ type: 'win' })
    sixes = state.sixes
  } else if (roll === 6 && state.sixes + 1 < MAX_SIXES_IN_A_ROW) {
    sixes = state.sixes + 1
    events.push({ type: 'extra-turn' })
  } else {
    current = (index + 1) % players.length
  }

  return {
    roll,
    events,
    state: { players, current, sixes, winner, turn: state.turn + 1 },
  }
}
