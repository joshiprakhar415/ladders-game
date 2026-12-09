// Developer preview with fake tasks and no login. It only exists in `npm run dev`, never in the deployed build.
import { useState } from 'react'
import DayBoard from '../components/DayBoard'
import MonthBoard from '../components/MonthBoard'
import { addDays } from '../lib/ist'
import type { ObjectKind, Task } from '../lib/tasksApi'

const ist = (d: string, hm: string) => new Date(`${d}T${hm}:00+05:30`).toISOString()
function mk(id: string, name: string, type: ObjectKind, start: string, end: string, days: string[]): Task {
  return { id, name, type, start, end, days, dayCount: days.length, months: [...new Set(days.map((d) => d.slice(0, 7)))] }
}
const span = (a: string, n: number) => Array.from({ length: n }, (_, i) => addDays(a, i))

const SAMPLE: Task[] = [
  mk('1', 'Dentist', 'tree', ist('2026-12-02', '09:15'), ist('2026-12-02', '10:45'), ['2026-12-02']),
  mk('2', 'Gym', 'tree', ist('2026-12-02', '18:00'), ist('2026-12-02', '19:00'), ['2026-12-02']),
  mk('3', 'Sprint', 'log', ist('2026-12-04', '09:00'), ist('2026-12-08', '18:00'), span('2026-12-04', 5)),
  mk('4', 'Trip', 'snake', ist('2026-12-06', '09:00'), ist('2026-12-08', '09:00'), span('2026-12-06', 3)),
  mk('5', 'Launch', 'ladder', ist('2026-12-30', '12:00'), ist('2027-01-01', '12:00'), span('2026-12-30', 3)),
  mk('6', 'Standup', 'tree', ist('2026-12-09', '10:00'), ist('2026-12-09', '10:30'), ['2026-12-09']),
  mk('7', 'Review', 'tree', ist('2026-12-09', '10:00'), ist('2026-12-09', '12:30'), ['2026-12-09']),
  mk('8', 'Visit family', 'snake', ist('2026-12-14', '08:00'), ist('2026-12-16', '20:00'), span('2026-12-14', 3)),
  mk('9', 'Plant', 'tree', ist('2026-12-20', '08:00'), ist('2026-12-20', '09:00'), ['2026-12-20']),
  mk('10', 'Meeting', 'tree', ist('2026-12-20', '08:00'), ist('2026-12-20', '09:00'), ['2026-12-20']),
  mk('11', 'Call', 'tree', ist('2026-12-20', '08:00'), ist('2026-12-20', '09:00'), ['2026-12-20']),
  mk('12', 'Email', 'tree', ist('2026-12-20', '08:00'), ist('2026-12-20', '09:00'), ['2026-12-20']),
]

export default function Demo() {
  const [view, setView] = useState<'month' | 'day' | 'jan'>('month')
  const day = '2026-12-09'
  const noop = () => {}
  return (
    <main className="board-page layout">
      <header className="area-head">
        <p className="eyebrow">{view === 'day' ? 'Climb the day' : 'Snakes, Ladders & Logs'}</p>
        <div className="board-nav">
          <h1>{view === 'day' ? 'Wed, 9 December' : view === 'jan' ? 'January 2027' : 'December 2026'}</h1>
          <button type="button" className="icon-btn" aria-label="Previous">‹</button>
          <button type="button" className="icon-btn" aria-label="Next">›</button>
        </div>
      </header>
      <div className="area-tabs tabs-row">
        <nav className="tabs" aria-label="Views">
          {([['month', 'Month'], ['day', 'Day'], ['jan', 'Jan']] as const).map(([v, l]) => (
            <button key={v} type="button" className={`tab${view === v ? ' on' : ''}`} onClick={() => setView(v)}>{l}</button>
          ))}
        </nav>
        <button type="button" className="pill">✏️ Draw</button>
      </div>
      <div className="area-board">
        <div className="board-wrap">
          {view === 'month' && <MonthBoard month="2026-12" tasks={SAMPLE} today="2026-12-09" drawMode={false} freshId="4" onOpenDay={() => setView('day')} onOpenTask={noop} onDraw={noop} />}
          {view === 'jan' && <MonthBoard month="2027-01" tasks={SAMPLE} today="2026-12-09" drawMode={false} onOpenDay={noop} onOpenTask={noop} onDraw={noop} />}
          {view === 'day' && <DayBoard day={day} tasks={SAMPLE} isToday nowMinute={11 * 60 + 40} drawMode={false} onOpenTask={noop} onDraw={noop} />}
        </div>
        {view !== 'day' && <div className="add-row"><button type="button" className="add-btn" aria-label="Add">＋</button></div>}
      </div>
      <section className="area-panel day-panel">
        <h2>Wed 9 December<span className="today-tag">Today</span></h2>
        <ul>
          <li><button type="button" className="row-btn"><span className="dot" style={{ background: '#2f7d32' }} /><strong>Standup</strong><span className="meta">Tree · 10:00 am – 10:30 am</span></button></li>
          <li><button type="button" className="row-btn"><span className="dot" style={{ background: '#2f7d32' }} /><strong>Review</strong><span className="meta">Tree · 10:00 am – 12:30 pm</span></button></li>
        </ul>
        <a className="btn" href="#">Open this day’s timeline</a>
      </section>
      <div className="area-extra" />
    </main>
  )
}
