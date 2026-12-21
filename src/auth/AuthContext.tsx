import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { apiFetch } from '../lib/api'
import { auth, firebaseConfigured } from '../lib/firebase'

interface AuthValue {
  user: User | null
  /** True until Firebase has told us whether someone is logged in. */
  loading: boolean
  configured: boolean
  signUp: (email: string, password: string) => Promise<void>
  logIn: (email: string, password: string) => Promise<void>
  logInWithGoogle: () => Promise<void>
  logOut: () => Promise<void>
  /** Re-reads the account from Firebase (to notice a verified email) and refreshes the login token. */
  refreshUser: () => Promise<User | null>
  sendVerificationEmail: () => Promise<void>
  /** True when the email we tried to send right after sign-up could not be sent. */
  signupEmailFailed: boolean
  requestPasswordReset: (email: string) => Promise<void>
  updateName: (name: string) => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(firebaseConfigured)
  // Firebase mutates the same User object on reload, so bump a counter to re-render.
  const [version, setVersion] = useState(0)
  const [signupEmailFailed, setSignupEmailFailed] = useState(false)

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, (u) => {
      setUser(u)
      setLoading(false)
      if (u && !u.emailVerified) {
        // The email may have been verified in another tab or browser since the last visit.
        u.reload()
          .then(() => setVersion((v) => v + 1))
          .catch(() => undefined)
      }
    })
  }, [])

  const refreshUser = useCallback(async () => {
    const u = auth?.currentUser ?? null
    if (!u) return null
    await u.reload()
    await u.getIdToken(true) // pick up the new "email verified" claim for API calls
    setUser(auth?.currentUser ?? null)
    setVersion((v) => v + 1)
    return auth?.currentUser ?? null
  }, [])

  const value = useMemo<AuthValue>(
    () => ({
      user,
      loading,
      configured: firebaseConfigured,
      async signUp(email, password) {
        if (!auth) throw new Error('not configured')
        await createUserWithEmailAndPassword(auth, email.trim(), password)
        // The account exists now. Ask the API to email the verification link. If that fails, the verify
        // page explains and offers "resend", so sign-up itself still counts as done.
        setSignupEmailFailed(false)
        try {
          await apiFetch('/api/auth/send-verification', { method: 'POST' })
        } catch {
          setSignupEmailFailed(true)
        }
      },
      async logIn(email, password) {
        if (!auth) throw new Error('not configured')
        await signInWithEmailAndPassword(auth, email.trim(), password)
      },
      async logInWithGoogle() {
        if (!auth) throw new Error('not configured')
        const provider = new GoogleAuthProvider()
        provider.setCustomParameters({ prompt: 'select_account' })
        await signInWithPopup(auth, provider)
      },
      async logOut() {
        if (auth) await signOut(auth)
      },
      async updateName(name) {
        if (!auth?.currentUser) throw new Error('not logged in')
        await updateProfile(auth.currentUser, { displayName: name })
        setVersion((v) => v + 1)
      },
      refreshUser,
      signupEmailFailed,
      async sendVerificationEmail() {
        await apiFetch('/api/auth/send-verification', { method: 'POST' })
        setSignupEmailFailed(false)
      },
      async requestPasswordReset(email) {
        await apiFetch('/api/auth/password-reset', { method: 'POST', json: { email }, authed: false })
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version: the same User object with new contents
    [user, version, loading, refreshUser, signupEmailFailed],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
