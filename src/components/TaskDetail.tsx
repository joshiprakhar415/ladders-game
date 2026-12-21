import { formatFullDay, istDayMinute, minuteLabel } from '../lib/ist'
import { statusAt, timeNote, type Status } from '../lib/status'
import type { Task } from '../lib/tasksApi'
import Modal from './Modal'
import StatusPicker from './StatusPicker'

const when = (iso: string) => {
  const { day, minute } = istDayMinute(iso)
  return `${formatFullDay(day)}, ${minuteLabel(minute)}`
}

interface Props {
  task: Task
  now: number
  onClose: () => void
  onStatus: (task: Task, status: Status) => void
  onEdit: () => void
  onDelete: () => void
}

export default function TaskDetail({ task, now, onClose, onStatus, onEdit, onDelete }: Props) {
  const status = statusAt(task, now)
  return (
    <Modal title={task.name} onClose={onClose}>
      <p className={`time-note note-${status}`}>{timeNote(task, now)}</p>
      <StatusPicker times={task} value={status} now={now} onPick={(s) => onStatus(task, s)} />
      <dl className="detail">
        <dt>Starts</dt>
        <dd>{when(task.start)}</dd>
        <dt>Ends</dt>
        <dd>{when(task.end)}</dd>
        {task.description && (
          <>
            <dt>Details</dt>
            <dd className="detail-desc">{task.description}</dd>
          </>
        )}
      </dl>
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={onEdit}>Edit</button>
        <button type="button" className="btn btn-danger" onClick={onDelete}>Delete</button>
        <button type="button" className="btn btn-quiet" onClick={onClose}>Close</button>
      </div>
    </Modal>
  )
}
