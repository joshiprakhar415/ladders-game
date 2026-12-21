import type { Status } from '../lib/status'
import type { Task } from '../lib/tasksApi'

/** One click to finish a task, one more to reopen it. */
export default function Tick({ task, onStatus }: { task: Task; onStatus: (task: Task, status: Status) => void }) {
  const done = task.status === 'completed'
  return (
    <button
      type="button"
      className="tick"
      aria-pressed={done}
      aria-label={`${task.name}: completed`}
      title={done ? 'Reopen' : 'Mark as completed'}
      onClick={() => onStatus(task, done ? 'pending' : 'completed')}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 13l5 5L19 7" />
      </svg>
    </button>
  )
}
