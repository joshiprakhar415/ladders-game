import { describe, expect, it } from 'vitest'
import { DEFAULT_BOARD, squareCell, validateBoard, type BoardConfig } from './board'
import { applyRoll, createGame, rollDie, type GameState, type PlayerSetup } from './engine'

const fourPlayers = [
  { name: 'Asha', color: 'sky' },
  { name: 'Ben', color: 'berry' },
  { name: 'Cy', color: 'sun' },
  { name: 'Di', color: 'plum' },
] as const

const names = [
  { name: 'Asha', color: 'sky' },
  { name: 'Ben', color: 'berry' },
  { name: 'Cy', color: 'sun' },
] as const

/** A game where player 0 stands on `position` (and optionally holds a shield). */
function gameAt(position: number, opts: { shield?: boolean; sixes?: number } = {}): GameState {
  const g = createGame([...names])
  g.players[0] = { ...g.players[0], position, shield: opts.shield ?? false }
  g.sixes = opts.sixes ?? 0
  return g
}

/** Tiny board with one of each feature, for rules tests that should not depend on the default layout. */
const tiny: BoardConfig = {
  ladders: [{ from: 5, to: 15 }],
  snakes: [{ from: 30, to: 12 }],
  logs: [{ from: 22, to: 27 }, { from: 38, to: 33 }],
  trees: [8],
}

describe('board', () => {
  it('default board is valid', () => {
    expect(validateBoard(DEFAULT_BOARD)).toEqual([])
  })

  it('rejects broken boards', () => {
    expect(validateBoard({ ...tiny, snakes: [{ from: 10, to: 20 }] })).not.toEqual([])
    expect(validateBoard({ ...tiny, logs: [{ from: 22, to: 35 }] })).not.toEqual([])
    expect(validateBoard({ ...tiny, trees: [5] })).not.toEqual([])
    expect(validateBoard({ ...tiny, ladders: [{ from: 5, to: 8 }] })).not.toEqual([])
  })

  it('numbers squares in a zig-zag from the bottom-left', () => {
    expect(squareCell(1)).toEqual({ col: 0, row: 9 })
    expect(squareCell(10)).toEqual({ col: 9, row: 9 })
    expect(squareCell(11)).toEqual({ col: 9, row: 8 })
    expect(squareCell(20)).toEqual({ col: 0, row: 8 })
    expect(squareCell(21)).toEqual({ col: 0, row: 7 })
    expect(squareCell(100)).toEqual({ col: 0, row: 0 })
  })
})

describe('moving', () => {
  it('starts everyone off the board', () => {
    const g = createGame([...names])
    expect(g.players.every((p) => p.position === 0 && !p.shield)).toBe(true)
    expect(g.current).toBe(0)
  })

  it('needs 2 to 4 players', () => {
    expect(() => createGame([names[0]])).toThrow()
    expect(() => createGame([...names, ...names])).toThrow()
  })

  it('moves by the roll and passes the turn', () => {
    const r = applyRoll(createGame([...names]), 4, tiny)
    expect(r.state.players[0].position).toBe(4)
    expect(r.state.current).toBe(1)
    expect(r.events[0]).toEqual({ type: 'hop', path: [1, 2, 3, 4], bounced: false })
  })

  it('wraps turn order around', () => {
    let g = createGame([...names])
    for (let i = 0; i < 3; i++) g = applyRoll(g, 1, tiny).state
    expect(g.current).toBe(0)
  })

  it('rejects invalid rolls', () => {
    const g = createGame([...names])
    expect(() => applyRoll(g, 0)).toThrow()
    expect(() => applyRoll(g, 7)).toThrow()
    expect(() => applyRoll(g, 2.5)).toThrow()
  })

  it('does not mutate the old state', () => {
    const g = createGame([...names])
    applyRoll(g, 3, tiny)
    expect(g.players[0].position).toBe(0)
  })
})

describe('ladders, snakes, logs', () => {
  it('climbs a ladder', () => {
    const r = applyRoll(gameAt(2), 3, tiny)
    expect(r.state.players[0].position).toBe(15)
    expect(r.events).toContainEqual({ type: 'ladder', from: 5, to: 15 })
  })

  it('slides down a snake', () => {
    const r = applyRoll(gameAt(27), 3, tiny)
    expect(r.state.players[0].position).toBe(12)
    expect(r.events).toContainEqual({ type: 'snake', from: 30, to: 12 })
  })

  it('floats forward on a log', () => {
    const r = applyRoll(gameAt(20), 2, tiny)
    expect(r.state.players[0].position).toBe(27)
    expect(r.events).toContainEqual({ type: 'log', from: 22, to: 27 })
  })

  it('floats backward on a log, staying on the same row', () => {
    const r = applyRoll(gameAt(35), 3, tiny)
    expect(r.state.players[0].position).toBe(33)
  })
})

