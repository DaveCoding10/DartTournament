import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { checkoutRoute, dartLabel } from '../../domain/darts'
import { addMatch, average, emptyLine } from '../../domain/stats'
import { koRoundName, type ResolvedMatch, type TournamentView } from '../../domain/tournament'
import type { Side } from '../../domain/types'
import { useTournamentView } from '../../store/StoreContext'
import { Logo, MatchCard } from '../components'
import { fmt2 } from '../format'

const pname = (tv: TournamentView, id: string | null | undefined) => tv.t.participants.find((p) => p.id === id)?.name ?? '?'

function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 15000)
    return () => window.clearInterval(t)
  }, [])
  return <span className="num">{now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span>
}

function Board({ tv, m }: { tv: TournamentView; m: ResolvedMatch }) {
  const v = m.view!
  const out = tv.t.settings.match.outMode
  const won = v.withSets ? v.setsWon : v.legsWonTotal
  const side = (s: Side) => {
    const line = emptyLine('', '')
    addMatch(line, v, s, null, false)
    const active = v.turn === s
    const route = checkoutRoute(v.remaining[s], out, 3)
    const id = s === 0 ? m.a : m.b
    const part = tv.t.participants.find((p) => p.id === id)
    const thrower = active && part && part.playerIds.length > 1 ? tv.t.players.find((p) => p.id === v.currentPlayer)?.name : null
    return (
      <div style={{ textAlign: s === 0 ? 'left' : 'right', minWidth: 0 }}>
        <div className="name" style={{ color: active ? 'var(--accent)' : undefined, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {active ? (s === 0 ? '▶ ' : '') : ''}
          {part?.name}
          {active && s === 1 ? ' ◀' : ''}
        </div>
        <div className="muted" style={{ fontSize: 20, minHeight: 28 }}>
          {thrower ? `Am Wurf: ${thrower}` : ' '}
        </div>
        <div className="rem" style={{ color: active ? 'var(--text)' : 'var(--text2)' }}>
          {v.remaining[s]}
        </div>
        <div style={{ fontSize: 22, minHeight: 32, marginTop: 8, color: 'var(--hl)', fontWeight: 600 }}>
          {route ? route.map(dartLabel).join(' · ') : ' '}
        </div>
        <div className="muted" style={{ fontSize: 20, marginTop: 6 }}>
          Ø {fmt2(average(line))} · 180er {line.t180}
        </div>
      </div>
    )
  }
  const legInfo = v.current ? (v.withSets ? `Satz ${v.current.set + 1} · Leg ${v.current.legInSet + 1}` : `Leg ${v.current.index + 1}`) : ''
  return (
    <section aria-label={m.plan.label} className="stack" style={{ gap: 10 }}>
      <div className="muted" style={{ fontSize: 20, display: 'flex', justifyContent: 'space-between', gap: 12 }}>
        <span>{m.plan.label}</span>
        <span>{legInfo}</span>
      </div>
      <div className="tv-board">
        {side(0)}
        <div className="mid">
          <div>
            {won[0]} : {won[1]}
          </div>
          <div className="muted" style={{ fontSize: 18, fontFamily: 'inherit', fontWeight: 500 }}>
            {v.withSets ? `Sätze · Legs ${v.legsWonInSet[0]}:${v.legsWonInSet[1]}` : 'Legs'}
          </div>
        </div>
        {side(1)}
      </div>
    </section>
  )
}

function MiniTable({ tv, groupId }: { tv: TournamentView; groupId: string }) {
  const rows = tv.standings[groupId] ?? []
  const q = tv.t.settings.format === 'league' ? 0 : tv.t.settings.qualifiersPerGroup
  const g = tv.t.groups.find((x) => x.id === groupId)
  return (
    <div className="card stack" style={{ gap: 8, padding: 20 }}>
      <h2 style={{ fontSize: 22 }}>{tv.t.settings.format === 'league' ? 'Tabelle' : g?.name}</h2>
      <table style={{ fontSize: 18 }}>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.participantId} className={i < q ? 'qualified' : ''}>
              <td className="c muted" style={{ width: 36 }}>
                {i + 1}
              </td>
              <td style={{ fontWeight: 600 }}>{pname(tv, r.participantId)}</td>
              <td className="c muted">
                {r.legsFor}:{r.legsAgainst}
              </td>
              <td className="r" style={{ fontWeight: 700 }}>
                {r.points}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function TvPage() {
  const { id = '' } = useParams()
  const { tv } = useTournamentView(id)

  if (tv === undefined) return <div className="page-loading">Lade …</div>
  if (tv === null)
    return (
      <main className="page">
        <h1>Turnier nicht gefunden</h1>
        <Link to="/">Zur Übersicht</Link>
      </main>
    )

  const live = tv.matches.filter((m) => m.status === 'live' && m.view)
  const ready = tv.matches.filter((m) => m.status === 'ready').slice(0, 4)
  const ko = tv.matches.filter((m) => m.plan.stage === 'ko' || m.plan.stage === 'third')
  const koRound = ko.find((m) => m.status !== 'done' && m.status !== 'bye')?.plan.round
  const koShown = koRound === undefined ? [] : ko.filter((m) => m.plan.round === koRound || (m.plan.stage === 'third' && m.status !== 'done'))

  return (
    <main className="tv">
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <Logo size={40} />
          <h1 style={{ fontSize: 36 }}>{tv.t.name}</h1>
        </div>
        <div className="muted" style={{ fontSize: 22, display: 'flex', gap: 20 }}>
          <span className="num">
            {tv.done} / {tv.total} Spiele
          </span>
          <Clock />
        </div>
      </header>

      {tv.finished && tv.champion && (
        <section className="card" style={{ textAlign: 'center', padding: 48 }}>
          <p className="eyebrow" style={{ fontSize: 20 }}>
            Turniersieger
          </p>
          <p className="display" style={{ fontSize: 'clamp(48px, 8vw, 110px)', fontWeight: 700, margin: 0, color: 'var(--accent)' }}>
            {pname(tv, tv.champion)}
          </p>
          <p className="muted" style={{ fontSize: 24 }}>
            {tv.placements
              .filter((p) => p.rank > 1)
              .slice(0, 3)
              .map((p) => `${p.rank}. ${pname(tv, p.participantId)}`)
              .join('   ·   ')}
          </p>
        </section>
      )}

      {live.length > 0 && live.map((m) => <Board key={m.plan.id} tv={tv} m={m} />)}

      {!tv.finished && live.length === 0 && (
        <p className="banner" style={{ fontSize: 24 }}>
          Gerade läuft kein Spiel.
        </p>
      )}

      {ready.length > 0 && (
        <section className="stack" aria-labelledby="tv-next">
          <h2 id="tv-next" style={{ fontSize: 26 }}>
            Als Nächstes
          </h2>
          <div className="match-grid">
            {ready.map((m) => (
              <div key={m.plan.id} className="card" style={{ padding: 20, fontSize: 22 }}>
                <div className="muted" style={{ fontSize: 16 }}>
                  {m.plan.label}
                </div>
                <strong>{pname(tv, m.a)}</strong> <span className="muted">gegen</span> <strong>{pname(tv, m.b)}</strong>
              </div>
            ))}
          </div>
        </section>
      )}

      {tv.t.groups.length > 0 && !tv.t.groups.every((g) => tv.groupComplete[g.id]) && (
        <section style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }} aria-label="Tabellen">
          {tv.t.groups.map((g) => (
            <MiniTable key={g.id} tv={tv} groupId={g.id} />
          ))}
        </section>
      )}

      {koShown.length > 0 && (
        <section className="stack" aria-labelledby="tv-ko">
          <h2 id="tv-ko" style={{ fontSize: 26 }}>
            {koRoundName(ko.filter((m) => m.plan.stage === 'ko' && m.plan.round === koRound).length)}
          </h2>
          <div className="match-grid">
            {koShown.map((m) => (
              <MatchCard key={m.plan.id} tv={tv} m={m} />
            ))}
          </div>
        </section>
      )}
    </main>
  )
}
