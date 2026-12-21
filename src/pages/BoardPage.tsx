import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import MonthBoard from '../components/MonthBoard'
import StatusBoard from '../components/StatusBoard'
import StatusSummary from '../components/StatusSummary'
import TaskDetail from '../components/TaskDetail'
import TaskForm from '../components/TaskForm'
import TaskPanel from '../components/TaskPanel'
import TimeGrid from '../components/TimeGrid'
import UndoToasts from '../components/UndoToasts'
import { monthsOf, weekOf } from '../lib/board'
import { addDays, addMonths, dayLabel, formatDay, monthLabel, nextHourIst, todayIst, toLocalInput } from '../lib/ist'
import { STATUS_LABEL, statusAt, toStored, whyNot, type Status } from '../lib/status'
import { changeTask, clearTaskCache, flushPendingDeletes, OVERDUE, scheduleDelete, useTasks } from '../lib/taskStore'
import { downloadBackup, type Task, type TaskFields } from '../lib/tasksApi'

export type View = 'month' | 'week' | 'day' | 'list'
const TABS: [View, string][] = [['month', 'Month'], ['week', 'Week'], ['day', 'Day'], ['list', 'Status']]

const isDay = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v)
const isMonth = (v: string | null) => !!v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)

function useOnline() {
  const [on, setOn] = useState(navigator.onLine)
  useEffect(() => {
    const u = () => setOn(true)
    const d = () => setOn(false)
    addEventListener('online', u)
    addEventListener('offline', d)
    return () => {
      removeEventListener('online', u)
      removeEventListener('offline', d)
    }
  }, [])
  return on
}

/** The clock everything is measured against. Ticks on the minute, and catches up when the tab is opened again. */
function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const onShow = () => document.visibilityState === 'visible' && tick()
    let every: ReturnType<typeof setInterval>
    const first = setTimeout(() => {
      tick()
      every = setInterval(tick, 60_000)
    }, 60_000 - (Date.now() % 60_000))
    document.addEventListener('visibilitychange', onShow)
    return () => {
      clearTimeout(first)
      clearInterval(every)
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [])
  return now
}

function titleFor(view: View, month: string, days: string[]) {
  if (view === 'month' || view === 'list') return monthLabel(month)
  if (view === 'day') return dayLabel(days[0]).replace(/^(\w{3})\w*, (\d+ \w+).*$/, '$1, $2')
  return `${formatDay(days[0])} – ${formatDay(days[6])} ${days[6].slice(0, 4)}`
}

