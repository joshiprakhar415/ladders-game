import type { Segment } from '../lib/board'
import { describeTask, statusAt } from '../lib/status'
import type { Task } from '../lib/tasksApi'
import { StatusIcon } from './icons'

interface Props {
  segment: Segment
  row: number
  now: number
  dim?: boolean
  onOpen: (t: Task) => void
}

/** A task as a named bar across the days it covers. A flat end means it carries on past this row. */
export default function TaskBar({ segment: s, row, now, dim, onOpen }: Props) {
  const status = statusAt(s.task, now)
  return (
    <button
      type="button"
      data-task={s.task.id}
      className={`bar s-${status}${s.contBefore ? ' cont-before' : ''}${s.contAfter ? ' cont-after' : ''}${dim ? ' dim' : ''}`}
      style={{ gridColumn: `${s.from + 1} / ${s.to + 2}`, gridRow: row }}
      title={describeTask(s.task, now)}
      aria-label={describeTask(s.task, now)}
      onClick={() => onOpen(s.task)}
    >
      <StatusIcon status={status} size={14} />
      <span>{s.task.name}</span>
    </button>
  )
}
