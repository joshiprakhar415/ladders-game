import { describe, expect, it } from 'vitest'
import { friendlyAuthError } from './errors'
import { validateEmail, validatePassword, validateSignUp } from './validate'

describe('validateEmail', () => {
  it('accepts normal addresses, ignoring spaces around them', () => {
    expect(validateEmail(' a@example.com ')).toBeNull()
    expect(validateEmail('first.last+tag@sub.example.co.in')).toBeNull()
  })
  it('rejects empty and malformed addresses', () => {
    expect(validateEmail('')).not.toBeNull()
    expect(validateEmail('   ')).not.toBeNull()
    expect(validateEmail('plain')).not.toBeNull()
    expect(validateEmail('a@b')).not.toBeNull()
    expect(validateEmail('a b@example.com')).not.toBeNull()
  })
})

describe('validatePassword', () => {
  it('needs at least 8 characters', () => {
    expect(validatePassword('1234567')).not.toBeNull()
    expect(validatePassword('12345678')).toBeNull()
    expect(validatePassword('')).not.toBeNull()
  })
})

describe('validateSignUp', () => {
  it('reports the first problem', () => {
    expect(validateSignUp('bad', 'longenough', 'longenough')).toMatch(/email/i)
    expect(validateSignUp('a@example.com', 'short', 'short')).toMatch(/8 characters/)
    expect(validateSignUp('a@example.com', 'longenough', 'different1')).toMatch(/match/)
    expect(validateSignUp('a@example.com', 'longenough', 'longenough')).toBeNull()
  })
})

describe('friendlyAuthError', () => {
  it('gives the same message for wrong password and unknown user, so accounts are not revealed', () => {
    expect(friendlyAuthError({ code: 'auth/wrong-password' })).toBe(friendlyAuthError({ code: 'auth/user-not-found' }))
    expect(friendlyAuthError({ code: 'auth/invalid-credential' })).toBe(friendlyAuthError({ code: 'auth/user-not-found' }))
  })
  it('stays quiet when the user closes the Google window', () => {
    expect(friendlyAuthError({ code: 'auth/popup-closed-by-user' })).toBeNull()
  })
  it('understands API error codes', () => {
    expect(friendlyAuthError({ code: 'email_not_configured' })).toMatch(/emails/)
  })
  it('falls back to a generic message and never leaks raw errors', () => {
    expect(friendlyAuthError(new Error('INTERNAL boom'))).toBe('Something went wrong. Please try again.')
    expect(friendlyAuthError(undefined)).toBe('Something went wrong. Please try again.')
  })
})
