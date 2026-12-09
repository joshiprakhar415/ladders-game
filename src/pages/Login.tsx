import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { friendlyAuthError } from '../auth/errors'
import { validateEmail } from '../auth/validate'
import { AuthLayout, Field, GoogleButton, Notice } from '../components/AuthLayout'

export default function Login() {
  const { logIn, logInWithGoogle } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<void>) {
    setError(null)
    setBusy(true)
    try {
      await action()
      navigate(from, { replace: true })
    } catch (e) {
      setError(friendlyAuthError(e))
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const problem = validateEmail(email) ?? (password ? null : 'Enter your password.')
    if (problem) return setError(problem)
    void run(() => logIn(email, password))
  }

  return (
    <AuthLayout
      title="Log in"
      subtitle="Welcome back."
      footer={
        <>
          New here? <Link to="/signup">Create an account</Link>
        </>
      }
    >
      {params.get('verified') && <Notice kind="success">Thanks! Your email is verified. Log in to continue.</Notice>}
      {params.get('reset') && <Notice kind="success">Your password was changed. Log in with the new one.</Notice>}
      <form onSubmit={submit} noValidate>
        <Field label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" disabled={busy} autoFocus />
        <Field label="Password" type="password" value={password} onChange={setPassword} autoComplete="current-password" disabled={busy} />
        {error && <Notice kind="error">{error}</Notice>}
        <p className="forgot">
          <Link to="/forgot-password">Forgot your password?</Link>
        </p>
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>
      <div className="or" aria-hidden="true">
        <span>or</span>
      </div>
      <GoogleButton onClick={() => void run(logInWithGoogle)} disabled={busy} />
    </AuthLayout>
  )
}
