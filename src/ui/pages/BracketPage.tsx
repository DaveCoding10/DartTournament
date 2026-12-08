import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { koRoundName, type ResolvedMatch, type TournamentView } from '../../domain/tournament'
import type { ID } from '../../domain/types'
import { useTournamentView } from '../../store/StoreContext'
import { MatchCard, TournamentTabs } from '../components'
import { dateDe } from '../format'

/** Maße des Baums in Pixeln */
const W = 250 // Breite einer Spielkarte
const H = 112 // Höhe einer Spielkarte
const ROW_GAP = 18 // Abstand der Karten in der ersten Runde
const COL_GAP = 64 // Abstand der Runden (hier laufen die Linien)
const HEAD = 40 // Platz für die Rundennamen
const CHAMP_W = 220
const THIRD_GAP = 64

function participantName(tv: TournamentView, id: ID | null | undefined) {
  return id ? (tv.t.participants.find((p) => p.id === id)?.name ?? '?') : null
}

/** Runde, die gerade gespielt wird (erste mit offenen Spielen) */
function currentRound(ko: ResolvedMatch[]): number | null {
  const open = ko.filter((m) => m.status !== 'done' && m.status !== 'bye')
  if (!open.length) return null
  const started = open.filter((m) => m.status === 'live' || m.status === 'ready')
  return Math.min(...(started.length ? started : open).map((m) => m.plan.round))
}

