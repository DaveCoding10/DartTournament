import { Link, NavLink } from 'react-router-dom'
import type { MatchStatus, ResolvedMatch, TournamentView } from '../domain/tournament'
import type { ID, Source } from '../domain/types'

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="14" cy="14" r="12" fill="none" stroke="var(--accent)" strokeWidth="2" />
      <circle cx="14" cy="14" r="7" fill="none" stroke="var(--accent)" strokeWidth="2" />
      <circle cx="14" cy="14" r="2.5" fill="var(--accent)" />
    </svg>
  )
}

export interface Option<T> {
  value: T
  label: string
  disabled?: boolean
}

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: Option<T>[]
  onChange: (v: T) => void
}) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="seg">
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={o.value === value}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function Stepper({
  label,
  display,
  onDec,
  onInc,
  decLabel,
  incLabel,
}: {
  label: string
  display: string
  onDec: () => void
  onInc: () => void
  decLabel: string
  incLabel: string
}) {
  return (
    <div role="group" aria-label={label}>
      <span className="label">{label}</span>
      <div className="stepper">
        <button type="button" aria-label={decLabel} onClick={onDec}>
          −
        </button>
        <output>{display}</output>
        <button type="button" aria-label={incLabel} onClick={onInc}>
          +
        </button>
      </div>
    </div>
  )
}

export function Switch({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: string }) {
  return (
    <button type="button" className="switch" aria-pressed={checked} onClick={() => onChange(!checked)}>
      <span className="track">
        <span className="knob" />
      </span>
      {children}
    </button>
  )
}

const STATUS_TEXT: Record<MatchStatus, string> = {
  waiting: 'Offen',
  bye: 'Freilos',
  ready: 'Bereit',
  live: 'Live',
  done: 'Beendet',
}

export function StatusPill({ status }: { status: MatchStatus }) {
  const cls = status === 'live' ? 'live' : status === 'ready' ? 'next' : status === 'done' || status === 'bye' ? 'done' : ''
  return (
    <span className={`pill ${cls}`}>
      {status === 'live' && <span className="dot" />}
      {STATUS_TEXT[status]}
    </span>
  )
}

/** Name eines Teilnehmers – oder eine Beschreibung, woher er noch kommt. */
export function sideName(tv: TournamentView, id: ID | null | undefined, src: Source): string {
  if (id) return tv.t.participants.find((p) => p.id === id)?.name ?? '?'
  if (id === null) return 'Freilos'
  if (src.kind === 'winner') return `Sieger ${tv.byId[src.matchId]?.plan.label ?? ''}`
  if (src.kind === 'loser') return `Verlierer ${tv.byId[src.matchId]?.plan.label ?? ''}`
  if (src.kind === 'group') {
    const g = tv.t.groups.find((x) => x.id === src.groupId)
    return `${g?.name ?? 'Gruppe'} · Platz ${src.rank}`
  }
  return 'offen'
}

export function matchScore(m: ResolvedMatch): [string, string] {
  if (!m.view || !m.view.started) return ['', '']
  const v = m.view
  const s = v.withSets ? v.setsWon : v.legsWonTotal
  return [String(s[0]), String(s[1])]
}

export function MatchCard({ tv, m, compact = false, showBoard = true }: { tv: TournamentView; m: ResolvedMatch; compact?: boolean; showBoard?: boolean }) {
  const [sa, sb] = matchScore(m)
  const board = showBoard && tv.boards.count > 1 && (m.status === 'live' || m.status === 'ready') ? tv.boards.boardOf[m.plan.id] : undefined
  const names = [sideName(tv, m.a, m.plan.a), sideName(tv, m.b, m.plan.b)]
  const cls = (side: 0 | 1) => {
    const id = side === 0 ? m.a : m.b
    if (!id) return 'tbd'
    if (m.status === 'done' || m.status === 'bye') return m.winner === id ? 'win' : 'lose'
    return ''
  }
  const body = (
    <>
      <span className="head">
        <span>{compact ? m.plan.label.replace(/^Gruppe \w+ · /, '') : m.plan.label}</span>
        <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
          {board !== undefined && <span className="board-tag">Board {board}</span>}
          <StatusPill status={m.status} />
        </span>
      </span>
      <span className={`line ${cls(0)}`}>
        <span>{names[0]}</span>
        <span className="score">{sa}</span>
      </span>
      <span className={`line ${cls(1)}`}>
        <span>{names[1]}</span>
        <span className="score">{sb}</span>
      </span>
    </>
  )
  if (m.status === 'bye' || m.status === 'waiting') return <div className="match-card">{body}</div>
  return (
    <Link to={`/t/${tv.t.id}/spiel/${m.plan.id}`} className={`match-card ${m.status === 'live' ? 'live' : ''}`}>
      {body}
    </Link>
  )
}

/** Fehler beim Speichern (z. B. fehlende Berechtigung) sichtbar machen. */
export function reportSaveError(e: unknown) {
  console.error(e)
  const code = (e as { code?: string })?.code
  window.alert(
    code === 'permission-denied'
      ? 'Speichern nicht erlaubt. Bist du als Veranstalter angemeldet und steht deine E-Mail-Adresse in den Firestore-Regeln?'
      : `Speichern fehlgeschlagen: ${(e as Error)?.message ?? e}`,
  )
}

/** Reiter innerhalb eines Turniers */
export function TournamentTabs({ tv }: { tv: TournamentView }) {
  const id = tv.t.id
  return (
    <nav className="tabs tournament-tabs" aria-label="Turnier">
      <NavLink to={`/t/${id}`} end>
        Übersicht
      </NavLink>
      {tv.t.settings.format !== 'league' && <NavLink to={`/t/${id}/baum`}>Turnierbaum</NavLink>}
      <NavLink to={`/t/${id}/statistik`}>Statistiken</NavLink>
      <a href={`#/t/${id}/tv`} target="_blank" rel="noreferrer">
        TV<span className="hide-sm">-Ansicht</span> ↗
      </a>
    </nav>
  )
}
