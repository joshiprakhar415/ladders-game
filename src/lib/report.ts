import { auth } from './firebase'
import { apiFetch } from './api'

let sent = 0

/** Best-effort crash report to the API log. Never throws, and sends at most 5 per page load. */
export function reportError(error: unknown, where = location.pathname) {
  if (!auth?.currentUser || sent >= 5) return
  sent++
  const e = error instanceof Error ? error : new Error(String(error))
  void apiFetch('/api/client-errors', { method: 'POST', json: { message: e.message.slice(0, 300), where: where.slice(0, 200), stack: (e.stack ?? '').slice(0, 1500) } }).catch(() => undefined)
}

export function installGlobalErrorLogging() {
  window.addEventListener('error', (ev) => reportError(ev.error ?? ev.message))
  window.addEventListener('unhandledrejection', (ev) => reportError(ev.reason))
}
