import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { friendlyAuthError } from '../auth/errors'
import { AuthLayout, Notice } from '../components/AuthLayout'

const RESEND_WAIT_SECONDS = 60

export default function VerifyEmail() {
  const { user, refreshUser, sendVerificationEmail, signupEmailFailed, logOut } = useAuth()
  const navigate = useNavigate()
  const [info, setInfo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState(RESEND_WAIT_SECONDS)

  // If the email sent at sign-up failed, let the user retry straight away.
  const waitLeft = signupEmailFailed ? 0 : wait

  // Count down before another email can be requested.
  useEffect(() => {
    if (waitLeft <= 0) return
    const t = setTimeout(() => setWait(waitLeft - 1), 1000)
    return () => clearTimeout(t)
  }, [waitLeft])

  const check = useCallback(
    async (announce: boolean) => {
      try {
        const fresh = await refreshUser()
        if (fresh?.emailVerified) {
          navigate('/', { replace: true })
        } else if (announce) {
          setError(null)
          setInfo('Not verified yet. Open the link in the email we sent, then come back here.')
        }
      } catch (e) {
        if (announce) setError(friendlyAuthError(e))
      }
    },
    [refreshUser, navigate],
  )

  // Notice verification done in another tab or on another device as soon as the user comes back.
  useEffect(() => {
    const onFocus = () => void check(false)
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    const first = setTimeout(onFocus, 0)
    return () => {
      clearTimeout(first)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [check])

  async function resend() {
    setError(null)
    setInfo(null)
    setBusy(true)
    try {
      await sendVerificationEmail()
      setInfo('Email sent. It can take a minute to arrive.')
      setWait(RESEND_WAIT_SECONDS)
    } catch (e) {
      setError(friendlyAuthError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title="Check your email"
      subtitle={`We sent a verification link to ${user?.email ?? 'your email address'}. Open it to activate your account.`}
    >
      {signupEmailFailed && !error && !info && <Notice kind="error">We couldn’t send the email just now. Tap “Resend email” to try again.</Notice>}
      {!signupEmailFailed && !info && !error && <Notice kind="info">Can’t find it? Look in your spam or promotions folder.</Notice>}
      {info && <Notice kind="info">{info}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      <button type="button" className="btn btn-primary btn-block" onClick={() => void check(true)} disabled={busy}>
        I’ve verified my email
      </button>
      <button type="button" className="btn btn-block" onClick={() => void resend()} disabled={busy || waitLeft > 0}>
        {waitLeft > 0 ? `Resend email (${waitLeft}s)` : 'Resend email'}
      </button>
      <p className="auth-footer">
        Wrong address?{' '}
        <button type="button" className="link-btn" onClick={() => void logOut().then(() => navigate('/signup', { replace: true }))}>
          Start over
        </button>
      </p>
    </AuthLayout>
  )
}
