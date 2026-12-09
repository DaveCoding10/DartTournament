import { Link, useParams } from 'react-router-dom'
import { alternativesFor, MAX_BOARDS, type BoardSlot } from '../../domain/boards'
import { koRoundName, type TournamentView } from '../../domain/tournament'
import { useAuth, useStore, useTournamentView } from '../../store/StoreContext'
import type { BoardChange } from '../../store/types'
import { MatchCard, reportSaveError, sideName, Stepper, TournamentTabs } from '../components'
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

/** Kurzer Stand der K.O.-Runde mit Link zum Turnierbaum */
function KoSection({ tv }: { tv: TournamentView }) {
  const ko = tv.matches.filter((m) => m.plan.stage === 'ko' || m.plan.stage === 'third')
  const open = ko.filter((m) => m.status !== 'done' && m.status !== 'bye')
  const started = open.filter((m) => m.status === 'live' || m.status === 'ready')
  const groups = tv.t.settings.format === 'groups'
  const firstCount = ko.filter((m) => m.plan.stage === 'ko' && m.plan.round === 0).length
  const round = started.length ? Math.min(...started.map((m) => m.plan.round)) : null
  // Spiel um Platz 3 vor dem Finale
  const current = (round === null ? [] : started.filter((m) => m.plan.round === round || (m.plan.stage === 'third' && m.plan.round - 1 === round))).sort(
    (a, b) => Number(a.plan.stage === 'ko') - Number(b.plan.stage === 'ko') || a.plan.index - b.plan.index,
  )
  const roundSize = (r: number) => ko.filter((m) => m.plan.stage === 'ko' && m.plan.round === r).length
  const roundName = [...new Set(current.map((m) => (m.plan.stage === 'third' ? 'Spiel um Platz 3' : koRoundName(roundSize(m.plan.round)))))].join(' und ')
  const doneCount = ko.filter((m) => m.status === 'done').length
  const playable = ko.filter((m) => m.status !== 'bye').length
  const text = tv.champion
    ? `Turniersieger: ${name(tv, tv.champion)}`
    : current.length
      ? `Jetzt: ${roundName} · ${doneCount} von ${playable} K.O.-Spielen gespielt`
      : groups
        ? `Beginnt nach der Gruppenphase (${koRoundName(firstCount)})`
        : `${doneCount} von ${playable} Spielen gespielt`
  return (
    <section className="card" aria-labelledby="ko">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div>
          <h2 id="ko">{groups ? 'K.O.-Runde' : 'Turnierbaum'}</h2>
          <span className="muted" style={{ fontSize: 14 }}>
            {text}
          </span>
        </div>
        <Link className="btn primary" to={`/t/${tv.t.id}/baum`}>
          Turnierbaum öffnen
        </Link>
      </div>
    </section>
  )
}

/** Anderes bereites Spiel auf dieses Board holen */
function SwapMatch({ tv, board }: { tv: TournamentView; board: number }) {
  const store = useStore()
  const options = alternativesFor(tv.boards, board)
  if (!options.length) return null
  const planned = tv.boards.slots[board - 1]?.next
  const choose = (matchId: string) => {
    if (!matchId) return
    const changes: BoardChange[] = [{ matchId, board }]
    if (planned) changes.push({ matchId: planned.plan.id, board: null })
    store.setMatchBoards(tv.t.id, changes).catch(reportSaveError)
  }
  const who = (m: (typeof options)[number]) => `${sideName(tv, m.a, m.plan.a)} – ${sideName(tv, m.b, m.plan.b)}`
  return (
    <label className="board-swap">
      <span className="muted">{tv.boards.count > 1 ? `Anderes Spiel auf Board ${board}:` : 'Anderes Spiel vorziehen:'}</span>
      <select className="input" value="" onChange={(e) => choose(e.target.value)}>
        <option value="">{planned ? 'Spiel tauschen …' : 'Spiel wählen …'}</option>
        {options.map((m) => (
          <option key={m.plan.id} value={m.plan.id}>
            {m.plan.label}: {who(m)}
          </option>
        ))}
      </select>
    </label>
  )
}

