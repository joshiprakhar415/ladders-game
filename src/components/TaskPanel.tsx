import { dayLabel, rangeLabel } from '../lib/ist'
import { STATUS_LABEL, statusAt, timeNote, type Status } from '../lib/status'
import type { Task } from '../lib/tasksApi'
import { StatusIcon } from './icons'
import Tick from './Tick'

interface Props {
  day: string
  isToday: boolean
  tasks: Task[]
  /** Unfinished tasks from any other day whose end has passed. */
  overdue: Task[]
  now: number
  onOpenTask: (task: Task) => void
  onStatus: (task: Task, status: Status) => void
}

/** One day at a glance, then everything that slipped, however long ago. */
export default function TaskPanel({ day, isToday, tasks, overdue, now, onOpenTask, onStatus }: Props) {
  const rows = (list: Task[]) => (
    <ul>
      {list.map((t) => {
        const s = statusAt(t, now)
        return (
          <li key={t.id} className={`row edge-${s}`}>
            <Tick task={t} onStatus={onStatus} />
            <button type="button" className="row-open" onClick={() => onOpenTask(t)}>
              <strong>{t.name}</strong>
              <span className={`note-${s}`} title={STATUS_LABEL[s]}><StatusIcon status={s} size={13} />{timeNote(t, now)}</span>
              <span>{rangeLabel(t.start, t.end)}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )

  return (
    <section className="panel" aria-label="Task list">
      <h2>{isToday ? 'Today' : dayLabel(day).replace(/^(\w{3})\w*, (\d+ \w+).*$/, '$1, $2')}</h2>
      {tasks.length ? rows(tasks) : <p className="hint">Nothing planned.</p>}
      {overdue.length > 0 && (
        <>
          <h2 className="late">Overdue from other days <b>{overdue.length}</b></h2>
          {rows(overdue)}
        </>
      )}
    </section>
  )
}
