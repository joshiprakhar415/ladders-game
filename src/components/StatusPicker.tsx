import { STATUS_LABEL, whyNot, type Status } from '../lib/status'
import type { Task } from '../lib/tasksApi'
import { StatusIcon } from './icons'

const ORDER: Status[] = ['pending', 'in_progress', 'completed', 'overdue']

interface Props {
  times: Pick<Task, 'start' | 'end'>
  value: Status
  now: number
  onPick: (s: Status) => void
}

/** All four statuses, with the ones the task's times rule out switched off. */
export default function StatusPicker({ times, value, now, onPick }: Props) {
  return (
    <div className="picker" role="group" aria-label="Status">
      {ORDER.map((s) => {
        const no = whyNot(s, times, now)
        return (
          <button key={s} type="button" className={s === value ? `on s-${s}` : undefined} aria-pressed={s === value} disabled={!!no} title={no ?? undefined} onClick={() => s !== value && onPick(s)}>
            <StatusIcon status={s} />{STATUS_LABEL[s]}
          </button>
        )
      })}
    </div>
  )
}
