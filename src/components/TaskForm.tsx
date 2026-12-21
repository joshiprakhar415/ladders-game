import { useState, type FormEvent } from 'react'
import { ApiError } from '../lib/api'
import { formatIst, istInputToIso, isoToInput } from '../lib/ist'
import { statusAt, toStored } from '../lib/status'
import { isPendingDelete, putTask } from '../lib/taskStore'
import { createTask, updateTask, type StoredStatus, type Task } from '../lib/tasksApi'
import Modal from './Modal'
import StatusPicker from './StatusPicker'

interface Props {
  /** The task being edited, or null to add one. */
  task: Task | null
  /** Times to start with when adding (datetime-local values, IST). */
  initial: { start: string; end: string }
  now: number
  onClose: () => void
  onSaved: (task: Task) => void
}

function message(e: unknown) {
  if (e instanceof ApiError) return e.status === 0 ? 'You seem to be offline. Check your connection and try again.' : e.message
  return 'Something went wrong. Please try again.'
}

/** Add or edit a task. Name, start and end are required; the description is optional. */
export default function TaskForm({ task, initial, now, onClose, onSaved }: Props) {
  const [name, setName] = useState(task?.name ?? '')
  const [description, setDescription] = useState(task?.description ?? '')
  const [start, setStart] = useState(task ? isoToInput(task.start) : initial.start)
  const [end, setEnd] = useState(task ? isoToInput(task.end) : initial.end)
  const [status, setStatus] = useState<StoredStatus>(task?.status ?? 'pending')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [clashes, setClashes] = useState<Task[] | null>(null)

  const s = istInputToIso(start)
  const e = istInputToIso(end)
  const backwards = !!s && !!e && e <= s
  const times = s && e && !backwards ? { start: s, end: e } : null

  /** Moving the start keeps the length, so the end rarely has to be fixed by hand. */
  function changeStart(value: string) {
    const next = istInputToIso(value)
    if (next && times) setEnd(isoToInput(new Date(Date.parse(next) + Date.parse(times.end) - Date.parse(times.start)).toISOString()))
    setStart(value)
    setClashes(null)
  }

  async function save(confirm: boolean) {
    if (!times) return setError('Pick a start and an end time.')
    setBusy(true)
    setError(null)
    const fields = { name, description, status, ...times }
    const send = (sure: boolean) => (task ? updateTask(task.id, fields, sure) : createTask(fields, sure))
    try {
      let r = await send(confirm)
      if (!r.saved) {
        // Tasks you just deleted (still in the undo window) are not real clashes.
        const real = r.overlaps.filter((c) => !isPendingDelete(c.id))
        if (real.length) return setClashes(real)
        r = await send(true)
        if (!r.saved) return
      }
      putTask(r.task)
      onSaved(r.task)
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  function submit(ev: FormEvent) {
    ev.preventDefault()
    setClashes(null)
    void save(false)
  }

  return (
    <Modal title={task ? 'Edit task' : 'Add a task'} onClose={onClose}>
      <form onSubmit={submit} className="task-form">
        <div className="field">
          <label htmlFor="f-name">Name</label>
          <div className="field-box">
            <input id="f-name" value={name} maxLength={100} autoFocus autoComplete="off" onChange={(x) => setName(x.target.value)} required />
          </div>
        </div>
        <div className="row2">
          <div className="field">
            <label htmlFor="f-start">Starts</label>
            <div className="field-box">
              <input id="f-start" type="datetime-local" value={start} onChange={(x) => changeStart(x.target.value)} required />
            </div>
          </div>
          <div className="field">
            <label htmlFor="f-end">Ends</label>
            <div className="field-box">
              <input id="f-end" type="datetime-local" value={end} onChange={(x) => { setEnd(x.target.value); setClashes(null) }} required />
            </div>
          </div>
        </div>
        {backwards && <p className="notice notice-error" role="alert">The end must be after the start.</p>}
        <div className="field">
          <label htmlFor="f-desc">Description <small>(optional)</small></label>
          <div className="field-box">
            <textarea id="f-desc" value={description} maxLength={1000} rows={2} onChange={(x) => setDescription(x.target.value)} />
          </div>
        </div>
        {times && (
          <div className="field">
            <span className="label">Status</span>
            <StatusPicker times={times} value={statusAt({ status, ...times }, now)} now={now} onPick={(p) => setStatus(toStored(p, times, now))} />
            <p className="hint">Updates by itself: In progress at the start time, Overdue if the end passes first.</p>
          </div>
        )}
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        {clashes ? (
          <div className="notice notice-info" role="alert">
            <p><strong>You already have something at this time:</strong></p>
            <ul>
              {clashes.map((c) => (
                <li key={c.id}>{c.name} ({formatIst(c.start)} – {formatIst(c.end)})</li>
              ))}
            </ul>
            <div className="actions">
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save(true)}>Save anyway</button>
              <button type="button" className="btn btn-quiet" onClick={() => setClashes(null)}>Change times</button>
            </div>
          </div>
        ) : (
          <div className="actions">
            <button type="submit" className="btn btn-primary" disabled={busy || !name.trim() || !times}>{busy ? 'Saving…' : task ? 'Save changes' : 'Add task'}</button>
            <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
          </div>
        )}
      </form>
    </Modal>
  )
}
