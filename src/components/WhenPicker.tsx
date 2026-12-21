import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { monthWeeks } from '../lib/board'
import { addDays, addMonths, dayLabel, daysInMonth, formatDay, minuteLabel, monthLabel, todayIst, toLocalInput, weekdayShort } from '../lib/ist'
import { addMinutes, allDay, dayOf, lengthLabel, minuteOf, minutesBetween, moveStart, parseClock, setPart } from '../lib/when'

type Side = 'start' | 'end'
type Part = 'date' | 'time'

interface Props {
  start: string
  end: string
  onChange: (start: string, end: string) => void
}

const LENGTHS = [30, 60, 120, 240]
const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]

/** When a task starts and ends. Each side opens the same panel: a month to pick the day and tiles to pick the time.
 *  Times can also be typed. On a phone only the half that was tapped is shown. */
export default function WhenPicker({ start, end, onChange }: Props) {
  const [open, setOpen] = useState<{ side: Side; part: Part } | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const side = open?.side
  const length = minutesBetween(start, end)
  const isAllDay = length === 1440 && minuteOf(start) === 0

  useEffect(() => {
    if (side) panel.current?.scrollIntoView({ block: 'nearest' })
  }, [side])

  function set(which: Side, value: string) {
    if (which === 'end') return onChange(start, value)
    const next = moveStart(start, end, value)
    onChange(next.start, next.end)
  }

  function close() {
    if (open) root.current?.querySelector<HTMLElement>(`[data-when="${open.side}-${open.part}"]`)?.focus()
    setOpen(null)
  }

  function keys(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !open) return
    e.preventDefault() // Esc closes the panel first, not the whole window
    e.stopPropagation()
    close()
  }

  const value = side === 'end' ? end : start
  return (
    <div className="when" ref={root} onKeyDown={keys}>
      <div className="when-row">
        {(['start', 'end'] as const).map((s) => {
          const v = s === 'start' ? start : end
          const label = s === 'start' ? 'Starts' : 'Ends'
          return (
            <div key={s} className="when-side" role="group" aria-label={label}>
              <span className="label" aria-hidden="true">{label}</span>
              <div className={`when-box${side === s ? ' on' : ''}${s === 'end' && length <= 0 ? ' bad' : ''}`}>
                <button
                  type="button"
                  data-when={`${s}-date`}
                  aria-label={`${label} on ${dayLabel(dayOf(v))}`}
                  aria-expanded={side === s && open?.part === 'date'}
                  onClick={() => setOpen(side === s && open?.part === 'date' ? null : { side: s, part: 'date' })}
                >
                  {shortDay(dayOf(v))}
                </button>
                <TimeInput
                  id={`${s}-time`}
                  label={`${label} at`}
                  minute={minuteOf(v)}
                  onOpen={() => setOpen({ side: s, part: 'time' })}
                  onChange={(m) => set(s, toLocalInput(dayOf(v), m))}
                  onDone={() => setOpen(null)}
                />
              </div>
            </div>
          )
        })}
      </div>

      {open && (
        <div className={`when-panel only-${open.part}`} ref={panel} role="group" aria-label={side === 'end' ? 'Pick the end' : 'Pick the start'}>
          <MiniMonth
            key={side}
            value={dayOf(value)}
            from={dayOf(start)}
            to={dayOf(length > 0 ? addMinutes(end, -1) : start)}
            min={side === 'end' ? dayOf(start) : undefined}
            onPick={(d) => set(open.side, toLocalInput(d, minuteOf(value)))}
          />
          <TimeTiles minute={minuteOf(value)} onPick={(m) => set(open.side, toLocalInput(dayOf(value), m))} />
          <button type="button" className="when-done" onClick={close}>Done</button>
        </div>
      )}

      <div className="when-lengths" role="group" aria-label="Length">
        {LENGTHS.map((m) => (
          <button key={m} type="button" aria-pressed={length === m} onClick={() => onChange(start, addMinutes(start, m))}>{lengthLabel(m)}</button>
        ))}
        <button type="button" aria-pressed={isAllDay} onClick={() => { const d = allDay(start); onChange(d.start, d.end) }}>All day</button>
        {length > 0 && !isAllDay && !LENGTHS.includes(length) && <span>Lasts {lengthLabel(length)}</span>}
      </div>

      {length <= 0 && (
        <p className="notice notice-error" role="alert">
          The end must be after the start.
          {length > -1440 && <button type="button" className="linklike" onClick={() => onChange(start, addMinutes(end, 1440))}>End the next day</button>}
        </p>
      )}
    </div>
  )
}

/** "Mon, 21 Dec", with the year when it isn't this one. */
function shortDay(day: string) {
  return `${weekdayShort(day)}, ${formatDay(day, day.slice(0, 4) !== todayIst().slice(0, 4))}`
}

interface TimeInputProps {
  id: string
  label: string
  minute: number
  onOpen: () => void
  onChange: (minute: number) => void
  onDone: () => void
}

