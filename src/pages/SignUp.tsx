import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { friendlyAuthError } from '../auth/errors'
import { MIN_PASSWORD_LENGTH, validateSignUp } from '../auth/validate'
import { AuthLayout, Field, GoogleButton, Notice } from '../components/AuthLayout'

export default function SignUp() {
  const { signUp, logInWithGoogle } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const problem = validateSignUp(email, password, confirm)
    if (problem) return setError(problem)
    setError(null)
    setBusy(true)
    try {
      // On success the router sends the new user to the "check your email" page by itself.
      await signUp(email, password)
    } catch (err) {
      setError(friendlyAuthError(err))
      setBusy(false)
    }
  }

  async function google() {
    setError(null)
    setBusy(true)
    try {
      await logInWithGoogle()
      navigate('/', { replace: true })
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Sign up with your email, then confirm it from the message we send you."
      footer={
        <>
          Already have an account? <Link to="/login">Log in</Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate>
        <Field label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" disabled={busy} autoFocus />
        <Field
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          disabled={busy}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        />
        <Field label="Confirm password" type="password" value={confirm} onChange={setConfirm} autoComplete="new-password" disabled={busy} />
        {error && <Notice kind="error">{error}</Notice>}
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <div className="or" aria-hidden="true">
        <span>or</span>
      </div>
      <GoogleButton onClick={() => void google()} disabled={busy} />
    </AuthLayout>
  )
}
