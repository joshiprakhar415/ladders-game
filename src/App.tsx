import type { ReactElement } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { PublicOnly, RequireSignedIn, RequireVerified } from './auth/guards'
import ForgotPassword from './pages/ForgotPassword'
import BoardPage from './pages/BoardPage'
import ErrorBoundary from './components/ErrorBoundary'
import Login from './pages/Login'
import Settings from './pages/Settings'
import SignUp from './pages/SignUp'
import VerifyEmail from './pages/VerifyEmail'

function NotConfigured() {
  return (
    <main className="screen">
      <div className="card auth-card">
        <h1>Setup needed</h1>
        <p className="lead">The Firebase web settings are missing. Add the VITE_FIREBASE_* values (see .env.example) and rebuild.</p>
      </div>
    </main>
  )
}

/** The four views and the settings, mounted at `base`. */
function boardRoutes(base: string, wrap: (page: ReactElement) => ReactElement) {
  return (
    <Route path={base || '/'}>
      <Route index element={wrap(<BoardPage view="month" base={base} />)} />
      <Route path="week/:day" element={wrap(<BoardPage view="week" base={base} />)} />
      <Route path="day/:day" element={wrap(<BoardPage view="day" base={base} />)} />
      <Route path="list" element={wrap(<BoardPage view="list" base={base} />)} />
      <Route path="settings" element={wrap(<Settings base={base} />)} />
    </Route>
  )
}

function AppRoutes() {
  const { configured } = useAuth()
  if (!configured) return <NotConfigured />
  return (
    <Routes>
      {boardRoutes('', (page) => <RequireVerified>{page}</RequireVerified>)}
      {/* No login: talks to `npm run demo:api`. Only in `npm run dev`, never in the deployed build. */}
      {import.meta.env.DEV && boardRoutes('/demo', (page) => page)}
      <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
      <Route path="/signup" element={<PublicOnly><SignUp /></PublicOnly>} />
      <Route path="/forgot-password" element={<PublicOnly><ForgotPassword /></PublicOnly>} />
      <Route path="/verify" element={<RequireSignedIn><VerifyEmail /></RequireSignedIn>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ErrorBoundary>
          <AppRoutes />
        </ErrorBoundary>
      </AuthProvider>
    </BrowserRouter>
  )
}
