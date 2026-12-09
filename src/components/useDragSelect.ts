import { useRef, useState, type PointerEvent } from 'react'

/** Drag across numbered squares (those with data-idx). Works through the tilted 3D view because it asks the
 *  browser which element is under the finger instead of doing its own maths. */
export function useDragSelect(enabled: boolean, onDone: (a: number, b: number) => void) {
  const [range, setRange] = useState<[number, number] | null>(null)
  const start = useRef<number | null>(null)

  const idxAt = (e: PointerEvent): number | null => {
    const el = document.elementFromPoint(e.clientX, e.clientY)
    const v = el?.closest('[data-idx]')?.getAttribute('data-idx')
    return v == null ? null : Number(v)
  }

  return {
    range,
    handlers: enabled
      ? {
          onPointerDown: (e: PointerEvent) => {
            const i = idxAt(e)
            if (i == null) return
            start.current = i
            setRange([i, i])
            e.currentTarget.setPointerCapture?.(e.pointerId)
          },
          onPointerMove: (e: PointerEvent) => {
            if (start.current == null) return
            const i = idxAt(e)
            if (i != null) setRange([start.current, i])
          },
          onPointerUp: (e: PointerEvent) => {
            if (start.current == null) return
            const i = idxAt(e) ?? range?.[1] ?? start.current
            const a = start.current
            start.current = null
            setRange(null)
            onDone(a, i)
          },
          onPointerCancel: () => {
            start.current = null
            setRange(null)
          },
        }
      : {},
  }
}

export const inRange = (range: [number, number] | null, i: number) => !!range && i >= Math.min(...range) && i <= Math.max(...range)