/** The whole app once you are logged in: four views of the same tasks. `base` is where it is mounted ("/demo" in dev). */
export default function BoardPage({ view, base = '' }: { view: View; base?: string }) {
  const { logOut } = useAuth()
  const navigate = useNavigate()
  const { day: dayParam } = useParams()
  const [search] = useSearchParams()
  const now = useNow()
  const today = todayIst(new Date(now))
  const thisMonth = today.slice(0, 7)

  const byDay = view === 'week' || view === 'day'
  const validDay = isDay(dayParam)
  const month = byDay && validDay ? dayParam!.slice(0, 7) : isMonth(search.get('m')) ? search.get('m')! : thisMonth
  // The day to land on when switching between views.
  const anchor = byDay && validDay ? dayParam! : month === thisMonth ? today : `${month}-01`
  const days = view === 'day' ? [anchor] : view === 'week' ? weekOf(anchor) : []

  const online = useOnline()
  const { tasks, loading, error, reload } = useTasks(byDay ? monthsOf(days) : [month])
  const current = useTasks([thisMonth])
  const late = useTasks([OVERDUE])

  const [form, setForm] = useState<{ task: Task | null; start: string; end: string } | null>(null)
  const [selected, setSelected] = useState<Task | null>(null)
  const [only, setOnly] = useState<Status | null>(null)
  const [note, setNote] = useState<{ text: string; undo?: () => void } | null>(null)

  // Messages fade away on their own so an old "Saved" never lingers.
  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => setNote(null), 6000)
    return () => clearTimeout(t)
  }, [note])

  const swipe = useRef<{ x: number; y: number; at: number } | null>(null)

  // A day in the address that isn't a real date (like /day/2026-02-30) goes back to the month.
  if (byDay && !validDay) return <Navigate to={`${base}/`} replace />

  const path = (v: View, day: string) => {
    if (v === 'day' || v === 'week') return `${base}/${v}/${day}`
    const m = day.slice(0, 7)
    return `${base}/${v === 'list' ? 'list' : ''}${m === thisMonth ? '' : `?m=${m}`}`
  }
  const step = (n: number) => navigate(path(view, view === 'day' ? addDays(anchor, n) : view === 'week' ? addDays(anchor, n * 7) : `${addMonths(month, n)}-01`))
  const showsToday = view === 'day' ? anchor === today : view === 'week' ? days.includes(today) : month === thisMonth
  const unit = view === 'day' ? 'day' : view === 'week' ? 'week' : 'month'

  const inView = (tasks ?? []).filter((t) => !byDay || t.days.some((d) => days.includes(d)))
  const shown = only ? inView.filter((t) => statusAt(t, now) === only) : inView

  // The side list: the day being looked at (today, except on the Day view), then everything that slipped.
  const panelDay = view === 'day' ? anchor : today
  const panelTasks = ((view === 'day' ? tasks : current.tasks) ?? []).filter((t) => t.days.includes(panelDay))
  const known = new Map([...(late.tasks ?? []), ...(current.tasks ?? []), ...(tasks ?? [])].map((t) => [t.id, t]))
  const overdue = [...known.values()]
    .filter((t) => statusAt(t, now) === 'overdue' && !panelTasks.some((p) => p.id === t.id))
    .sort((a, b) => a.end.localeCompare(b.end))

  /** With no exact times: the next full hour today, or 9 am on any other day. */
  function add(range: { start: string; end: string } | null, day = today) {
    const times = range ?? (day === today ? { start: nextHourIst(), end: nextHourIst(new Date(), 1) } : { start: toLocalInput(day, 540), end: toLocalInput(day, 600) })
    setForm({ task: null, ...times })
  }

  async function change(task: Task, changes: Partial<TaskFields>, text: string) {
    const before = Object.fromEntries(Object.keys(changes).map((k) => [k, task[k as keyof TaskFields]])) as Partial<TaskFields>
    setNote({ text, undo: () => void change({ ...task, ...changes }, before, 'Undone.').then(() => undefined) })
    try {
      await changeTask(task, changes)
    } catch {
      setNote({ text: `Could not save “${task.name}”. It is back the way it was.` })
    }
  }

  function setStatus(task: Task, status: Status) {
    const no = whyNot(status, task, now)
    if (no) return setNote({ text: no })
    const changes = { status: toStored(status, task, now) }
    if (selected?.id === task.id) setSelected({ ...task, ...changes })
    void change(task, changes, `“${task.name}” is now ${STATUS_LABEL[statusAt({ ...task, ...changes }, now)].toLowerCase()}.`)
  }

  function remove(task: Task) {
    setSelected(null)
    setNote(null)
    scheduleDelete(task, (text) => setNote({ text }))
  }

  async function backup() {
    try {
      await downloadBackup()
    } catch {
      setNote({ text: 'Could not download the backup.' })
    }
  }

  async function leave() {
    await flushPendingDeletes()
    await logOut()
    clearTaskCache()
    navigate('/login', { replace: true })
  }

  const refresh = () => void Promise.all([reload(), late.reload()])

  // A quick sideways swipe changes the month, week or day. Holding still first starts a drag instead (pressDrag.ts).
  const swipeHandlers = {
    onPointerDown: (e: PointerEvent) => void (swipe.current = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY, at: e.timeStamp } : null),
    onPointerCancel: () => void (swipe.current = null),
    onPointerUp: (e: PointerEvent) => {
      const s = swipe.current
      swipe.current = null
      if (!s || e.timeStamp - s.at > 350) return
      const dx = e.clientX - s.x
      if (Math.abs(dx) > 60 && Math.abs(e.clientY - s.y) < 50) step(dx < 0 ? 1 : -1)
    },
  }

  const calendar = {
    tasks: shown,
    today,
    now,
    onAdd: add,
    onOpenDay: (d: string) => navigate(path('day', d)),
    onOpenTask: setSelected,
    onReschedule: (t: Task, times: { start: string; end: string }) => void change(t, times, `Moved “${t.name}”.`),
  }
  const open = selected && (known.get(selected.id) ?? selected)

  return (
    <main className={`app view-${view}`}>
      <header className="top">
        <h1 aria-live="polite">{titleFor(view, month, days)}</h1>
        <div className="top-nav">
          <button type="button" className="icon-btn" aria-label={`Previous ${unit}`} onClick={() => step(-1)}>‹</button>
          <button type="button" className="pill" disabled={showsToday} onClick={() => navigate(path(view, today))}>Today</button>
          <button type="button" className="icon-btn" aria-label={`Next ${unit}`} onClick={() => step(1)}>›</button>
        </div>
        <nav className="tabs" aria-label="Views">
          {TABS.map(([v, label]) => (
            <Link key={v} className={`tab${v === view ? ' on' : ''}`} to={path(v, anchor)} aria-current={v === view ? 'page' : undefined}>{label}</Link>
          ))}
        </nav>
        <button type="button" className="add-btn" onClick={() => add(null, view === 'day' ? anchor : today)}><b aria-hidden="true">+</b><span>Add task</span></button>
      </header>

      <StatusSummary tasks={inView} now={now} only={only} onOnly={setOnly} />

      <div className="stage">
        {!online && <p className="notice notice-info" role="status">You’re offline. You can look at what’s loaded, but changes need a connection.</p>}
        {error && (
          <p className={`notice ${tasks ? 'notice-info' : 'notice-error'}`} role={tasks ? 'status' : 'alert'}>
            {tasks ? 'Showing saved tasks.' : error === 'offline' ? 'No connection.' : 'Could not load your tasks.'}{' '}
            <button type="button" className="linklike" onClick={refresh}>Try again</button>
          </p>
        )}
        <div className={`stage-view${loading && !tasks ? ' loading' : ''}`} {...(view === 'list' ? {} : swipeHandlers)}>
          {view === 'month' && <MonthBoard month={month} {...calendar} />}
          {byDay && <TimeGrid days={days} {...calendar} />}
          {view === 'list' && <StatusBoard tasks={inView} now={now} only={only} onOpenTask={setSelected} onStatus={setStatus} />}
          {loading && !tasks && <p className="stage-loading" role="status">Loading…</p>}
        </div>
      </div>

      <aside className="side">
        <TaskPanel day={panelDay} isToday={panelDay === today} tasks={panelTasks} overdue={overdue} now={now} onOpenTask={setSelected} onStatus={setStatus} />
        <footer className="foot">
          <button type="button" className="linklike" onClick={refresh}>Refresh</button>
          <button type="button" className="linklike" onClick={() => void backup()}>Download backup</button>
          <button type="button" className="linklike" onClick={() => void leave()}>Log out</button>
        </footer>
      </aside>

      {form && (
        <TaskForm
          task={form.task}
          initial={form}
          now={now}
          onClose={() => setForm(null)}
          onSaved={(t) => {
            const isNew = !form.task
            setForm(null)
            setOnly(null) // a filter must not hide what was just saved
            setNote({ text: isNew ? `Added “${t.name}”.` : `Saved “${t.name}”.` })
            const visible = byDay ? t.days.some((d) => days.includes(d)) : t.months.includes(month)
            if (!visible) navigate(path(view, t.days[0]))
          }}
        />
      )}
      {open && !form && (
        <TaskDetail
          task={open}
          now={now}
          onClose={() => setSelected(null)}
          onStatus={setStatus}
          onEdit={() => {
            setSelected(null)
            setForm({ task: open, start: '', end: '' })
          }}
          onDelete={() => remove(open)}
        />
      )}
      <UndoToasts note={note} onDone={() => setNote(null)} />
    </main>
  )
}