function useWindowSize() {
  const [size, setSize] = useState(() => [window.innerWidth, window.innerHeight])
  useEffect(() => {
    const on = () => setSize([window.innerWidth, window.innerHeight])
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return size
}

export function BracketTree({ tv, fit = false }: { tv: TournamentView; fit?: boolean }) {
  const ko = tv.matches.filter((m) => m.plan.stage === 'ko')
  const third = tv.matches.find((m) => m.plan.stage === 'third')
  const [vw, vh] = useWindowSize()
  const rounds = ko.length ? Math.max(...ko.map((m) => m.plan.round)) + 1 : 0
  const byRound = Array.from({ length: rounds }, (_, r) => ko.filter((m) => m.plan.round === r).sort((a, b) => a.plan.index - b.plan.index))

  // Position jeder Karte: erste Runde untereinander, danach mittig zwischen den beiden Vorgängern
  const pos: Record<ID, { x: number; y: number }> = {}
  byRound.forEach((ms, r) => {
    ms.forEach((m, i) => {
      const x = r * (W + COL_GAP)
      const from = [m.plan.a, m.plan.b].flatMap((s) => (s.kind === 'winner' && pos[s.matchId] ? [pos[s.matchId].y] : []))
      const y = r === 0 || from.length === 0 ? HEAD + i * (H + ROW_GAP) + H / 2 : from.reduce((a, b) => a + b, 0) / from.length
      pos[m.plan.id] = { x, y }
    })
  })
  const final = byRound[rounds - 1]?.[0]
  const finalPos = final ? pos[final.plan.id] : { x: 0, y: HEAD + H / 2 }
  const thirdPos = third ? { x: finalPos.x, y: finalPos.y + H + THIRD_GAP } : null
  const champX = rounds * (W + COL_GAP)
  const width = champX + CHAMP_W
  const firstCount = byRound[0]?.length ?? 1
  const height = Math.max(HEAD + firstCount * (H + ROW_GAP) - ROW_GAP, thirdPos ? thirdPos.y + H / 2 : 0, finalPos.y + 70) + 4

  // Verbindungslinien: vom Vorgänger zum Spiel, in das der Sieger einzieht
  const lines: { d: string; on: boolean; key: string }[] = []
  for (const m of ko) {
    const p = pos[m.plan.id]
    for (const s of [m.plan.a, m.plan.b]) {
      if (s.kind !== 'winner') continue
      const c = pos[s.matchId]
      if (!c) continue
      const child = tv.byId[s.matchId]
      const mid = c.x + W + COL_GAP / 2
      lines.push({
        key: `${s.matchId}-${m.plan.id}`,
        d: `M ${c.x + W} ${c.y} H ${mid} V ${p.y} H ${p.x}`,
        on: !!child?.winner,
      })
    }
  }
  if (final) lines.push({ key: 'champ', d: `M ${finalPos.x + W} ${finalPos.y} H ${champX}`, on: !!final.winner })
  lines.sort((a, b) => Number(a.on) - Number(b.on))

  const cur = currentRound(ko)
  const champion = participantName(tv, final?.winner)
  const scale = fit ? Math.min(2, (vw - 64) / width, (vh - 150) / height) : 1

  return (
    <div style={{ width: width * scale, height: height * scale }}>
      <div className="bk" style={{ width, height, transform: scale !== 1 ? `scale(${scale})` : undefined }}>
        <svg className="bk-lines" width={width} height={height} aria-hidden="true">
          {lines.map((l) => (
            <path key={l.key} d={l.d} className={l.on ? 'on' : ''} />
          ))}
        </svg>
        {byRound.map((ms, r) => (
          <h2 key={r} className={`bk-head col-title ${r === cur ? 'current' : ''}`} style={{ left: r * (W + COL_GAP), width: W }}>
            {koRoundName(ms.length)}
          </h2>
        ))}
        {ko.map((m) => (
          <div
            key={m.plan.id}
            className={`bk-node ${m.status === 'bye' ? 'bye' : ''}`}
            style={{ left: pos[m.plan.id].x, top: pos[m.plan.id].y - H / 2, width: W, height: H }}
          >
            <MatchCard tv={tv} m={m} />
          </div>
        ))}
        {third && thirdPos && (
          <>
            <h2 className="bk-head col-title" style={{ left: thirdPos.x, top: thirdPos.y - H / 2 - 30, width: W }}>
              Spiel um Platz 3
            </h2>
            <div className="bk-node" style={{ left: thirdPos.x, top: thirdPos.y - H / 2, width: W, height: H }}>
              <MatchCard tv={tv} m={third} />
            </div>
          </>
        )}
        {final && (
          <div className={`bk-champ ${champion ? 'has' : ''}`} style={{ left: champX, top: finalPos.y - 50, width: CHAMP_W, height: 100 }}>
            <span className="label" style={{ margin: 0 }}>
              Turniersieger
            </span>
            <strong>{champion ?? 'steht noch aus'}</strong>
          </div>
        )}
      </div>
    </div>
  )
}

function BracketView({ tv }: { tv: TournamentView }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [full, setFull] = useState(false)
  useEffect(() => {
    const on = () => setFull(!!wrapRef.current && document.fullscreenElement === wrapRef.current)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])
  const canFull = typeof document !== 'undefined' && document.fullscreenEnabled
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    else wrapRef.current?.requestFullscreen().catch(() => {})
  }
  const groupsOpen = tv.t.settings.format === 'groups' && tv.t.groups.some((g) => !tv.groupComplete[g.id])

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">{dateDe(tv.t.date, true)}</p>
          <h1>{tv.t.name}</h1>
        </div>
      </div>
      <TournamentTabs tv={tv} />
      <div ref={wrapRef} className={`bracket-view ${full ? 'is-full' : ''}`}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ margin: 0 }}>{full ? tv.t.name : tv.t.settings.format === 'groups' ? 'K.O.-Runde' : 'Turnierbaum'}</h2>
            {groupsOpen && (
              <p className="muted" style={{ margin: '4px 0 0', fontSize: 14 }}>
                Die K.O.-Runde beginnt nach der Gruppenphase – die Plätze füllen sich, sobald eine Gruppe abgeschlossen ist.
              </p>
            )}
          </div>
          {canFull && (
            <button type="button" className="btn" onClick={toggleFull}>
              {full ? 'Vollbild beenden' : 'Vollbild'}
            </button>
          )}
        </div>
        <div className="bracket-scroll">
          <BracketTree tv={tv} fit={full} />
        </div>
      </div>
    </main>
  )
}

export function BracketPage() {
  const { id = '' } = useParams()
  const { tv } = useTournamentView(id)
  if (tv === undefined) return <div className="page-loading">Lade Turnierbaum …</div>
  if (tv === null || tv.t.settings.format === 'league')
    return (
      <main className="page">
        <h1>{tv === null ? 'Turnier nicht gefunden' : 'Kein Turnierbaum'}</h1>
        {tv && <p>Bei „Jeder gegen jeden“ gibt es keinen Turnierbaum – der Stand steht in der Tabelle.</p>}
        <Link to={tv ? `/t/${tv.t.id}` : '/'}>{tv ? 'Zum Turnierplan' : 'Zur Übersicht'}</Link>
      </main>
    )
  return <BracketView tv={tv} />
}
