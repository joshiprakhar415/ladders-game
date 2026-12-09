import { undoDelete, usePendingDeletes } from '../lib/taskStore'

/** "Deleted. Undo" for each task waiting out its 5-second window. */
export default function UndoToasts() {
  const pending = usePendingDeletes()
  if (pending.length === 0) return null
  return (
    <div className="toasts" role="status" aria-live="polite">
      {pending.map((t) => (
        <div className="toast" key={t.id}>
          <span>Deleted “{t.name}”</span>
          <button type="button" onClick={() => undoDelete(t.id)}>Undo</button>
          <i className="toast-bar" aria-hidden="true" />
        </div>
      ))}
    </div>
  )
}
