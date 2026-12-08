import { Link, useParams } from 'react-router-dom'
import { MAX_BOARDS } from '../../domain/boards'
import { koRoundName, type TournamentView } from '../../domain/tournament'
import { useAuth, useStore, useTournamentView } from '../../store/StoreContext'
import { MatchCard, reportSaveError, Stepper } from '../components'
import { dateDe, fmt2, FORMAT_LABEL, matchSummary } from '../format'

function name(tv: TournamentView, id: string) {
  return tv.t.participants.find((p) => p.id === id)?.name ?? '?'
}

function Standings({ tv, groupId, qualifiers }: { tv: TournamentView; groupId: string; qualifiers: number }) {
  const rows = tv.standings[groupId] ?? []
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th className="c">#</th>
            <th>{tv.t.mode === 'team' ? 'Team' : 'Spieler'}</th>
            <th className="c">Sp.</th>
            <th className="c">S</th>
            <th className="c">N</th>
            <th className="c">Legs</th>
            <th className="c">Diff.</th>
            <th className="c">Punkte</th>
            <th className="r">Ø</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.participantId} className={i < qualifiers ? 'qualified' : ''}>
              <td className="c muted">{i + 1}</td>
              <td style={{ fontWeight: 600 }}>{name(tv, r.participantId)}</td>
              <td className="c">{r.played}</td>
              <td className="c">{r.won}</td>
              <td className="c">{r.lost}</td>
              <td className="c">
                {r.legsFor} : {r.legsAgainst}
              </td>
              <td className="c">{r.legsFor - r.legsAgainst > 0 ? `+${r.legsFor - r.legsAgainst}` : r.legsFor - r.legsAgainst}</td>
              <td className="c" style={{ fontWeight: 700 }}>
                {r.points}
              </td>
              <td className="r">{r.avg ? fmt2(r.avg) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function GroupSection({ tv }: { tv: TournamentView }) {
  const league = tv.t.settings.format === 'league'
  const q = league ? 0 : tv.t.settings.qualifiersPerGroup
  return (
    <>
      {tv.t.groups.map((g) => {
        const ms = tv.matches.filter((m) => m.plan.groupId === g.id)
        const rounds = [...new Set(ms.map((m) => m.plan.round))]
        return (
          <section key={g.id} className="card stack" aria-labelledby={`g-${g.id}`}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
              <h2 id={`g-${g.id}`}>{league ? 'Tabelle' : g.name}</h2>
              {!league && (
                <span className="muted" style={{ fontSize: 13 }}>
                  Die ersten {q} (markiert) kommen weiter · {tv.groupComplete[g.id] ? 'Gruppe abgeschlossen' : 'läuft'}
                </span>
              )}
            </div>
            <Standings tv={tv} groupId={g.id} qualifiers={q} />
            {rounds.map((r) => (
              <div key={r} className="stack" style={{ gap: 10 }}>
                <h3 className="col-title">Spieltag {r + 1}</h3>
                <div className="match-grid">
                  {ms
                    .filter((m) => m.plan.round === r)
                    .map((m) => (
                      <MatchCard key={m.plan.id} tv={tv} m={m} compact />
                    ))}
                </div>
              </div>
            ))}
          </section>
        )
      })}
    </>
  )
}

function Bracket({ tv }: { tv: TournamentView }) {
  const ko = tv.matches.filter((m) => m.plan.stage === 'ko')
  const third = tv.matches.find((m) => m.plan.stage === 'third')
  const rounds = [...new Set(ko.map((m) => m.plan.round))].sort((a, b) => a - b)
  const last = rounds[rounds.length - 1]
  return (
    <section className="card stack" aria-labelledby="bracket">
      <h2 id="bracket">{tv.t.settings.format === 'groups' ? 'K.O.-Runde' : 'Turnierbaum'}</h2>
      <div style={{ overflowX: 'auto' }}>
        <div className="bracket">
          {rounds.map((r) => {
            const ms = ko.filter((m) => m.plan.round === r)
            return (
              <div key={r} className="bracket-col">
                <h3 className="col-title">{koRoundName(ms.length)}</h3>
                <div className="col-body" style={r === last ? { justifyContent: 'center' } : undefined}>
                  {ms.map((m) => (
                    <MatchCard key={m.plan.id} tv={tv} m={m} />
                  ))}
                  {r === last && third && (
                    <div style={{ marginTop: 24 }}>
                      <MatchCard tv={tv} m={third} />
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function BoardsSection({ tv }: { tv: TournamentView }) {
  const store = useStore()
  const { canEdit } = useAuth()
  const { slots, queue, count } = tv.boards
  const setCount = (n: number) => {
    const boards = Math.max(1, Math.min(MAX_BOARDS, n))
    if (boards === count) return
    store.saveTournament({ ...tv.t, settings: { ...tv.t.settings, boards }, updatedAt: Date.now() }).catch(reportSaveError)
  }
  return (
    <section className="stack" aria-labelledby="boards">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 id="boards">{count > 1 ? 'Boards' : 'Jetzt & als Nächstes'}</h2>
          <span className="muted num" style={{ fontSize: 14 }}>
            {tv.done} von {tv.total} Spielen gespielt
          </span>
        </div>
        {canEdit && (
          <Stepper
            label="Dartscheiben"
            display={`${count} ${count === 1 ? 'Board' : 'Boards'}`}
            decLabel="Ein Board weniger"
            incLabel="Ein Board mehr"
            onDec={() => setCount(count - 1)}
            onInc={() => setCount(count + 1)}
          />
        )}
      </div>
      <div className="boards-grid">
        {slots.map((slot) => {
          const m = slot.live ?? slot.next
          return (
            <div key={slot.board} className={`board-card ${slot.live ? 'is-live' : ''}`}>
              <div className="board-title">
                <strong>Board {slot.board}</strong>
                <span className="muted" style={{ fontSize: 13 }}>
                  {slot.live ? 'läuft' : slot.next ? 'als Nächstes' : 'frei'}
                </span>
              </div>
              {m ? <MatchCard tv={tv} m={m} showBoard={false} /> : <div className="free">Gerade kein Spiel bereit – es wird auf andere Ergebnisse gewartet.</div>}
            </div>
          )
        })}
      </div>
      {queue.length > 0 && (
        <div className="stack" style={{ gap: 10 }}>
          <h3 className="col-title">Danach ({queue.length})</h3>
          <div className="match-grid">
            {queue.slice(0, 6).map((m) => (
              <MatchCard key={m.plan.id} tv={tv} m={m} compact />
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

export function TournamentPage() {
  const { id = '' } = useParams()
  const { tv } = useTournamentView(id)
  if (tv === undefined) return <div className="page-loading">Lade Turnier …</div>
  if (tv === null)
    return (
      <main className="page">
        <h1>Turnier nicht gefunden</h1>
        <Link to="/">Zur Übersicht</Link>
      </main>
    )

  const placeLabel = (rank: number) => (rank === 1 ? 'Sieger' : `${rank}. Platz`)

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">{dateDe(tv.t.date, true)}</p>
          <h1>{tv.t.name}</h1>
          <p className="subtitle">
            {tv.t.mode === 'team' ? 'Zweier-Teams' : 'Einzel'} · {FORMAT_LABEL[tv.t.settings.format]} · {matchSummary(tv.t.settings)}
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <Link className="btn" to={`/t/${tv.t.id}/statistik`}>
            Statistiken
          </Link>
          <a className="btn" href={`#/t/${tv.t.id}/tv`} target="_blank" rel="noreferrer">
            TV-Ansicht öffnen
          </a>
        </div>
      </div>

      {tv.finished && tv.placements.length > 0 && (
        <section className="card stack" aria-labelledby="final">
          <h2 id="final">Endstand</h2>
          <div className="podium">
            {tv.placements.slice(0, 4).map((p) => (
              <div key={p.participantId} className="place">
                <span className="rank">{placeLabel(p.rank)}</span>
                <span style={{ fontSize: 20, fontWeight: 700 }}>{name(tv, p.participantId)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {!tv.finished && <BoardsSection tv={tv} />}

      {tv.t.groups.length > 0 && <GroupSection tv={tv} />}
      {tv.t.settings.format !== 'league' && <Bracket tv={tv} />}
    </main>
  )
}
