import type { PointerEvent as ReactPointerEvent } from 'react'

export interface Gesture {
  onMove: (x: number, y: number) => void
  onDrop: (x: number, y: number) => void
  /** Always called last, after a drop, Esc or an interruption: clear any preview here. */
  onEnd: () => void
}

const MOUSE_SLOP = 5
const TOUCH_SLOP = 10
const HOLD_MS = 350

/** Watches one press. A mouse starts dragging after a few pixels; a finger has to hold still first, so scrolling and
 *  swiping keep working. A press that never becomes a drag is left alone and arrives as a normal click. */
export function pressDrag(e: ReactPointerEvent, g: Gesture) {
  if (e.button !== 0 || !e.isPrimary) return
  const { pointerId, clientX: x0, clientY: y0 } = e
  const touch = e.pointerType === 'touch'
  let active = false

  const begin = () => {
    active = true
    document.documentElement.classList.add('dragging')
    g.onMove(x0, y0)
  }
  const hold = touch ? setTimeout(begin, HOLD_MS) : undefined

  const stop = () => {
    clearTimeout(hold)
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', cancel)
    window.removeEventListener('keydown', esc, true)
    window.removeEventListener('touchmove', noScroll)
    document.documentElement.classList.remove('dragging')
    if (active) g.onEnd()
    active = false
  }
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    if (!active) {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) <= (touch ? TOUCH_SLOP : MOUSE_SLOP)) return
      if (touch) return stop() // a scroll or a swipe, not a hold
      begin()
    }
    g.onMove(ev.clientX, ev.clientY)
  }
  const up = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    if (active) {
      swallowClick()
      g.onDrop(ev.clientX, ev.clientY)
    }
    stop()
  }
  const cancel = (ev: PointerEvent) => {
    if (ev.pointerId === pointerId) stop()
  }
  const esc = (ev: KeyboardEvent) => {
    if (ev.key !== 'Escape' || !active) return
    ev.preventDefault()
    window.addEventListener('pointerup', swallowClick, { once: true })
    stop()
  }
  const noScroll = (ev: TouchEvent) => {
    if (active && ev.cancelable) ev.preventDefault()
  }

  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', cancel)
  window.addEventListener('keydown', esc, true)
  window.addEventListener('touchmove', noScroll, { passive: false })
}

/** The browser sends a click after a drag ends; it must not open whatever is under the pointer. */
function swallowClick() {
  const block = (ev: MouseEvent) => {
    ev.stopPropagation()
    ev.preventDefault()
  }
  window.addEventListener('click', block, { capture: true, once: true })
  setTimeout(() => window.removeEventListener('click', block, true), 50)
}

/** The value of a data attribute on whatever is under the pointer, looking through anything drawn on top. */
export function dataAt(x: number, y: number, name: string): string | null {
  for (const el of document.elementsFromPoint(x, y)) {
    const v = el.closest(`[data-${name}]`)?.getAttribute(`data-${name}`)
    if (v) return v
  }
  return null
}
