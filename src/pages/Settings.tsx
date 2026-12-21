import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import Choice from '../components/Choice'
import ExportCard from '../components/ExportCard'
import ProfileCard, { type Profile } from '../components/ProfileCard'
import { PRESETS, writeDate, type DateFormat } from '../lib/dateFormat'
import { formatFullDay, istDayMinute, todayIst } from '../lib/ist'
import { setPrefs, usePrefs, type Theme } from '../lib/prefs'
import { clearTaskCache, flushPendingDeletes } from '../lib/taskStore'

const THEMES: [Theme, string][] = [['light', 'Light'], ['dark', 'Dark'], ['system', 'Same as device']]
const ORDERS: [DateFormat['order'], string][] = [
  ['DMY', 'Day Month Year'], ['MDY', 'Month Day Year'], ['YMD', 'Year Month Day'],
  ['YDM', 'Year Day Month'], ['DYM', 'Day Year Month'], ['MYD', 'Month Year Day'],
]
const SEPARATORS: [DateFormat['sep'], string][] = [[' ', 'Space'], ['-', 'Dash -'], ['/', 'Slash /'], ['.', 'Dot .']]

/** Profile, looks, date format, export and log out. `base` is "/demo" in dev, where nobody is logged in. */
export default function Settings({ base = '' }: { base?: string }) {
  const { user, updateName, requestPasswordReset, logOut } = useAuth()
  const navigate = useNavigate()
  const { theme, date } = usePrefs()
  const [demoName, setDemoName] = useState('Demo player')
  const [leaving, setLeaving] = useState(false)
  const today = todayIst()
  const setDate = (changes: Partial<DateFormat>) => setPrefs({ date: { ...date, ...changes } })
  /** Today written with one part changed, to label that choice. */
  const sample = (changes: Partial<DateFormat>, weekday = false) => writeDate(today, { ...date, ...changes }, { weekday })
  const preset = PRESETS.find((p) => Object.entries(p.format).every(([k, v]) => date[k as keyof DateFormat] === v))

  const demo = base !== ''
  const providers = user?.providerData.map((p) => p.providerId) ?? []
  const created = user?.metadata.creationTime
  const profile: Profile = demo
    ? { name: demoName, email: 'demo@example.com', photo: null, signIn: 'None (sample tasks)', since: formatFullDay(today), hasPassword: false }
    : {
        name: user?.displayName ?? '',
        email: user?.email ?? '',
        photo: user?.photoURL ?? null,
        signIn: providers.map((p) => (p === 'google.com' ? 'Google' : p === 'password' ? 'Email and password' : p)).join(', '),
        since: created ? formatFullDay(istDayMinute(new Date(created).toISOString()).day) : null,
        hasPassword: providers.includes('password'),
      }

  async function leave() {
    setLeaving(true)
    try {
      await flushPendingDeletes()
      await logOut()
      clearTaskCache()
      navigate('/login', { replace: true })
    } finally {
      setLeaving(false)
    }
  }

  return (
    <main className="settings">
      <header className="top">
        <h1>Settings</h1>
        <Link className="pill" to={`${base}/`}>‹ Calendar</Link>
      </header>

      <ProfileCard
        profile={profile}
        onSaveName={async (name) => (demo ? setDemoName(name) : updateName(name))}
        onResetPassword={() => requestPasswordReset(profile.email)}
      />

      <section className="set-card" aria-labelledby="set-look">
        <h2 id="set-look">Appearance</h2>
        <Choice label="Theme" options={THEMES} value={theme} onPick={(t) => setPrefs({ theme: t })} />
      </section>

      <section className="set-card" aria-labelledby="set-date">
        <h2 id="set-date">Day and date format</h2>
        <p className="date-preview" role="status">{writeDate(today, date)}</p>
        <Choice label="Common formats" options={PRESETS.map((p) => [p.name, p.name] as const)} value={preset?.name ?? null} onPick={(n) => setDate(PRESETS.find((p) => p.name === n)!.format)} />
        <Choice label="Order" options={ORDERS} value={date.order} onPick={(order) => setDate({ order })} />
        <Choice label="Month" options={[['number', today.slice(5, 7)], ['short', monthName('short')], ['long', monthName('long')]]} value={date.month} onPick={(month) => setDate({ month })} />
        <Choice label="Year" options={[['full', today.slice(0, 4)], ['short', today.slice(2, 4)]]} value={date.year} onPick={(year) => setDate({ year })} />
        <Choice label="Between the parts" options={SEPARATORS} value={date.sep} onPick={(sep) => setDate({ sep })} />
        <Choice label="Day of the week" options={[['none', 'Hidden'], ['short', dayName('short')], ['long', dayName('long')]]} value={date.weekday} onPick={(weekday) => setDate({ weekday })} />
        {date.weekday !== 'none' && (
          <Choice label="Where the day goes" options={[['before', sample({ place: 'before' }, true)], ['after', sample({ place: 'after' }, true)]]} value={date.place} onPick={(place) => setDate({ place })} />
        )}
        <p className="hint">Theme and date format are remembered on this browser. Where space is short, the calendar leaves out the year.</p>
      </section>

      <ExportCard />

      <section className="set-card" aria-labelledby="set-out">
        <h2 id="set-out">Log out</h2>
        <p className="hint">{demo ? 'There is no account to log out of here.' : `You’re logged in as ${profile.email}. Your tasks stay saved.`}</p>
        <div><button type="button" className="btn btn-danger" disabled={demo || leaving} onClick={() => void leave()}>{leaving ? 'Logging out…' : 'Log out'}</button></div>
      </section>
    </main>
  )
}

const now = () => new Date(`${todayIst()}T00:00:00Z`)
const monthName = (month: 'short' | 'long') => new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', month }).format(now())
const dayName = (weekday: 'short' | 'long') => new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', weekday }).format(now())
