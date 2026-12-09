import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import DayBoard from '../components/DayBoard'
import MonthBoard from '../components/MonthBoard'
import { KIND_COLOR, KIND_ICON, KIND_LABEL } from '../components/kinds'
import TaskDetail from '../components/TaskDetail'
import TaskForm from '../components/TaskForm'
import UndoToasts from '../components/UndoToasts'
import { addDays, addMonths, dayLabel, formatIst, istDayMinute, minutesIst, monthLabel, nextHourIst, todayIst } from '../lib/ist'
import { clearTaskCache, flushPendingDeletes, scheduleDelete, useMonthTasks } from '../lib/taskStore'
import { downloadBackup, objectTypes, type ObjectTypeInfo, type Task } from '../lib/tasksApi'

/** 570 → "9:30 am". */
const minuteText = (m: number) => `${Math.floor(m / 60) % 12 === 0 ? 12 : Math.floor(m / 60) % 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'am' : 'pm'}`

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

/** Phase 4 and 5: the month board and the day board. */
export default function BoardPage() {
  const { logOut } = useAuth()
  const navigate = useNavigate()
  const { day: dayParam } = useParams()
  const [search, setSearch] = useSearchParams()
  const today = todayIst()

  const day = isDay(dayParam) ? dayParam! : null
  const month = day ? day.slice(0, 7) : isMonth(search.get('m')) ? search.get('m')! : today.slice(0, 7)

  const online = useOnline()
  const { tasks, loading, error, reload } = useMonthTasks(month)

  const [now, setNow] = useState(() => minutesIst())
  useEffect(() => {
    const t = setInterval(() => setNow(minutesIst()), 60_000)
    return () => clearInterval(t)
  }, [])

  const [draw, setDraw] = useState(false)
  const [form, setForm] = useState<{ start: string; end: string } | null>(null)
  const [selected, setSelected] = useState<Task | null>(null)
  const [fresh, setFresh] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [types, setTypes] = useState<ObjectTypeInfo[]>([])

  // Messages fade away on their own so an old "Saved" never lingers.
  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => setNote(null), 6000)
    return () => clearTimeout(t)
  }, [note])

  useEffect(() => {
    objectTypes().then((r) => setTypes(r.types)).catch(() => undefined)
  }, [])

  const go = (m: string) => setSearch(m === today.slice(0, 7) ? {} : { m })
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const swipeHandlers = draw
    ? {}
    : {
        onPointerDown: (e: PointerEvent) => void (swipe.current = { x: e.clientX, y: e.clientY }),
        onPointerUp: (e: PointerEvent) => {
          const s = swipe.current
          swipe.current = null
          if (!s || day) return
          const dx = e.clientX - s.x
          if (Math.abs(dx) > 70 && Math.abs(e.clientY - s.y) < 50) go(addMonths(month, dx < 0 ? 1 : -1))
        },
      }

  const panelDay = day ?? (today.startsWith(month) ? today : `${month}-01`)
  const panelTasks = (tasks ?? []).filter((t) => t.days.includes(panelDay))
  const openForm = (init?: { start: string; end: string }) => setForm(init ?? { start: nextHourIst(), end: nextHourIst(new Date(), 1) })
  const list = tasks ?? []

  async function backup() {
    try {
      await downloadBackup()
    } catch {
      setNote('Could not download the backup.')
    }
  }

  // A day in the address that isn't a real date (like /day/2026-02-30) goes back to the month board.
  if (dayParam !== undefined && !day) return <Navigate to="/" replace />

  return (
    <main className="board-page layout">
      <header className="area-head">
        <p className="eyebrow">{day ? 'Climb the day' : 'Snakes, Ladders & Logs'}</p>
        <div className="board-nav">
          <h1 aria-live="polite">{day ? dayLabel(day).replace(/^(\w{3})\w*, (\d+ \w+).*$/, '$1, $2') : monthLabel(month)}</h1>
          {!day && month !== today.slice(0, 7) && <button type="button" className="pill" onClick={() => go(today.slice(0, 7))}>Today</button>}
          <button type="button" className="icon-btn" aria-label={day ? 'Previous day' : 'Previous month'} onClick={() => (day ? navigate(`/day/${addDays(day, -1)}`) : go(addMonths(month, -1)))}>‹</button>
          <button type="button" className="icon-btn" aria-label={day ? 'Next day' : 'Next month'} onClick={() => (day ? navigate(`/day/${addDays(day, 1)}`) : go(addMonths(month, 1)))}>›</button>
        </div>
      </header>

      <div className="area-tabs tabs-row">
        <nav className="tabs" aria-label="Views">
          <Link className={`tab${day ? '' : ' on'}`} to={month === today.slice(0, 7) ? '/' : `/?m=${month}`} aria-current={day ? undefined : 'page'}>Month</Link>
          <Link className={`tab${day ? ' on' : ''}`} to={`/day/${day ?? panelDay}`} aria-current={day ? 'page' : undefined}>Day</Link>
          <Link className="tab" to="/list">List</Link>
        </nav>
        <button type="button" className={`pill${draw ? ' on' : ''}`} aria-pressed={draw} onClick={() => setDraw(!draw)}>✏️ Draw</button>
      </div>

      <div className="area-board">
        {!online && <p className="notice notice-info" role="status">You’re offline. You can look at what’s loaded, but changes need a connection.</p>}
        {error && !tasks && (
          <p className="notice notice-error" role="alert">
            {error === 'offline' ? 'No connection.' : 'Could not load your tasks.'}{' '}
            <button type="button" className="linklike" onClick={() => void reload()}>Try again</button>
          </p>
        )}
        {error && tasks && <p className="notice notice-info" role="status">Showing saved tasks. <button type="button" className="linklike" onClick={() => void reload()}>Refresh</button></p>}
        {note && <p className="notice notice-info" role="status">{note}</p>}
        {draw && <p className="hint">Draw mode: drag across {day ? 'hours' : 'days'} to make a task. Swiping is paused.</p>}

        <div className={`board-wrap${loading && !tasks ? ' loading' : ''}`} {...swipeHandlers}>
          {day ? (
            <DayBoard day={day} tasks={list} isToday={day === today} nowMinute={now} drawMode={draw} onOpenTask={setSelected} onDraw={(r) => { setDraw(false); openForm(r) }} />
          ) : (
            <MonthBoard month={month} tasks={list} today={today} drawMode={draw} freshId={fresh} onOpenDay={(d) => navigate(`/day/${d}`)} onOpenTask={setSelected} onDraw={(r) => { setDraw(false); openForm(r) }} />
          )}
          {loading && !tasks && <p className="board-loading" role="status">Loading…</p>}
        </div>

        {!day && (
          <div className="add-row">
            <button type="button" className="add-btn" aria-label="Add a task" onClick={() => openForm()}>＋</button>
          </div>
        )}
      </div>

      <section className="area-panel day-panel" aria-label={`Tasks on ${dayLabel(panelDay)}`}>
        <h2>{dayLabel(panelDay).replace(/^(\w+), (\d+ \w+).*$/, '$1 $2')}{panelDay === today && <span className="today-tag">Today</span>}</h2>
        {panelTasks.length === 0 ? <p className="hint">Nothing planned.</p> : (
          <ul>
            {panelTasks.map((t) => (
              <li key={t.id}>
                <button type="button" className="row-btn" onClick={() => setSelected(t)}>
                  <span className="dot" style={{ background: KIND_COLOR[t.type] }} aria-hidden="true" />
                  <strong>{t.name}</strong>
                  <span className="meta">{KIND_LABEL[t.type]} · {t.days.length === 1 ? `${minuteText(istDayMinute(t.start).minute)} – ${minuteText(istDayMinute(t.end).minute)}` : `${formatIst(t.start)} – ${formatIst(t.end)}`}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {!day && <Link className="btn" to={`/day/${panelDay}`}>Open this day’s timeline</Link>}
      </section>

      <div className="area-extra">
        <details className="legend">
          <summary>What the objects mean</summary>
          <ul aria-label="What the objects mean">
            {(types.length ? types : (['log', 'ladder', 'snake', 'tree'] as const).map((t, i) => ({ type: t, label: KIND_LABEL[t], priority: i + 1, rule: '' }))).map((t) => (
              <li key={t.type}>
                <span className="chip" style={{ background: KIND_COLOR[t.type] }} aria-hidden="true">{KIND_ICON[t.type]}</span>
                <span><strong>{t.label}</strong>{t.rule && <> · {t.rule.toLowerCase()}</>}</span>
              </li>
            ))}
          </ul>
        </details>
        <footer className="board-foot">
          <button type="button" className="linklike" onClick={() => void reload()}>Refresh</button>
          <button type="button" className="linklike" onClick={() => void backup()}>Download my backup</button>
          <button type="button" className="linklike" onClick={() => void flushPendingDeletes().then(logOut).then(() => { clearTaskCache(); navigate('/login', { replace: true }) })}>Log out</button>
        </footer>
      </div>

      {day && <button type="button" className="fab" aria-label="Add a task" onClick={() => openForm()}>＋</button>}

      {form && (
        <TaskForm
          initialStart={form.start}
          initialEnd={form.end}
          onClose={() => setForm(null)}
          onSaved={(t) => {
            setForm(null)
            setFresh(t.id)
            setNote(`Saved “${t.name}” as a ${KIND_LABEL[t.type].toLowerCase()}.`)
            if (!day && !t.months.includes(month)) go(t.months[0])
          }}
        />
      )}
      {selected && (
        <TaskDetail
          task={selected}
          onClose={() => setSelected(null)}
          onDelete={() => {
            const t = selected
            setSelected(null)
            setNote(null)
            scheduleDelete(t, setNote)
          }}
        />
      )}
      <UndoToasts />
    </main>
  )
}