/** Shows the time and lets it be typed. Something that isn't a time goes back to what it was. */
function TimeInput({ id, label, minute, onOpen, onChange, onDone }: TimeInputProps) {
  const [draft, setDraft] = useState<string | null>(null)
  function commit() {
    const next = draft === null ? null : parseClock(draft, minute)
    if (next !== null && next !== minute) onChange(next)
    setDraft(null)
  }
  return (
    <input
      data-when={id}
      aria-label={label}
      value={draft ?? minuteLabel(minute)}
      inputMode="none" // the tiles are the phone's keyboard
      autoComplete="off"
      onFocus={(e) => e.target.select()}
      onClick={onOpen}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          setDraft(null)
          onChange((minute + (e.key === 'ArrowUp' ? 15 : -15) + 1440) % 1440)
        } else if (e.key === 'Enter' && draft !== null) {
          e.preventDefault() // the first Enter accepts the time, the next one saves the task
          commit()
          onDone()
        }
      }}
    />
  )
}

function TimeTiles({ minute, onPick }: { minute: number; onPick: (minute: number) => void }) {
  const pm = minute >= 720
  const hour = Math.floor(minute / 60) % 12 || 12
  const tile = (text: string, label: string, on: boolean, pick: () => void) => (
    <button key={text} type="button" aria-label={label} aria-pressed={on} onClick={pick}>{text}</button>
  )
  return (
    <div className="when-time">
      <div className="when-half" role="group" aria-label="Half of the day">
        {tile('AM', 'AM', !pm, () => onPick(setPart(minute, { pm: false })))}
        {tile('PM', 'PM', pm, () => onPick(setPart(minute, { pm: true })))}
      </div>
      <span className="when-cap">Hour</span>
      <div className="when-tiles" role="group" aria-label="Hour">
        {HOURS.map((h) => tile(String(h), `${h} ${pm ? 'pm' : 'am'}`, h === hour, () => onPick(setPart(minute, { hour: h }))))}
      </div>
      <span className="when-cap">Minute</span>
      <div className="when-tiles" role="group" aria-label="Minute">
        {MINUTES.map((m) => tile(`:${String(m).padStart(2, '0')}`, `${m} minutes past`, m === minute % 60, () => onPick(setPart(minute, { min: m }))))}
      </div>
    </div>
  )
}

interface MiniMonthProps {
  value: string
  /** The days the task covers, tinted. */
  from: string
  to: string
  /** Earlier days can't be picked. */
  min?: string
  onPick: (day: string) => void
}

/** A small month. Arrow keys move by day and week, Page Up and Page Down by month. */
export function MiniMonth({ value, from, to, min, onPick }: MiniMonthProps) {
  const [month, setMonth] = useState(value.slice(0, 7))
  const [seen, setSeen] = useState(value)
  const grid = useRef<HTMLDivElement>(null)
  const moveFocus = useRef(false)
  const today = todayIst()
  const tomorrow = addDays(today, 1)

  // Follow the value when it changes from outside, for example by typing or a length button.
  if (seen !== value) {
    setSeen(value)
    setMonth(value.slice(0, 7))
  }
  useEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    grid.current?.querySelector<HTMLElement>(`[data-date="${value}"]`)?.focus()
  }, [value])

  function keys(e: KeyboardEvent) {
    const from = (e.target as Element).getAttribute('data-date')
    if (!from) return
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    let next: string
    if (e.key in steps) next = addDays(from, steps[e.key])
    else if (e.key === 'PageUp' || e.key === 'PageDown') {
      const m = addMonths(from.slice(0, 7), e.key === 'PageUp' ? -1 : 1)
      next = `${m}-${String(Math.min(Number(from.slice(8)), daysInMonth(m))).padStart(2, '0')}`
    } else return
    e.preventDefault()
    if (min && next < min) next = min
    if (next === value) return
    moveFocus.current = true
    onPick(next)
  }

  const tabStop = value.startsWith(month) ? value : [min, `${month}-01`].find((d) => d?.startsWith(month))
  return (
    <div className="when-date">
      <div className="when-month">
        <button type="button" aria-label="Previous month" disabled={!!min && month <= min.slice(0, 7)} onClick={() => setMonth(addMonths(month, -1))}>‹</button>
        <strong aria-live="polite">{monthLabel(month)}</strong>
        <button type="button" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>›</button>
      </div>
      <div className="when-days" ref={grid} onKeyDown={keys}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i} aria-hidden="true">{d}</span>)}
        {monthWeeks(month).flat().map((d, i) =>
          d ? (
            <button
              key={d}
              type="button"
              data-date={d}
              tabIndex={d === tabStop ? 0 : -1}
              aria-label={dayLabel(d)}
              aria-pressed={d === value}
              aria-current={d === today ? 'date' : undefined}
              disabled={!!min && d < min}
              className={d >= from && d <= to ? 'in' : undefined}
              onClick={() => onPick(d)}
            >
              {Number(d.slice(8))}
            </button>
          ) : <i key={i} />,
        )}
      </div>
      <div className="when-quick">
        <button type="button" disabled={!!min && today < min} onClick={() => onPick(today)}>Today</button>
        <button type="button" disabled={!!min && tomorrow < min} onClick={() => onPick(tomorrow)}>Tomorrow</button>
      </div>
    </div>
  )
}
