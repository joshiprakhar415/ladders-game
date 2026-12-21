import { undoDelete, usePendingDeletes } from '../lib/taskStore'

interface Props {
  /** The latest message, with a way back when there is one. */
  note: { text: string; undo?: () => void } | null
  onDone: () => void
}

/** Messages at the bottom: the last change, and "Deleted" for each task waiting out its 5-second window. */
export default function UndoToasts({ note, onDone }: Props) {
  const pending = usePendingDeletes()
  return (
    <div className="toasts" role="status" aria-live="polite">
      {note && (
        <div className="toast">
          <span>{note.text}</span>
          {note.undo && <button type="button" onClick={() => { onDone(); note.undo?.() }}>Undo</button>}
        </div>
      )}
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
