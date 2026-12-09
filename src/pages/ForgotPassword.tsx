import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { friendlyAuthError } from '../auth/errors'
import { validateEmail } from '../auth/validate'
import { AuthLayout, Field, Notice } from '../components/AuthLayout'

export default function ForgotPassword() {
  const { requestPasswordReset } = useAuth()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const problem = validateEmail(email)
    if (problem) return setError(problem)
    setError(null)
    setBusy(true)
    try {
      await requestPasswordReset(email.trim())
      setDone(true)
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="Enter your email and we’ll send you a link to choose a new one."
      footer={<Link to="/login">Back to log in</Link>}
    >
      {done ? (
        <>
          <Notice kind="success">If an account exists for {email.trim()}, a reset link is on its way. It can take a minute, so check your spam folder too.</Notice>
          <button type="button" className="btn btn-block" onClick={() => setDone(false)}>
            Use a different email
          </button>
        </>
      ) : (
        <form onSubmit={submit} noValidate>
          <Field label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" disabled={busy} autoFocus />
          {error && <Notice kind="error">{error}</Notice>}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Sending…' : 'Send reset link'}
          </button>
        </form>
      )}
    </AuthLayout>
  )
}
