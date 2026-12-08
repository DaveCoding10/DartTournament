import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth, useStore } from '../../store/StoreContext'

export function LoginPage() {
  const store = useStore()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (store.kind === 'local') {
    return (
      <main className="page">
        <h1>Anmelden</h1>
        <p className="muted">Im lokalen Modus ist keine Anmeldung nötig.</p>
      </main>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await store.signIn(email.trim(), password)
      navigate('/')
    } catch {
      setError('Anmeldung fehlgeschlagen. Bitte E-Mail und Passwort prüfen.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="page" style={{ maxWidth: 520 }}>
      <div>
        <p className="eyebrow">Veranstalter</p>
        <h1>Anmelden</h1>
        <p className="subtitle">
          Nur angemeldete Veranstalter können Turniere anlegen und Punkte eingeben. Alle anderen sehen den Spielstand live.
        </p>
      </div>
      {user ? (
        <p className="banner">Du bist angemeldet als {user.email}.</p>
      ) : (
        <form className="card stack" onSubmit={submit}>
          <div className="field">
            <label className="label" htmlFor="email">
              E-Mail
            </label>
            <input id="email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="field">
            <label className="label" htmlFor="pw">
              Passwort
            </label>
            <input
              id="pw"
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="btn primary big" type="submit" disabled={busy}>
            {busy ? 'Melde an …' : 'Anmelden'}
          </button>
        </form>
      )}
    </main>
  )
}
