import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ApiError, apiFetch } from '../lib/api'

/** Placeholder for the logged-in area. The calendar board arrives in later phases. */
export default function Home() {
  const { user, logOut } = useAuth()
  const navigate = useNavigate()
  const [result, setResult] = useState<string | null>(null)

  async function checkApi() {
    setResult('Checking…')
    try {
      const me = await apiFetch<{ uid: string; email: string }>('/api/me')
      setResult(`The API recognises you: ${me.email}`)
    } catch (e) {
      setResult(e instanceof ApiError ? `The API said no (${e.status}: ${e.code})` : 'Could not reach the API.')
    }
  }

  return (
    <main className="screen">
      <div className="card auth-card">
        <p className="brand">Snakes, Ladders &amp; Logs</p>
        <h1>You’re in!</h1>
        <p className="lead">
          Logged in as <strong>{user?.email}</strong>. Your calendar board will appear here in a later phase.
        </p>
        <button type="button" className="btn btn-block" onClick={() => void checkApi()}>
          Test my login with the API
        </button>
        {result && (
          <p className="notice notice-info" role="status">
            {result}
          </p>
        )}
        <button
          type="button"
          className="btn btn-quiet btn-block"
          onClick={() => void logOut().then(() => navigate('/login', { replace: true }))}
        >
          Log out
        </button>
      </div>
    </main>
  )
}
