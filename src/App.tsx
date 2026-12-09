import { useState } from 'react'
import Game from './components/Game'
import Setup from './components/Setup'
import type { PlayerSetup } from './game/engine'

export default function App() {
  const [setups, setSetups] = useState<PlayerSetup[] | null>(null)
  const [lastSetups, setLastSetups] = useState<PlayerSetup[] | undefined>(undefined)
  // Changing the key restarts the game with a fresh state.
  const [round, setRound] = useState(0)

  if (!setups) {
    return (
      <main className="screen">
        <Setup
          initial={lastSetups}
          onStart={(players) => {
            setSetups(players)
            setLastSetups(players)
            setRound((r) => r + 1)
          }}
        />
      </main>
    )
  }

  return (
    <main className="screen screen-game">
      <Game
        key={round}
        setups={setups}
        onPlayAgain={() => setRound((r) => r + 1)}
        onNewGame={() => setSetups(null)}
      />
    </main>
  )
}
