import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'

function Loading() {
  return (
    <div className="center-note" role="status">
      Loading…
    </div>
  )
}

/** Pages that need a logged-in user with a verified email. */
export function RequireVerified({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (!user.emailVerified) return <Navigate to="/verify" replace />
  return <>{children}</>
}

/** The email-verification page: needs a logged-in user, verified or not. */
export function RequireSignedIn({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace />
  return <>{children}</>
}

/** Login, sign-up and forgot-password: send logged-in users where they belong. */
export function PublicOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <Loading />
  if (user) return <Navigate to={user.emailVerified ? '/' : '/verify'} replace />
  return <>{children}</>
}
