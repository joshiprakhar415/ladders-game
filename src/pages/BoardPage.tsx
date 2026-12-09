import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import DayBoard from '../components/DayBoard'
import MonthBoard from '../components/MonthBoard'
import { KIND_COLOR, KIND_ICON, KIND_LABEL } from '../components/kinds'
import TaskDetail from '../components/TaskDetail'
import TaskForm from '../components/TaskForm'
import UndoToasts from '../components/UndoToasts'
import { addDays, addMonths, dayLabel, minutesIst, monthLabel, nextHourIst, todayIst } from '../lib/ist'
import { clearTaskCache, scheduleDelete, useMonthTasks } from '../lib/taskStore'
import { downloadBackup, objectTypes, type ObjectTypeInfo, type Task } from '../lib/tasksApi'

const isDay = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v)
const isMonth = (v: string | null) => !!v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)

function useMedia(query: string) {
  const [yes, setYes] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const m = matchMedia(query)
    const on = () => setYes(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [query])
  return yes
}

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

function useFlag(name: string, initial: boolean): [boolean, (v: boolean) => void] {
  const [v, set] = useState(() => {
    try {
      const s = localStorage.getItem(name)
      return s === null ? initial : s === '1'
    } catch {
      return initial
    }
  })
  return [v, (x) => {
    set(x)
    try {
      localStorage.setItem(name, x ? '1' : '0')
    } catch {
      /* private mode: the setting just won't be remembered */
    }
  }]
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

  const wide = useMedia('(min-width: 640px)')
  const online = useOnline()
  const { tasks, loading, error, reload } = useMonthTasks(month)

  const [now, setNow] = useState(() => minutesIst())
  useEffect(() => {
    const t = setInterval(() => setNow(minutesIst()), 60_000)
    return () => clearInterval(t)
  }, [])

  const [draw, setDraw] = useState(false)
  const [tilt, setTilt] = useFlag('board3d', true)
  const [form, setForm] = useState<{ start: string; end: string } | null>(null)
  const [selected, setSelected] = useState<Task | null>(null)
  const [fresh, setFresh] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [types, setTypes] = useState<ObjectTypeInfo[]>([])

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

  const openForm = (init?: { start: string; end: string }) => setForm(init ?? { start: nextHourIst(), end: nextHourIst(new Date(), 1) })
  const list = tasks ?? []

  async function backup() {
    try {
      await downloadBackup()
    } catch {
      setNote('Could not download the backup.')
    }
  }

  return (
    <main className="board-page">
      <header className="board-head">
        <div className="board-nav">
          <button type="button" className="icon-btn" aria-label={day ? 'Previous day' : 'Previous month'} onClick={() => (day ? navigate(`/day/${addDays(day, -1)}`) : go(addMonths(month, -1)))}>‹</button>
          <h1 aria-live="polite">{day ? dayLabel(day) : monthLabel(month)}</h1>
          <button type="button" className="icon-btn" aria-label={day ? 'Next day' : 'Next month'} onClick={() => (day ? navigate(`/day/${addDays(day, 1)}`) : go(addMonths(month, 1)))}>›</button>
        </div>
        <div className="board-tools">
          {day ? (
            <Link className="btn btn-quiet" to={month === today.slice(0, 7) ? '/' : `/?m=${month}`}>Month</Link>
          ) : (
            <button type="button" className="btn btn-quiet" onClick={() => go(today.slice(0, 7))} disabled={month === today.slice(0, 7)}>Today</button>
          )}
          <button type="button" className={`btn btn-quiet${draw ? ' on' : ''}`} aria-pressed={draw} onClick={() => setDraw(!draw)}>✏️ Draw</button>
          <button type="button" className={`btn btn-quiet${tilt ? ' on' : ''}`} aria-pressed={tilt} onClick={() => setTilt(!tilt)}>3D</button>
          <button type="button" className="btn" onClick={() => openForm()}>＋ Add</button>
        </div>
      </header>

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

      <div className={`board-wrap${tilt ? ' tilt' : ''}${loading && !tasks ? ' loading' : ''}`} {...swipeHandlers}>
        {day ? (
          <DayBoard day={day} tasks={list} isToday={day === today} nowMinute={now} cols={wide ? 6 : 4} drawMode={draw} onOpenTask={setSelected} onDraw={(r) => { setDraw(false); openForm(r) }} />
        ) : (
          <MonthBoard month={month} tasks={list} today={today} cols={wide ? 7 : 5} drawMode={draw} freshId={fresh} onOpenDay={(d) => navigate(`/day/${d}`)} onOpenTask={setSelected} onDraw={(r) => { setDraw(false); openForm(r) }} />
        )}
        {loading && !tasks && <p className="board-loading" role="status">Loading…</p>}
      </div>

      <ul className="legend" aria-label="What the objects mean">
        {(types.length ? types : (['log', 'ladder', 'snake', 'tree'] as const).map((t, i) => ({ type: t, label: KIND_LABEL[t], priority: i + 1, rule: '' }))).map((t) => (
          <li key={t.type}>
            <span className="chip" style={{ background: KIND_COLOR[t.type] }} aria-hidden="true">{KIND_ICON[t.type]}</span>
            <strong>{t.label}</strong>{t.rule && <span> {t.rule.toLowerCase()}</span>}
          </li>
        ))}
      </ul>

      <footer className="board-foot">
        <Link to="/list">List view</Link>
        <button type="button" className="linklike" onClick={() => void backup()}>Download my backup</button>
        <button type="button" className="linklike" onClick={() => void logOut().then(() => { clearTaskCache(); navigate('/login', { replace: true }) })}>Log out</button>
      </footer>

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
