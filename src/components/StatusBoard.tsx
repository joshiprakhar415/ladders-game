import { useState, type PointerEvent } from 'react'
import { formatDay, rangeLabel } from '../lib/ist'
import { allowedStatuses, STATUS_LABEL, STATUSES, statusAt, timeNote, type Status } from '../lib/status'
import type { Task } from '../lib/tasksApi'
import { StatusIcon } from './icons'
import { pressDrag } from './pressDrag'
import Tick from './Tick'

interface Props {
  tasks: Task[]
  now: number
  only: Status | null
  onOpenTask: (task: Task) => void
  onStatus: (task: Task, status: Status) => void
}

/** A column per status. Drag a card to another column to change its status. */
export default function StatusBoard({ tasks, now, only, onOpenTask, onStatus }: Props) {
  const [drag, setDrag] = useState<{ task: Task; dx: number; dy: number; over: Status | null } | null>(null)

  function press(e: PointerEvent, task: Task) {
    if ((e.target as Element).closest('.tick')) return
    const { clientX, clientY } = e
    let over: Status | null = null
    pressDrag(e, {
      onMove: (x, y) => {
        // The card itself is under the pointer and belongs to its old column, so look for the column by position.
        over = columnAt(x, y)
        setDrag({ task, dx: x - clientX, dy: y - clientY, over })
      },
      onDrop: () => {
        if (over && over !== statusAt(task, now)) onStatus(task, over)
      },
      onEnd: () => setDrag(null),
    })
  }

  return (
    <div className={`columns${only ? ' single' : ''}`}>
      {STATUSES.filter((s) => !only || s === only).map((s) => {
        const list = tasks.filter((t) => statusAt(t, now) === s)
        const can = drag && allowedStatuses(drag.task, now).includes(s)
        return (
          <section
            key={s}
            data-column={s}
            aria-label={STATUS_LABEL[s]}
            className={`column${drag ? (can ? ' can-drop' : ' no-drop') : ''}${drag?.over === s && can ? ' target' : ''}`}
          >
            <h2><span className={`badge s-${s}`}><StatusIcon status={s} /></span>{STATUS_LABEL[s]}<b>{list.length}</b></h2>
            {list.length === 0 && <p className="hint">No tasks</p>}
            <ul>
              {list.map((t) => {
                const lifted = drag?.task.id === t.id
                return (
                  <li
                    key={t.id}
                    className={`task-card edge-${s}${lifted ? ' lifted' : ''}`}
                    style={lifted ? { transform: `translate(${drag.dx}px, ${drag.dy}px) rotate(1.5deg)` } : undefined}
                    onPointerDown={(e) => press(e, t)}
                  >
                    <Tick task={t} onStatus={onStatus} />
                    <button type="button" className="card-open" onClick={() => onOpenTask(t)}>
                      <strong>{t.name}</strong>
                      <span className={`note-${s}`}>{timeNote(t, now)}</span>
                      <span>{t.days.length === 1 && `${formatDay(t.days[0])}, `}{rangeLabel(t.start, t.end)}</span>
                      {t.description && <span className="card-desc">{t.description}</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function columnAt(x: number, y: number): Status | null {
  for (const el of document.querySelectorAll('[data-column]')) {
    const b = el.getBoundingClientRect()
    if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) return el.getAttribute('data-column') as Status
  }
  return null
}
