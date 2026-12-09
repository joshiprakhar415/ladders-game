import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../lib/api'
import { formatDay, formatIst, istInputToIso } from '../lib/ist'
import { addTaskToCache, isPendingDelete } from '../lib/taskStore'
import { classify, createTask, type Classification, type Task } from '../lib/tasksApi'
import Modal from './Modal'
import { KIND_ICON, KIND_LABEL } from './kinds'

interface Props {
  initialStart: string
  initialEnd: string
  onClose: () => void
  onSaved: (task: Task) => void
}

function message(e: unknown) {
  if (e instanceof ApiError) return e.status === 0 ? 'You seem to be offline. Check your connection and try again.' : e.message
  return 'Something went wrong. Please try again.'
}

/** The + form: name, start and end (IST). The preview comes from the API so the rules live in one place. */
export default function TaskForm({ initialStart, initialEnd, onClose, onSaved }: Props) {
  const [name, setName] = useState('')
  const [start, setStart] = useState(initialStart)
  const [end, setEnd] = useState(initialEnd)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [clashes, setClashes] = useState<Task[] | null>(null)
  const [preview, setPreview] = useState<Classification | null>(null)

  const s = istInputToIso(start)
  const e = istInputToIso(end)
  const backwards = !!s && !!e && e <= s

  useEffect(() => {
    if (!s || !e || e <= s) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPreview(null)
      return
    }
    let stale = false
    const t = setTimeout(() => {
      classify(s, e)
        .then((c) => !stale && setPreview(c))
        .catch(() => !stale && setPreview(null))
    }, 250)
    return () => {
      stale = true
      clearTimeout(t)
    }
  }, [s, e])

  async function save(confirm: boolean) {
    if (!s || !e) return setError('Pick a start and an end time.')
    setBusy(true)
    setError(null)
    try {
      let r = await createTask(name, s, e, confirm)
      if (!r.saved) {
        // Tasks you just deleted (still in the undo window) are not real clashes.
        const real = r.overlaps.filter((c) => !isPendingDelete(c.id))
        if (real.length) return setClashes(real)
        r = await createTask(name, s, e, true)
        if (!r.saved) return
      }
      addTaskToCache(r.task)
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
    <Modal title="Add a task" onClose={onClose}>
      <form onSubmit={submit} className="task-form">
        <div className="field">
          <label htmlFor="f-name">Task name</label>
          <div className="field-box">
            <input id="f-name" value={name} maxLength={100} autoFocus onChange={(x) => setName(x.target.value)} required />
          </div>
        </div>
        <div className="row2">
          <div className="field">
            <label htmlFor="f-start">Starts (IST)</label>
            <div className="field-box">
              <input id="f-start" type="datetime-local" value={start} onChange={(x) => { setStart(x.target.value); setClashes(null) }} required />
            </div>
          </div>
          <div className="field">
            <label htmlFor="f-end">Ends (IST)</label>
            <div className="field-box">
              <input id="f-end" type="datetime-local" value={end} onChange={(x) => { setEnd(x.target.value); setClashes(null) }} required />
            </div>
          </div>
        </div>
        {preview && (
          <p className="hint preview">
            {KIND_ICON[preview.type]} This becomes a <strong>{KIND_LABEL[preview.type].toLowerCase()}</strong> ({preview.dayCount} {preview.dayCount === 1 ? 'day' : 'days'}: {formatDay(preview.days[0])}
            {preview.days.length > 1 && ` – ${formatDay(preview.days[preview.days.length - 1])}`})
          </p>
        )}
        {backwards && <p className="notice notice-error" role="alert">The end must be after the start.</p>}
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        {clashes && (
          <div className="notice notice-info" role="alert">
            <p><strong>This overlaps another task:</strong></p>
            <ul>
              {clashes.map((c) => (
                <li key={c.id}>{c.name} ({formatIst(c.start)} → {formatIst(c.end)})</li>
              ))}
            </ul>
            <div className="actions">
              <button type="button" className="btn" disabled={busy} onClick={() => void save(true)}>Save anyway</button>
              <button type="button" className="btn btn-quiet" onClick={() => setClashes(null)}>Change times</button>
            </div>
          </div>
        )}
        <div className="actions">
          <button type="submit" className="btn" disabled={busy || !name.trim() || backwards}>{busy ? 'Saving…' : 'Add task'}</button>
          <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  )
}
