import { useEffect, useRef, type ReactNode } from 'react'

/** A native <dialog>: the browser handles focus trapping, Esc and the backdrop. */
export default function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-label={title}
      // Ignore a late "close" event for a window that is open again (React remounts everything once in dev).
      onClose={() => ref.current && !ref.current.open && onClose()}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="modal-body">
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  )
}
