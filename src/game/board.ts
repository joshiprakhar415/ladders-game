// Board layout. Everything the game draws and every rule that depends on a
// square comes from this config, so a new board only needs a new config.

export const BOARD_SIZE = 100
const ROW_LENGTH = 10

/** A one-way jump from one square to another. */
export interface Jump {
  from: number
  to: number
}

export interface BoardConfig {
  /** Landing on `from` (head) slides you down to `to` (tail). */
  snakes: Jump[]
  /** Landing on `from` (bottom) climbs you up to `to` (top). */
  ladders: Jump[]
  /** Landing on `from` floats you along the same row to `to`. */
  logs: Jump[]
  /** Landing on a tree gives a one-use shield against the next snake. */
  trees: number[]
}

export const DEFAULT_BOARD: BoardConfig = {
  ladders: [
    { from: 4, to: 14 },
    { from: 9, to: 31 },
    { from: 20, to: 38 },
    { from: 28, to: 84 },
    { from: 40, to: 59 },
    { from: 51, to: 67 },
    { from: 63, to: 81 },
    { from: 71, to: 91 },
  ],
  snakes: [
    { from: 17, to: 7 },
    { from: 54, to: 34 },
    { from: 62, to: 19 },
    { from: 64, to: 60 },
    { from: 87, to: 24 },
    { from: 93, to: 73 },
    { from: 95, to: 75 },
    { from: 98, to: 79 },
  ],
  logs: [
    { from: 25, to: 21 },
    { from: 44, to: 49 },
    { from: 68, to: 65 },
    { from: 82, to: 89 },
  ],
  trees: [13, 46, 76],
}

/** Row of a square counted from the bottom (0..9). */
export function rowFromBottom(square: number): number {
  return Math.floor((square - 1) / ROW_LENGTH)
}

/**
 * Grid cell of a square. Squares zig-zag: row 0 runs left to right, row 1
 * right to left, and so on. `row` is counted from the TOP of the screen.
 */
export function squareCell(square: number): { col: number; row: number } {
  const index = square - 1
  const fromBottom = Math.floor(index / ROW_LENGTH)
  const offset = index % ROW_LENGTH
  const col = fromBottom % 2 === 0 ? offset : ROW_LENGTH - 1 - offset
  return { col, row: ROW_LENGTH - 1 - fromBottom }
}

/** Returns a list of problems with a board config (empty when it is valid). */
export function validateBoard(board: BoardConfig): string[] {
  const errors: string[] = []
  const inRange = (n: number) => Number.isInteger(n) && n >= 2 && n < BOARD_SIZE

  for (const s of board.snakes) {
    if (!inRange(s.from) || !inRange(s.to) || s.to >= s.from) errors.push(`bad snake ${s.from}->${s.to}`)
  }
  for (const l of board.ladders) {
    if (!inRange(l.from) || !inRange(l.to) || l.to <= l.from) errors.push(`bad ladder ${l.from}->${l.to}`)
  }
  for (const l of board.logs) {
    if (!inRange(l.from) || !inRange(l.to) || l.to === l.from || rowFromBottom(l.from) !== rowFromBottom(l.to)) {
      errors.push(`bad log ${l.from}->${l.to}`)
    }
  }
  for (const t of board.trees) {
    if (!inRange(t)) errors.push(`bad tree ${t}`)
  }

  // Every special square must be used once, and no jump may end on another
  // special square (that would chain moves).
  const specials = [
    ...board.snakes.map((j) => j.from),
    ...board.ladders.map((j) => j.from),
    ...board.logs.map((j) => j.from),
    ...board.trees,
  ]
  const seen = new Set<number>()
  for (const sq of specials) {
    if (seen.has(sq)) errors.push(`square ${sq} is used twice`)
    seen.add(sq)
  }
  for (const j of [...board.snakes, ...board.ladders, ...board.logs]) {
    if (seen.has(j.to)) errors.push(`jump ${j.from}->${j.to} ends on a special square`)
  }
  return errors
}
