// Settings that belong to this browser: the theme and how dates are written.

import { useSyncExternalStore } from 'react'
import { DEFAULT_FORMAT, MONTHS, ORDERS, PLACES, SEPARATORS, WEEKDAYS, YEARS, type DateFormat } from './dateFormat'

export const THEMES = ['light', 'dark', 'system'] as const
export type Theme = (typeof THEMES)[number]
export interface Prefs {
  theme: Theme
  date: DateFormat
}

const KEY = 'prefs:v1' // index.html reads this too, to set the theme before the first paint

const oneOf = <T,>(options: readonly T[], value: unknown, fallback: T): T => (options.includes(value as T) ? (value as T) : fallback)

/** Reads saved settings. Anything missing or damaged falls back to the default. */
export function parsePrefs(raw: string | null): Prefs {
  let saved: { theme?: unknown; date?: Partial<Record<keyof DateFormat, unknown>> } = {}
  try {
    saved = (JSON.parse(raw ?? '{}') as typeof saved | null) ?? {}
  } catch {
    /* damaged: use the defaults */
  }
  const d = saved.date ?? {}
  return {
    theme: oneOf(THEMES, saved.theme, 'light'),
    date: {
      order: oneOf(ORDERS, d.order, DEFAULT_FORMAT.order),
      month: oneOf(MONTHS, d.month, DEFAULT_FORMAT.month),
      year: oneOf(YEARS, d.year, DEFAULT_FORMAT.year),
      sep: oneOf(SEPARATORS, d.sep, DEFAULT_FORMAT.sep),
      weekday: oneOf(WEEKDAYS, d.weekday, DEFAULT_FORMAT.weekday),
      place: oneOf(PLACES, d.place, DEFAULT_FORMAT.place),
    },
  }
}

function read(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null // storage blocked, or running in a test
  }
}

let prefs = parsePrefs(read())
const listeners = new Set<() => void>()

export const getPrefs = () => prefs

function apply(next: Prefs) {
  prefs = next
  applyTheme()
  listeners.forEach((l) => l())
}

export function setPrefs(changes: Partial<Prefs>) {
  const next = { ...prefs, ...changes }
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* storage blocked: it still applies until the page is closed */
  }
  apply(next)
}

export const usePrefs = () =>
  useSyncExternalStore((l) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, getPrefs)

function applyTheme() {
  if (typeof document === 'undefined') return
  const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

if (typeof window !== 'undefined') {
  applyTheme()
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme)
  // Changed in another tab.
  addEventListener('storage', (e) => e.key === KEY && apply(parsePrefs(e.newValue)))
}
