import type { ObjectKind } from '../lib/tasksApi'

export const KIND_LABEL: Record<ObjectKind, string> = { tree: 'Tree', snake: 'Snake', ladder: 'Ladder', log: 'Log' }
export const KIND_ICON: Record<ObjectKind, string> = { tree: '🌳', snake: '🐍', ladder: '🪜', log: '🪵' }
/** Colours chosen to pass contrast on the cream board; the shapes differ too, so colour is never the only clue. */
export const KIND_COLOR: Record<ObjectKind, string> = { tree: '#2f7d32', snake: '#16806a', ladder: '#b4691b', log: '#7a4a22' }

