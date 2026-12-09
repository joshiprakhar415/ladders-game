// Turns Firebase and API error codes into short, friendly messages.

const FIREBASE_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong email or password.',
  'auth/user-not-found': 'Wrong email or password.',
  'auth/invalid-email': 'That email address doesn’t look right.',
  'auth/email-already-in-use': 'An account with this email already exists. Try logging in instead.',
  'auth/weak-password': 'That password is too weak. Use at least 8 characters.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/operation-not-allowed': 'This sign-in method isn’t turned on yet.',
  'auth/popup-blocked': 'Your browser blocked the sign-in window. Allow pop-ups and try again.',
  'auth/account-exists-with-different-credential': 'An account with this email already exists. Log in with your password instead.',
  'auth/unauthorized-domain': 'This website isn’t allowed to sign in yet.',
}

/** Codes that mean "the user changed their mind", not an error worth showing. */
const SILENT = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request'])

const API_MESSAGES: Record<string, string> = {
  email_not_configured: 'We can’t send emails yet. Please try again later.',
  email_failed: 'We couldn’t send the email. Please try again in a moment.',
  too_many_requests: 'Please wait a few minutes before asking again.',
  missing_token: 'Please log in again.',
  token_expired: 'Your session expired. Please log in again.',
  invalid_token: 'Please log in again.',
}

/** Returns null when nothing should be shown. */
export function friendlyAuthError(err: unknown): string | null {
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : ''
  if (SILENT.has(code)) return null
  if (FIREBASE_MESSAGES[code]) return FIREBASE_MESSAGES[code]
  // The API's own text for a failed email includes the reason (e.g. a wrong Gmail App Password).
  if (code === 'email_failed' && err instanceof Error && err.message) return err.message
  if (API_MESSAGES[code]) return API_MESSAGES[code]
  return 'Something went wrong. Please try again.'
}
