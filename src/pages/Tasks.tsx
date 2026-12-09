import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { Notice } from '../components/AuthLayout'
import { ApiError } from '../lib/api'
import { clearTaskCache, flushPendingDeletes } from '../lib/taskStore'
import { currentMonthIst, formatDay, formatIst, istInputToIso, nextHourIst } from '../lib/ist'
import {
  classify,
  createTask,
  deleteTask,
  downloadBackup,
  listMonth,
  objectTypes,
  type Classification,
  type ObjectTypeInfo,
  type Task,
} from '../lib/tasksApi'

const ICON: Record<string, string> = { tree: '🌳', ladder: '🪜', log: '🪵', snake: '🐍' }

function errorText(e: unknown): string {
  if (e instanceof ApiError) return e.message
  return 'Something went wrong. Please try again.'
}

/** Phase 3: a plain page to create, list and delete tasks. The board arrives in Phase 4. */
export default function Tasks() {
  const { user, logOut } = useAuth()
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [start, setStart] = useState(() => nextHourIst())
  const [end, setEnd] = useState(() => nextHourIst(new Date(), 1))
  const [month, setMonth] = useState(() => currentMonthIst())

  const [tasks, setTasks] = useState<Task[] | null>(null)
  const [types, setTypes] = useState<ObjectTypeInfo[]>([])
  const [preview, setPreview] = useState<Classification | null>(null)
  const [clashes, setClashes] = useState<Task[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const startIso = istInputToIso(start)
  const endIso = istInputToIso(end)

  const load = useCallback(async (m: string) => {
    try {
      setTasks((await listMonth(m)).tasks)
      setError(null)
    } catch (e) {
      setTasks([])
      setError(errorText(e))
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(month)
  }, [month, load])

  useEffect(() => {
    objectTypes()
      .then((r) => setTypes(r.types))
      .catch(() => undefined)
  }, [])

  // Live "what will this become?" — the API decides, the page just shows it.
  useEffect(() => {
    if (!startIso || !endIso || endIso <= startIso) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPreview(null)
      return
    }
    let stale = false
    const t = setTimeout(() => {
      classify(startIso, endIso)
        .then((c) => !stale && setPreview(c))
        .catch(() => !stale && setPreview(null))
    }, 300)
    return () => {
      stale = true
      clearTimeout(t)
    }
  }, [startIso, endIso])

  async function save(confirm: boolean) {
    if (!startIso || !endIso) return setError('Pick a start and an end time.')
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const r = await createTask(name, startIso, endIso, confirm)
      if (!r.saved) {
        setClashes(r.overlaps)
        return
      }
      setClashes(null)
      setName('')
      setMessage(`Saved “${r.task.name}” as a ${r.task.type}.`)
      const first = r.task.months[0]
      if (first && first !== month) setMonth(first)
      else await load(month)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setClashes(null)
    void save(false)
  }

  async function remove(t: Task) {
    if (!window.confirm(`Delete “${t.name}”? This can’t be undone.`)) return
    try {
      await deleteTask(t.id)
      setMessage(`Deleted “${t.name}”.`)
      await load(month)
    } catch (e) {
      setError(errorText(e))
    }
  }

  async function backup() {
    try {
      await downloadBackup()
    } catch {
      setError('Could not download the backup.')
    }
  }

  return (
    <main className="screen screen-top">
      <div className="card wide-card">
        <div className="bar">
          <p className="brand">Snakes, Ladders &amp; Logs</p>
          <span className="who">{user?.email}</span>
        </div>
        <h1>Your tasks</h1>
        <p className="lead">Times are in India time (IST). The board comes later; for now this is the plain list.</p>

        <form onSubmit={onSubmit} className="task-form">
          <div className="field">
            <label htmlFor="t-name">Task name</label>
            <div className="field-box">
              <input id="t-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} required />
            </div>
          </div>
          <div className="row2">
            <div className="field">
              <label htmlFor="t-start">Starts (IST)</label>
              <div className="field-box">
                <input id="t-start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required />
              </div>
            </div>
            <div className="field">
              <label htmlFor="t-end">Ends (IST)</label>
              <div className="field-box">
                <input id="t-end" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} required />
              </div>
            </div>
          </div>
          {preview && (
            <p className="hint preview">
              {ICON[preview.type]} This will be a <strong>{preview.type}</strong> ({preview.dayCount} {preview.dayCount === 1 ? 'day' : 'days'}: {formatDay(preview.days[0])}
              {preview.days.length > 1 && ` – ${formatDay(preview.days[preview.days.length - 1])}`})
            </p>
          )}
          {startIso && endIso && endIso <= startIso && <Notice kind="error">The end must be after the start.</Notice>}
          <button type="submit" className="btn btn-block" disabled={busy || !name.trim()}>
            {busy ? 'Saving…' : 'Add task'}
          </button>
        </form>

        {clashes && (
          <div className="notice notice-info" role="alert">
            <p>
              <strong>This overlaps another task:</strong>
            </p>
            <ul>
              {clashes.map((c) => (
                <li key={c.id}>
                  {c.name} ({formatIst(c.start)} → {formatIst(c.end)})
                </li>
              ))}
            </ul>
            <div className="actions">
              <button type="button" className="btn" disabled={busy} onClick={() => void save(true)}>
                Save anyway
              </button>
              <button type="button" className="btn btn-quiet" onClick={() => setClashes(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
        {error && <Notice kind="error">{error}</Notice>}
        {message && <Notice kind="success">{message}</Notice>}

        <div className="list-head">
          <h2>Tasks in</h2>
          <input type="month" aria-label="Month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </div>

        {tasks === null ? (
          <p className="lead">Loading…</p>
        ) : tasks.length === 0 ? (
          <p className="lead">No tasks in this month yet.</p>
        ) : (
          <ul className="task-list">
            {tasks.map((t) => (
              <li key={t.id}>
                <span className="kind" title={t.type}>
                  {ICON[t.type]}
                </span>
                <div className="info">
                  <strong>{t.name}</strong>
                  <span>
                    {formatIst(t.start)} → {formatIst(t.end)}
                  </span>
                  <span>
                    {t.type} · {t.dayCount} {t.dayCount === 1 ? 'day' : 'days'}
                  </span>
                </div>
                <button type="button" className="btn btn-quiet" onClick={() => void remove(t)} aria-label={`Delete ${t.name}`}>
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}

        {types.length > 0 && (
          <p className="hint">
            Rules, in order: {types.map((t) => `${ICON[t.type]} ${t.label}: ${t.rule.toLowerCase()}`).join(' · ')}
          </p>
        )}

        <div className="actions">
          <Link className="btn btn-quiet" to="/">Back to the board</Link>
          <button type="button" className="btn btn-quiet" onClick={() => void backup()}>
            Download my backup
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => void flushPendingDeletes().then(logOut).then(() => { clearTaskCache(); navigate('/login', { replace: true }) })}>
            Log out
          </button>
        </div>
      </div>
    </main>
  )
}
