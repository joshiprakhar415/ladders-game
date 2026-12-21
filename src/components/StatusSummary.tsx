import { countByStatus, STATUS_LABEL, STATUSES, type Status } from '../lib/status'
import type { Task } from '../lib/tasksApi'
import { StatusIcon } from './icons'

interface Props {
  tasks: Task[]
  now: number
  only: Status | null
  onOnly: (s: Status | null) => void
}

/** The overview: how many tasks stand where. It is also the colour key, and pressing one shows only those tasks. */
export default function StatusSummary({ tasks, now, only, onOnly }: Props) {
  const counts = countByStatus(tasks, now)
  return (
    <div className="summary" role="group" aria-label="Tasks by status. Press one to show only those.">
      {STATUSES.map((s) => (
        <button key={s} type="button" aria-pressed={only === s} className={only === s ? 'on' : only ? 'off' : undefined} onClick={() => onOnly(only === s ? null : s)}>
          <span className={`badge s-${s}`}><StatusIcon status={s} size={20} /></span>
          <b>{counts[s]}</b>
          <span className="summary-label">{STATUS_LABEL[s]}</span>
        </button>
      ))}
    </div>
  )
}