describe('tree shield', () => {
  it('landing on a tree gives a shield', () => {
    const r = applyRoll(gameAt(6), 2, tiny)
    expect(r.state.players[0].position).toBe(8)
    expect(r.state.players[0].shield).toBe(true)
    expect(r.events).toContainEqual({ type: 'shield-gained', square: 8 })
  })

  it('a shield blocks one snake and is used up', () => {
    const r = applyRoll(gameAt(27, { shield: true }), 3, tiny)
    expect(r.state.players[0].position).toBe(30)
    expect(r.state.players[0].shield).toBe(false)
    expect(r.events).toContainEqual({ type: 'shield-used', square: 30 })
    expect(r.events.some((e) => e.type === 'snake')).toBe(false)

    // Next time the snake bites.
    const again = applyRoll({ ...r.state, current: 0 }, 0 + 1, { ...tiny, snakes: [{ from: 31, to: 12 }] })
    expect(again.state.players[0].position).toBe(12)
  })

  it('a shield does not stop ladders or logs', () => {
    expect(applyRoll(gameAt(2, { shield: true }), 3, tiny).state.players[0].position).toBe(15)
    expect(applyRoll(gameAt(20, { shield: true }), 2, tiny).state.players[0].position).toBe(27)
  })

  it('keeps the shield when landing on another tree', () => {
    const board = { ...tiny, trees: [8, 10] }
    const r = applyRoll(gameAt(8, { shield: true }), 2, board)
    expect(r.state.players[0].shield).toBe(true)
  })
})

describe('reaching 100', () => {
  it('wins on an exact roll', () => {
    const r = applyRoll(gameAt(98), 2, tiny)
    expect(r.state.players[0].position).toBe(100)
    expect(r.state.winner).toBe(0)
    expect(r.events).toContainEqual({ type: 'win' })
  })

  it('bounces back when the roll is too high', () => {
    const r = applyRoll(gameAt(98), 5, tiny)
    expect(r.state.players[0].position).toBe(97)
    expect(r.state.winner).toBeNull()
    expect(r.events[0]).toEqual({ type: 'hop', path: [99, 100, 99, 98, 97], bounced: true })
  })

  it('a bounce can land on a snake', () => {
    // 99 + 6 = 105 -> back to 95, which is a snake head on the default board.
    const r = applyRoll(gameAt(99), 6, DEFAULT_BOARD)
    expect(r.state.players[0].position).toBe(75)
  })

  it('stops the game after a win', () => {
    const won = applyRoll(gameAt(98), 2, tiny).state
    expect(() => applyRoll(won, 1, tiny)).toThrow()
  })
})

describe('sixes', () => {
  it('a 6 gives another turn', () => {
    const r = applyRoll(gameAt(10), 6, tiny)
    expect(r.state.current).toBe(0)
    expect(r.state.sixes).toBe(1)
    expect(r.events).toContainEqual({ type: 'extra-turn' })
  })

  it('the third 6 in a row passes the turn', () => {
    const r = applyRoll(gameAt(10, { sixes: 2 }), 6, tiny)
    expect(r.state.current).toBe(1)
    expect(r.state.sixes).toBe(0)
    expect(r.events.some((e) => e.type === 'extra-turn')).toBe(false)
    expect(r.state.players[0].position).toBe(16) // the move still happens
  })

  it('a non-6 resets the streak', () => {
    const r = applyRoll(gameAt(10, { sixes: 1 }), 3, tiny)
    expect(r.state.sixes).toBe(0)
    expect(r.state.current).toBe(1)
  })

  it('winning with a 6 ends the game instead of giving another turn', () => {
    const r = applyRoll(gameAt(94), 6, tiny)
    expect(r.state.winner).toBe(0)
    expect(r.events.some((e) => e.type === 'extra-turn')).toBe(false)
  })
})

describe('dice', () => {
  it('only produces 1 to 6', () => {
    expect(rollDie(() => 0)).toBe(1)
    expect(rollDie(() => 0.999999)).toBe(6)
    expect(rollDie(() => 1)).toBe(6)
  })
})

describe('full games', () => {
  // Small seeded random generator so the test is repeatable.
  function seeded(seed: number) {
    return () => {
      seed |= 0
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  it('every random game on the default board finishes with a winner and stays in range', () => {
    for (let game = 0; game < 300; game++) {
      const random = seeded(game + 1)
      const count = 2 + (game % 3)
      let state = createGame(fourPlayers.slice(0, count) as unknown as PlayerSetup[])
      let guard = 0
      while (state.winner === null) {
        state = applyRoll(state, rollDie(random)).state
        for (const p of state.players) {
          expect(p.position).toBeGreaterThanOrEqual(0)
          expect(p.position).toBeLessThanOrEqual(100)
        }
        if (++guard > 5000) throw new Error(`game ${game} did not finish`)
      }
      expect(state.players[state.winner].position).toBe(100)
    }
  })
})
