export const MIN_PASSWORD_LENGTH = 8

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/

export function validateEmail(value: string): string | null {
  const v = value.trim()
  if (!v) return 'Enter your email address.'
  if (!EMAIL_RE.test(v)) return 'That email address doesn’t look right.'
  return null
}

export function validatePassword(value: string): string | null {
  if (!value) return 'Enter a password.'
  if (value.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  return null
}

export function validateSignUp(email: string, password: string, confirm: string): string | null {
  return validateEmail(email) ?? validatePassword(password) ?? (password !== confirm ? 'The two passwords don’t match.' : null)
}
