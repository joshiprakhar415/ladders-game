import { formatIst } from '../lib/ist'
import type { Task } from '../lib/tasksApi'
import Modal from './Modal'
import { KIND_ICON, KIND_LABEL } from './kinds'

export default function TaskDetail({ task, onClose, onDelete }: { task: Task; onClose: () => void; onDelete: () => void }) {
  return (
    <Modal title={`${KIND_ICON[task.type]} ${task.name}`} onClose={onClose}>
      <dl className="detail">
        <dt>Type</dt>
        <dd>{KIND_LABEL[task.type]} ({task.dayCount} {task.dayCount === 1 ? 'day' : 'days'})</dd>
        <dt>Starts</dt>
        <dd>{formatIst(task.start)} IST</dd>
        <dt>Ends</dt>
        <dd>{formatIst(task.end)} IST</dd>
      </dl>
      <div className="actions">
        <button type="button" className="btn btn-danger" onClick={onDelete}>Delete</button>
        <button type="button" className="btn btn-quiet" onClick={onClose}>Close</button>
      </div>
    </Modal>
  )
}