/** Große Karte für ein Board: wer spielt (bzw. als Nächstes), Spielstand, Knopf zum Spiel */
function BoardCard({ tv, slot, canEdit, single }: { tv: TournamentView; slot: BoardSlot; canEdit: boolean; single: boolean }) {
  const m = slot.live ?? slot.next
  const v = m?.view
  const live = !!slot.live && !!v?.started
  const won = v ? (v.withSets ? v.setsWon : v.legsWonTotal) : [0, 0]
  return (
    <article className={`board-card big ${slot.live ? 'is-live' : slot.next ? 'is-next' : 'is-free'}`} aria-label={`Board ${slot.board}`}>
      <header className="board-head">
        <span className="board-no">{single ? (slot.live ? 'Läuft gerade' : slot.next ? 'Als Nächstes' : 'Gerade frei') : `Board ${slot.board}`}</span>
        {single ? null : slot.live ? (
          <span className="pill live">
            <span className="dot" />
            Läuft
          </span>
        ) : slot.next ? (
          <span className="pill next">Als Nächstes</span>
        ) : (
          <span className="pill">Frei</span>
        )}
      </header>
      {m ? (
        <>
          <span className="bm-label">{m.plan.label}</span>
          <div className={`bm ${live ? 'is-live' : ''}`}>
            {live && (
              <div className="bm-cols" aria-hidden="true">
                <span />
                <span>{v!.withSets ? 'Sätze' : 'Legs'}</span>
                <span>Rest</span>
              </div>
            )}
            {([0, 1] as const).map((side) => (
              <div key={side} className="bm-side">
                {side === 1 && !live && <span className="bm-vs">gegen</span>}
                <div className={`bm-row ${live && v!.turn === side ? 'turn' : ''}`}>
                  <span className="bm-name">{sideName(tv, side === 0 ? m.a : m.b, side === 0 ? m.plan.a : m.plan.b)}</span>
                  {live && <span className="bm-legs num">{won[side]}</span>}
                  {live && <span className="bm-rest num">{v!.remaining[side]}</span>}
                </div>
              </div>
            ))}
          </div>
          <Link className={`btn big ${slot.live ? '' : 'primary'} bm-go`} to={`/t/${tv.t.id}/spiel/${m.plan.id}`}>
            {slot.live ? (canEdit ? 'Zum Spiel' : 'Live ansehen') : canEdit ? 'Spiel starten' : 'Zum Spiel'}
          </Link>
        </>
      ) : (
        <p className="free">Gerade kein Spiel bereit – es wird auf andere Ergebnisse gewartet.</p>
      )}
      {canEdit && !slot.live && <SwapMatch tv={tv} board={slot.board} />}
    </article>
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
        {slots.map((slot) => (
          <BoardCard key={slot.board} tv={tv} slot={slot} canEdit={canEdit} single={count === 1} />
        ))}
      </div>
      {queue.length > 0 && (
        <div className="stack" style={{ gap: 10 }}>
          <h3 className="col-title">Danach ({queue.length})</h3>
          <div className="match-grid">
            {queue.slice(0, 6).map((m) => (
              <MatchCard key={m.plan.id} tv={tv} m={m} />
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

  // Sobald die Gruppenphase vorbei ist, steht die K.O.-Runde oben
  const koFirst = tv.t.settings.format === 'ko' || (tv.t.settings.format === 'groups' && tv.t.groups.every((g) => tv.groupComplete[g.id]))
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
      </div>
      <TournamentTabs tv={tv} />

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

      {koFirst && <KoSection tv={tv} />}
      {tv.t.groups.length > 0 && <GroupSection tv={tv} />}
      {tv.t.settings.format !== 'league' && !koFirst && <KoSection tv={tv} />}
    </main>
  )
}
