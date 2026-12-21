import { useState, type FormEvent } from 'react'
import { friendlyAuthError } from '../auth/errors'

export interface Profile {
  name: string
  email: string
  photo: string | null
  /** "Email and password", "Google". */
  signIn: string
  /** Already written as a date. */
  since: string | null
  hasPassword: boolean
}

interface Props {
  profile: Profile
  onSaveName: (name: string) => Promise<void>
  onResetPassword: () => Promise<void>
}

/** Who is logged in, with a form to change the name. */
export default function ProfileCard({ profile, onSaveName, onResetPassword }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)
  const { name, email, photo } = profile

  async function run(job: () => Promise<void>, done: string) {
    setBusy(true)
    setResult(null)
    try {
      await job()
      setResult({ ok: true, text: done })
      return true
    } catch (e) {
      setResult({ ok: false, text: friendlyAuthError(e) ?? 'Something went wrong. Please try again.' })
      return false
    } finally {
      setBusy(false)
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (await run(() => onSaveName((draft ?? '').trim()), 'Profile saved.')) setDraft(null)
  }

  return (
    <section className="set-card" aria-labelledby="set-profile">
      <h2 id="set-profile">Profile</h2>
      <div className="who">
        <span className="avatar" aria-hidden="true">
          {photo ? <img src={photo} alt="" referrerPolicy="no-referrer" /> : (name || email || '?').charAt(0).toUpperCase()}
        </span>
        <div>
          <strong>{name || 'No name yet'}</strong>
          <span>{email}</span>
        </div>
      </div>
      {draft === null ? (
        <>
          <dl className="detail">
            <dt>Sign-in</dt><dd>{profile.signIn}</dd>
            {profile.since && <><dt>Joined</dt><dd>{profile.since}</dd></>}
          </dl>
          <div className="set-actions">
            <button type="button" className="btn" disabled={busy} onClick={() => { setResult(null); setDraft(name) }}>Edit profile</button>
            {profile.hasPassword && (
              <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => void run(onResetPassword, `We sent a link to ${email}. Open it to choose a new password.`)}>Change password</button>
            )}
          </div>
        </>
      ) : (
        <form onSubmit={(e) => void save(e)}>
          <div className="field">
            <label htmlFor="p-name">Name</label>
            <div className="field-box"><input id="p-name" value={draft} maxLength={60} autoFocus autoComplete="name" onChange={(e) => setDraft(e.target.value)} /></div>
            <p className="hint">Your email is how you log in, so it can’t be changed here.</p>
          </div>
          <div className="set-actions">
            <button type="submit" className="btn btn-primary" disabled={busy || !draft.trim() || draft.trim() === name}>{busy ? 'Saving…' : 'Save'}</button>
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => { setResult(null); setDraft(null) }}>Cancel</button>
          </div>
        </form>
      )}
      {result && <p className={`notice ${result.ok ? 'notice-success' : 'notice-error'}`} role={result.ok ? 'status' : 'alert'}>{result.text}</p>}
    </section>
  )
}
