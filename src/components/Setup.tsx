import { useState } from 'react'
import { MAX_PLAYERS, MIN_PLAYERS, PLAYER_COLORS, type ColorId, type PlayerSetup } from '../game/engine'

interface Props {
  initial?: PlayerSetup[]
  onStart: (players: PlayerSetup[]) => void
}

const DEFAULT_COLORS: ColorId[] = PLAYER_COLORS.map((c) => c.id)

export default function Setup({ initial, onStart }: Props) {
  const [count, setCount] = useState(initial?.length ?? 2)
  const [names, setNames] = useState<string[]>(() =>
    Array.from({ length: MAX_PLAYERS }, (_, i) => initial?.[i]?.name ?? ''),
  )
  const [colors, setColors] = useState<ColorId[]>(() => {
    const result = [...DEFAULT_COLORS]
    initial?.forEach((p, i) => (result[i] = p.color))
    return result
  })

  function setName(i: number, value: string) {
    setNames((n) => n.map((x, j) => (i === j ? value : x)))
  }

  // Picking a colour another player holds swaps the two, so colours never clash.
  function pickColor(i: number, color: ColorId) {
    setColors((current) => {
      const next = [...current]
      const other = next.indexOf(color)
      if (other !== -1 && other !== i) next[other] = next[i]
      next[i] = color
      return next
    })
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const players = Array.from({ length: count }, (_, i) => ({
      name: names[i].trim() || `Player ${i + 1}`,
      color: colors[i],
    }))
    onStart(players)
  }

  return (
    <form className="card setup" onSubmit={submit}>
      <h1>Snakes, Ladders &amp; Logs</h1>
      <p className="lead">Race to square 100. Pass the device around and take turns.</p>

      <fieldset className="count">
        <legend>How many players?</legend>
        {Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, k) => k + MIN_PLAYERS).map((n) => (
          <label key={n} className={n === count ? 'chip chip-on' : 'chip'}>
            <input type="radio" name="count" value={n} checked={n === count} onChange={() => setCount(n)} />
            {n}
          </label>
        ))}
      </fieldset>

      {Array.from({ length: count }, (_, i) => (
        <div className="player-row" key={i}>
          <label className="name-field">
            <span>Player {i + 1}</span>
            <input
              type="text"
              value={names[i]}
              maxLength={16}
              placeholder={`Player ${i + 1}`}
              onChange={(e) => setName(i, e.target.value)}
            />
          </label>
          <div className="swatches" role="radiogroup" aria-label={`Colour for player ${i + 1}`}>
            {PLAYER_COLORS.map((c) => (
              <button
                type="button"
                key={c.id}
                role="radio"
                aria-checked={colors[i] === c.id}
                aria-label={c.label}
                title={c.label}
                className={colors[i] === c.id ? 'swatch swatch-on' : 'swatch'}
                style={{ background: c.hex }}
                onClick={() => pickColor(i, c.id)}
              />
            ))}
          </div>
        </div>
      ))}

      <button type="submit" className="btn btn-primary">
        Start game
      </button>

      <details className="rules">
        <summary>How to play</summary>
        <ul>
          <li>Roll the die and move that many squares. Everyone starts off the board.</li>
          <li>🪜 Land at the bottom of a ladder to climb to the top.</li>
          <li>🐍 Land on a snake&rsquo;s head and you slide down to its tail.</li>
          <li>🌳 Land on a tree to get a shield: the next snake you hit can&rsquo;t bite.</li>
          <li>🪵 Land on a log and it floats you along the row to its other end.</li>
          <li>You must land exactly on 100. Roll too high and you bounce back.</li>
          <li>Roll a 6 to go again (up to three 6s in a row).</li>
        </ul>
      </details>
    </form>
  )
}
