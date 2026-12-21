import { useState } from 'react'
import { ApiError } from '../lib/api'
import { filterTasks, saveFile, toCsv, toJson } from '../lib/exportTasks'
import { daysInMonth, formatFullDay, todayIst } from '../lib/ist'
import { getPrefs } from '../lib/prefs'
import { STATUS_LABEL, STATUSES, type Status } from '../lib/status'
import { isPendingDelete } from '../lib/taskStore'
import { listAll } from '../lib/tasksApi'
import Choice from './Choice'
import { StatusIcon } from './icons'
import { MiniMonth } from './WhenPicker'

type Period = 'all' | 'month' | 'year' | 'custom'
const PERIODS: [Period, string][] = [['all', 'All time'], ['month', 'This month'], ['year', 'This year'], ['custom', 'Pick dates']]
const FORMATS: ['csv' | 'json', string][] = [['csv', 'CSV (Excel, Sheets)'], ['json', 'JSON (backup)']]

/** Download tasks, all of them or only the ones that match. */
export default function ExportCard() {
  const today = todayIst()
  const month = today.slice(0, 7)
  const monthDays = { from: `${month}-01`, to: `${month}-${daysInMonth(month)}` }

  const [period, setPeriod] = useState<Period>('all')
  const [custom, setCustom] = useState(monthDays)
  const [picking, setPicking] = useState<'from' | 'to' | null>(null)
  const [statuses, setStatuses] = useState<Status[]>(STATUSES)
  const [text, setText] = useState('')
  const [format, setFormat] = useState<'csv' | 'json'>('csv')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)

  const range = {
    all: { from: null, to: null },
    month: monthDays,
    year: { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` },
    custom,
  }[period]

  function pick(day: string) {
    // Picking one end past the other moves both, so the dates are never the wrong way round.
    if (picking === 'from') setCustom({ from: day, to: day > custom.to ? day : custom.to })
    else setCustom({ from: day < custom.from ? day : custom.from, to: day })
  }

  async function download() {
    setBusy(true)
    setResult(null)
    try {
      const now = Date.now()
      const mine = (await listAll()).tasks.filter((t) => !isPendingDelete(t.id))
      const tasks = filterTasks(mine, { ...range, statuses, text }, now)
      if (!tasks.length) return setResult({ ok: false, text: mine.length ? 'No tasks match these filters.' : 'You have no tasks to export yet.' })
      const file = `tasks-${today}.${format}`
      if (format === 'csv') saveFile(file, 'text/csv;charset=utf-8', toCsv(tasks, getPrefs().date, now))
      else saveFile(file, 'application/json', toJson(tasks, now))
      setResult({ ok: true, text: `Exported ${tasks.length} of ${mine.length} task${mine.length === 1 ? '' : 's'} to ${file}.` })
    } catch (e) {
      const offline = e instanceof ApiError && e.status === 0
      setResult({ ok: false, text: offline ? 'You seem to be offline. Try again when you’re connected.' : e instanceof ApiError ? e.message : 'Could not export your tasks. Please try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="set-card" aria-labelledby="set-export">
      <h2 id="set-export">Export tasks</h2>
      <Choice label="Dates" options={PERIODS} value={period} onPick={(p) => { setPeriod(p); setPicking(null) }} />
      {period === 'custom' && (
        <div className="when set-dates">
          <div className="when-row">
            {(['from', 'to'] as const).map((end) => (
              <div key={end} className="when-side">
                <span className="label" aria-hidden="true">{end === 'from' ? 'From' : 'To'}</span>
                <div className={`when-box${picking === end ? ' on' : ''}`}>
                  <button type="button" aria-expanded={picking === end} aria-label={`${end === 'from' ? 'From' : 'To'} ${formatFullDay(custom[end])}`} onClick={() => setPicking(picking === end ? null : end)}>
                    {formatFullDay(custom[end])}
                  </button>
                </div>
              </div>
            ))}
          </div>
          {picking && (
            <div className="when-panel only-date one">
              <MiniMonth key={picking} value={custom[picking]} from={custom.from} to={custom.to} onPick={pick} />
              <button type="button" className="when-done" onClick={() => setPicking(null)}>Done</button>
            </div>
          )}
        </div>
      )}
      <div className="choice" role="group" aria-label="Statuses">
        <span className="label">Statuses</span>
        <div className="chips">
          {STATUSES.map((s) => {
            const on = statuses.includes(s)
            return (
              <button key={s} type="button" className={on ? `s-${s} tinted` : undefined} aria-pressed={on} onClick={() => setStatuses((now) => (now.includes(s) ? now.filter((x) => x !== s) : [...now, s]))}>
                <StatusIcon status={s} size={14} />{STATUS_LABEL[s]}
              </button>
            )
          })}
        </div>
      </div>
      <div className="field">
        <label htmlFor="x-text">Name or description contains <small>(optional)</small></label>
        <div className="field-box"><input id="x-text" value={text} maxLength={100} autoComplete="off" onChange={(e) => setText(e.target.value)} /></div>
      </div>
      <Choice label="File type" options={FORMATS} value={format} onPick={setFormat} />
      {result && <p className={`notice ${result.ok ? 'notice-success' : 'notice-error'}`} role={result.ok ? 'status' : 'alert'}>{result.text}</p>}
      <div>
        <button type="button" className="btn btn-primary" disabled={busy || !statuses.length} onClick={() => void download()}>{busy ? 'Exporting…' : 'Download'}</button>
        {!statuses.length && <p className="hint">Pick at least one status.</p>}
      </div>
    </section>
  )
}
