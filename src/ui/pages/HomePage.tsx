import { Link } from 'react-router-dom'
import { allTimeStats, type TournamentView } from '../../domain/tournament'
import { useAllTournamentViews, useAuth, useStore } from '../../store/StoreContext'
import { MatchCard, reportSaveError } from '../components'
import { dateDe, FORMAT_LABEL, matchSummary } from '../format'
import { recordTiles } from '../records'

function nextMatch(tv: TournamentView) {
  return tv.matches.find((m) => m.status === 'live') ?? tv.matches.find((m) => m.status === 'ready')
}

function CurrentTournament({ tv, canEdit }: { tv: TournamentView; canEdit: boolean }) {
  const live = tv.matches.filter((m) => m.status === 'live')
  const ready = tv.matches.filter((m) => m.status === 'ready').slice(0, Math.max(1, 2 - live.length))
  const next = nextMatch(tv)
  const pctDone = tv.total ? Math.round((tv.done / tv.total) * 100) : 0
  return (
    <section className="card grow stack" aria-labelledby="current">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <span className="pill live">
          <span className="dot" />
          Läuft
        </span>
        <span className="muted">{dateDe(tv.t.date, true)}</span>
      </div>
      <div>
        <h2 id="current" style={{ fontSize: 30 }}>
          {tv.t.name}
        </h2>
        <p className="subtitle">
          {tv.t.mode === 'team' ? 'Zweier-Teams' : 'Einzel'} · {FORMAT_LABEL[tv.t.settings.format]} · {tv.t.participants.length}{' '}
          {tv.t.mode === 'team' ? 'Teams' : 'Spieler'} · {matchSummary(tv.t.settings)}
        </p>
      </div>
      <div className="stack" style={{ gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
          <span className="muted">Fortschritt</span>
          <span className="num" style={{ fontWeight: 600 }}>
            {tv.done} von {tv.total} Spielen
          </span>
        </div>
        <div className="progress" role="progressbar" aria-valuenow={pctDone} aria-valuemin={0} aria-valuemax={100} aria-label="Turnierfortschritt">
          <div style={{ width: `${pctDone}%` }} />
        </div>
      </div>
      {live.length + ready.length > 0 && (
        <div className="match-grid">
          {[...live, ...ready].map((m) => (
            <MatchCard key={m.plan.id} tv={tv} m={m} />
          ))}
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        {next && (
          <Link className="btn primary" to={`/t/${tv.t.id}/spiel/${next.plan.id}`}>
            {canEdit ? 'Weiterspielen' : 'Live zuschauen'}
          </Link>
        )}
        <Link className="btn" to={`/t/${tv.t.id}`}>
          Turnierplan ansehen
        </Link>
      </div>
    </section>
  )
}

export function HomePage() {
  const views = useAllTournamentViews()
  const store = useStore()
  const { canEdit } = useAuth()

  if (!views) return <div className="page-loading">Lade Turniere …</div>

  const current = views.find((v) => !v.finished)
  const records = recordTiles(allTimeStats(views, 'player')).slice(0, 4)

  const remove = (tv: TournamentView) => {
    if (window.confirm(`„${tv.t.name}“ mit allen Spielen und Statistiken endgültig löschen?`)) store.deleteTournament(tv.t.id).catch(reportSaveError)
  }

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">Übersicht</p>
          <h1>Turniere</h1>
        </div>
        {canEdit ? (
          <Link className="btn primary big" to="/neu">
            + Neues Turnier
          </Link>
        ) : (
          <Link className="btn" to="/anmelden">
            Zum Anlegen als Veranstalter anmelden
          </Link>
        )}
      </div>

      {views.length === 0 ? (
        <div className="empty stack" style={{ alignItems: 'center' }}>
          <p style={{ margin: 0 }}>Noch keine Turniere. Lege das erste an!</p>
          {canEdit && (
            <Link className="btn primary" to="/neu">
              Neues Turnier erstellen
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="row">
            {current && <CurrentTournament tv={current} canEdit={canEdit} />}
            {records.length > 0 && (
              <section className="card side stack" aria-labelledby="records">
                <h2 id="records">Allzeit-Rekorde</h2>
                {records.map((r) => (
                  <div
                    key={r.label}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, paddingBottom: 12, borderBottom: '1px solid var(--border)' }}
                  >
                    <div>
                      <div className="muted" style={{ fontSize: 13 }}>
                        {r.label}
                      </div>
                      <div style={{ fontWeight: 600 }}>{r.who}</div>
                    </div>
                    <span className="display num" style={{ fontSize: 26, fontWeight: 700, color: 'var(--hl)' }}>
                      {r.value}
                    </span>
                  </div>
                ))}
                <Link to="/statistik" style={{ fontWeight: 600 }}>
                  Alle Statistiken
                </Link>
              </section>
            )}
          </div>

          <section className="stack" aria-labelledby="all">
            <h2 id="all">Alle Turniere</h2>
            <div className="table-wrap">
              <table style={{ minWidth: 820 }}>
                <thead>
                  <tr>
                    <th>Turnier</th>
                    <th>Datum</th>
                    <th>Modus</th>
                    <th>Format</th>
                    <th>Teilnehmer</th>
                    <th>Sieger</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">Aktionen</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {views.map((tv) => (
                    <tr key={tv.t.id}>
                      <td style={{ fontWeight: 600 }}>
                        <Link to={`/t/${tv.t.id}`} style={{ color: 'var(--text)' }}>
                          {tv.t.name}
                        </Link>
                      </td>
                      <td className="num">{dateDe(tv.t.date)}</td>
                      <td>{tv.t.mode === 'team' ? 'Zweier-Teams' : 'Einzel'}</td>
                      <td>{FORMAT_LABEL[tv.t.settings.format]}</td>
                      <td>
                        {tv.t.participants.length} {tv.t.mode === 'team' ? 'Teams' : 'Spieler'}
                      </td>
                      <td>{tv.champion ? tv.t.participants.find((p) => p.id === tv.champion)?.name : '–'}</td>
                      <td>{tv.finished ? <span className="pill done">Beendet</span> : <span className="pill live">Läuft</span>}</td>
                      <td className="r">
                        <span style={{ display: 'inline-flex', gap: 8 }}>
                          <Link className="btn small" to={`/t/${tv.t.id}`}>
                            Öffnen
                          </Link>
                          {canEdit && (
                            <button type="button" className="btn small danger" onClick={() => remove(tv)} aria-label={`${tv.t.name} löschen`}>
                              Löschen
                            </button>
                          )}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  )
}
