import type { ReactNode } from 'react'
import { koRoundName } from '../domain/tournament'
import type { ID, Participant, Player, Tournament } from '../domain/types'
import { DrawSlot, type DrawStep, type DrawTargetsProps } from './DrawShow'
import { FORMAT_LABEL } from './format'

export interface DrawPlan {
  steps: DrawStep[]
  pot: string[]
  subtitle: string
  renderTargets: (p: DrawTargetsProps) => ReactNode
}

/**
 * Bereitet die Auslosungs-Show vor: In welcher Reihenfolge welche Namen
 * gezogen werden und wo sie landen. Das Ergebnis steht vorher fest
 * (Reihenfolge der Teilnehmer), die Show deckt es Los für Los auf.
 */
export function buildDraw(preview: Tournament, participants: Participant[], players: Player[], teamDraw: boolean): DrawPlan {
  const playerName = (id: ID) => players.find((p) => p.id === id)?.name ?? '?'
  const team = preview.mode === 'team'
  const unit = team ? 'Teams' : 'Spieler'
  const firstRound = preview.plan.filter((m) => m.stage === 'ko' && m.round === 0)
  const format = preview.settings.format
  const entryOf = (src: { kind: string; participantId?: ID | null }) => (src.kind === 'entry' ? (src.participantId ?? null) : undefined)

  // Wohin ein Teilnehmer gelost wird (für die Ansage)
  const targetOf = (pid: ID, i: number): string => {
    if (format === 'groups') return preview.groups.find((g) => g.participantIds.includes(pid))?.name ?? ''
    if (format === 'ko') {
      const m = firstRound.find((x) => entryOf(x.a) === pid || entryOf(x.b) === pid)
      if (!m) return ''
      const bye = entryOf(m.a) === null || entryOf(m.b) === null
      return bye ? `${m.label} · Freilos` : m.label
    }
    return `Startplatz ${i + 1}`
  }

  // Reihenfolge der Lose: im K.O.-Baum von oben nach unten, sonst in Losreihenfolge
  const entryOrder: ID[] =
    format === 'ko'
      ? firstRound.flatMap((m) => [entryOf(m.a), entryOf(m.b)]).filter((x): x is ID => typeof x === 'string')
      : participants.map((p) => p.id)

  let steps: DrawStep[]
  let pot: string[]
  if (teamDraw) {
    steps = participants.flatMap((p, i) => p.playerIds.map((pid) => ({ name: playerName(pid), slot: `p:${pid}`, target: `Team ${i + 1}` })))
    pot = participants.flatMap((p) => p.playerIds.map(playerName))
  } else {
    steps = entryOrder.map((pid) => {
      const p = participants.find((x) => x.id === pid)!
      return { name: p.name, slot: `e:${pid}`, target: targetOf(pid, participants.indexOf(p)) }
    })
    pot = participants.map((p) => p.name)
  }
  pot.sort((a, b) => a.localeCompare(b, 'de'))

  const structure =
    format === 'ko'
      ? `${koRoundName(firstRound.length)}${firstRound.some((m) => entryOf(m.a) === null || entryOf(m.b) === null) ? ' mit Freilosen' : ''}`
      : format === 'groups'
        ? `${preview.groups.length} Gruppen`
        : `${preview.plan.length} Spiele`
  const subtitle = teamDraw
    ? `${players.length} Spieler werden zu ${participants.length} Zweier-Teams gelost · ${FORMAT_LABEL[format]} · ${structure}`
    : `${participants.length} ${unit} · ${FORMAT_LABEL[format]} · ${structure}`

  const renderTargets = ({ shown, landed }: DrawTargetsProps) => {
    const byId = Object.fromEntries(participants.map((p) => [p.id, p]))
    // Name eines Teilnehmers, sobald er (bzw. bei Teams beide Spieler) gezogen ist
    const entryName = (pid: ID): string | null => {
      if (!teamDraw) return shown(`e:${pid}`)
      const p = byId[pid]
      return p && p.playerIds.every((x) => shown(`p:${x}`)) ? p.name : null
    }
    const entryLanded = (pid: ID): boolean => {
      if (!teamDraw) return landed === `e:${pid}`
      const ids = byId[pid]?.playerIds ?? []
      return landed === `p:${ids[ids.length - 1]}`
    }
    const slot = (pid: ID | null | undefined, key: string) =>
      pid === null ? (
        <span key={key} className="draw-slot bye">
          Freilos
        </span>
      ) : pid === undefined ? (
        <span key={key} className="draw-slot bye">
          offen
        </span>
      ) : (
        <DrawSlot key={key} name={entryName(pid)} landed={entryLanded(pid)} />
      )

    return (
      <>
        {teamDraw && (
          <section className="stack" style={{ gap: 10 }} aria-label="Teams">
            <h2 style={{ fontSize: 22 }}>Teams</h2>
            <div className="draw-groups">
              {participants.map((p, i) => (
                <div key={p.id} className="draw-group">
                  <h3>Team {i + 1}</h3>
                  {p.playerIds.map((pid) => (
                    <DrawSlot key={pid} name={shown(`p:${pid}`)} landed={landed === `p:${pid}`} />
                  ))}
                </div>
              ))}
            </div>
          </section>
        )}

        {format === 'ko' && (
          <section className="stack" style={{ gap: 10 }} aria-label="Erste Runde">
            <h2 style={{ fontSize: 22 }}>{koRoundName(firstRound.length)}</h2>
            <div className="stack" style={{ gap: 10 }}>
              {firstRound.map((m) => (
                <div key={m.id} className="draw-group" style={{ padding: 12 }}>
                  <h3>{m.label}</h3>
                  <div className="draw-pair">
                    {slot(entryOf(m.a), 'a')}
                    <span className="muted">vs.</span>
                    {slot(entryOf(m.b), 'b')}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {format === 'groups' && (
          <section className="stack" style={{ gap: 10 }} aria-label="Gruppen">
            <h2 style={{ fontSize: 22 }}>Gruppen</h2>
            <div className="draw-groups">
              {preview.groups.map((g) => (
                <div key={g.id} className="draw-group">
                  <h3>{g.name}</h3>
                  {g.participantIds.map((pid) => slot(pid, pid))}
                </div>
              ))}
            </div>
          </section>
        )}

        {format === 'league' && !teamDraw && (
          <section className="stack" style={{ gap: 10 }} aria-label="Startliste">
            <h2 style={{ fontSize: 22 }}>Startliste</h2>
            <div className="draw-groups">
              {participants.map((p, i) => (
                <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="muted num" style={{ width: 24, textAlign: 'right' }}>
                    {i + 1}.
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>{slot(p.id, p.id)}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </>
    )
  }

  return { steps, pot, subtitle, renderTargets }
}
