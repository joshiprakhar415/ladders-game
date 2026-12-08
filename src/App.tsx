import { useEffect, useState } from 'react'
import { firebaseConfigured } from './lib/firebase'

type Health = { status: string; firebase: string; version: string }

export default function App() {
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setHealth)
      .catch((e: Error) => setError(e.message))
  }, [])

  return (
    <main className="placeholder">
      <h1>Snakes, Ladders &amp; Logs</h1>
      <p className="tagline">Coming soon.</p>
      <ul className="status">
        <li>
          API:{' '}
          {health ? <strong className="ok">{health.status}</strong> : error ? <strong className="bad">{error}</strong> : '…'}
        </li>
        <li>
          Firebase (server):{' '}
          <strong className={health?.firebase === 'connected' ? 'ok' : 'bad'}>{health?.firebase ?? '…'}</strong>
        </li>
        <li>
          Firebase (client):{' '}
          <strong className={firebaseConfigured ? 'ok' : 'bad'}>{firebaseConfigured ? 'configured' : 'not configured'}</strong>
        </li>
      </ul>
    </main>
  )
}
