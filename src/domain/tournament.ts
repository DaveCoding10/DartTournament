import { planBoards, type BoardPlan } from './boards'
import { replay, type MatchView } from './match'
import { addMatch, emptyLine, mergeLines, type StatLine } from './stats'
import type {
  Group,
  ID,
  MatchPlan,
  MatchState,
  Participant,
  Player,
  Side,
  Source,
  Tournament,
  TournamentMode,
  TournamentSettings,
} from './types'

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

export function shuffle<T>(arr: T[], rnd: () => number = Math.random): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const nextPow2 = (n: number) => {
  let p = 1
  while (p < n) p *= 2
  return p
}

/** Setzreihenfolge für einen K.O.-Baum: Platz i im Baum bekommt Setzplatz order[i]. */
export function seedOrder(size: number): number[] {
  let order = [1]
  while (order.length < size) {
    const n = order.length * 2
    order = order.flatMap((s) => [s, n + 1 - s])
  }
  return order
}

export function koRoundName(matchesInRound: number): string {
  if (matchesInRound === 1) return 'Finale'
  if (matchesInRound === 2) return 'Halbfinale'
  if (matchesInRound === 4) return 'Viertelfinale'
  if (matchesInRound === 8) return 'Achtelfinale'
  return `Runde der letzten ${matchesInRound * 2}`
}

const BYE: Source = { kind: 'entry', participantId: null }

export function buildKO(entries: Source[], thirdPlace: boolean): MatchPlan[] {
  const size = Math.max(2, nextPow2(entries.length))
  const slots = seedOrder(size).map((seed) => (seed <= entries.length ? entries[seed - 1] : BYE))
  const rounds = Math.log2(size)
  const plans: MatchPlan[] = []
  let prev: MatchPlan[] = []
  for (let r = 0; r < rounds; r++) {
    const count = size / 2 ** (r + 1)
    const name = koRoundName(count)
    const cur: MatchPlan[] = []
    for (let i = 0; i < count; i++) {
      cur.push({
        id: `ko${r}-${i}`,
        stage: 'ko',
        round: r,
        index: i,
        label: count === 1 ? name : `${name} ${i + 1}`,
        a: r === 0 ? slots[2 * i] : { kind: 'winner', matchId: prev[2 * i].id },
        b: r === 0 ? slots[2 * i + 1] : { kind: 'winner', matchId: prev[2 * i + 1].id },
      })
    }
    plans.push(...cur)
    prev = cur
  }
  if (thirdPlace && size >= 4) {
    const semis = plans.filter((p) => p.round === rounds - 2)
    plans.push({
      id: 'third',
      stage: 'third',
      round: rounds - 1,
      index: 1,
      label: 'Spiel um Platz 3',
      a: { kind: 'loser', matchId: semis[0].id },
      b: { kind: 'loser', matchId: semis[1].id },
    })
  }
  return plans
}

/** Jeder gegen jeden (Rundenturnier, Kreis-Methode). */
export function roundRobin(ids: ID[]): [ID, ID][][] {
  const list: (ID | null)[] = [...ids]
  if (list.length % 2) list.push(null)
  const n = list.length
  const rounds: [ID, ID][][] = []
  for (let r = 0; r < n - 1; r++) {
    const pairs: [ID, ID][] = []
    for (let i = 0; i < n / 2; i++) {
      const a = list[i]
      const b = list[n - 1 - i]
      if (a && b) pairs.push(r % 2 && i === 0 ? [b, a] : [a, b])
    }
    rounds.push(pairs)
    list.splice(1, 0, list.pop()!)
  }
  return rounds
}

export const groupLetter = (i: number) => String.fromCharCode(65 + i)

export interface NewTournament {
  name: string
  date: string
  mode: TournamentMode
  players: Player[]
  /** Teilnehmer in ausgeloster Reihenfolge */
  participants: Participant[]
  settings: TournamentSettings
}

export function createTournament(input: NewTournament, id = uid(), now = Date.now()): Tournament {
  const { settings, participants } = input
  const ids = participants.map((p) => p.id)
  let groups: Group[] = []
  let plan: MatchPlan[] = []

  if (settings.format === 'ko') {
    plan = buildKO(ids.map((pid) => ({ kind: 'entry', participantId: pid })), settings.thirdPlace)
  } else if (settings.format === 'league') {
    groups = [{ id: 'liga', name: 'Tabelle', participantIds: ids }]
    plan = roundRobin(ids).flatMap((pairs, r) =>
      pairs.map(([a, b], i) => ({
        id: `l${r}-${i}`,
        stage: 'league' as const,
        round: r,
        index: i,
        groupId: 'liga',
        label: `Spieltag ${r + 1}`,
        a: { kind: 'entry' as const, participantId: a },
        b: { kind: 'entry' as const, participantId: b },
      })),
    )
  } else {
    const g = Math.max(1, Math.min(settings.groupCount, Math.floor(ids.length / 2)))
    groups = Array.from({ length: g }, (_, i) => ({ id: `g${i}`, name: `Gruppe ${groupLetter(i)}`, participantIds: [] as ID[] }))
    ids.forEach((pid, i) => groups[i % g].participantIds.push(pid))
    for (const [gi, grp] of groups.entries()) {
      roundRobin(grp.participantIds).forEach((pairs, r) =>
        pairs.forEach(([a, b], i) =>
          plan.push({
            id: `g${gi}-${r}-${i}`,
            stage: 'group',
            round: r,
            index: i,
            groupId: grp.id,
            label: `${grp.name} · Spieltag ${r + 1}`,
            a: { kind: 'entry', participantId: a },
            b: { kind: 'entry', participantId: b },
          }),
        ),
      )
    }
    const minSize = Math.min(...groups.map((x) => x.participantIds.length))
    const q = Math.max(1, Math.min(settings.qualifiersPerGroup, minSize))
    const entries: Source[] = []
    for (let rank = 1; rank <= q; rank++) for (const grp of groups) entries.push({ kind: 'group', groupId: grp.id, rank })
    plan.push(...buildKO(entries, settings.thirdPlace))
  }

  return {
    id,
    name: input.name.trim() || 'Turnier',
    date: input.date,
    mode: input.mode,
    players: input.players,
    participants: input.participants,
    settings,
    groups,
    plan,
    createdAt: now,
    updatedAt: now,
  }
}

// ---------------------------------------------------------------------------
// Auswertung eines Turniers

export type MatchStatus = 'waiting' | 'bye' | 'ready' | 'live' | 'done'

export interface ResolvedMatch {
  plan: MatchPlan
  /** Teilnehmer-ID; undefined = steht noch nicht fest; null = Freilos */
  a: ID | null | undefined
  b: ID | null | undefined
  state: MatchState | undefined
  view: MatchView | null
  status: MatchStatus
  winner: ID | null | undefined
  loser: ID | null | undefined
}

export interface StandingRow {
  participantId: ID
  played: number
  won: number
  lost: number
  legsFor: number
  legsAgainst: number
  points: number
  avg: number
}

export interface TournamentView {
  t: Tournament
  matches: ResolvedMatch[]
  byId: Record<ID, ResolvedMatch>
  standings: Record<ID, StandingRow[]>
  groupComplete: Record<ID, boolean>
  finished: boolean
  champion: ID | null
  placements: { rank: number; participantId: ID }[]
  done: number
  total: number
  /** Verteilung der Spiele auf die Dartscheiben */
  boards: BoardPlan
}

export function participantMap(t: Tournament): Record<ID, Participant> {
  return Object.fromEntries(t.participants.map((p) => [p.id, p]))
}

export function deriveTournament(t: Tournament, states: Record<ID, MatchState>): TournamentView {
  const parts = participantMap(t)
  const byId: Record<ID, ResolvedMatch> = {}
  const standings: Record<ID, StandingRow[]> = {}
  const groupComplete: Record<ID, boolean> = {}

  const groupMatches = (gid: ID) => t.plan.filter((p) => p.groupId === gid).map((p) => resolve(p.id))

  const computeStandings = (gid: ID): StandingRow[] => {
    if (standings[gid]) return standings[gid]
    const grp = t.groups.find((g) => g.id === gid)
    const rows: Record<ID, StandingRow & { pts: number; darts: number }> = {}
    for (const pid of grp?.participantIds ?? []) {
      rows[pid] = { participantId: pid, played: 0, won: 0, lost: 0, legsFor: 0, legsAgainst: 0, points: 0, avg: 0, pts: 0, darts: 0 }
    }
    const ms = groupMatches(gid)
    for (const m of ms) {
      if (!m.view || !m.a || !m.b) continue
      const sides = [m.a, m.b] as const
      for (const s of [0, 1] as Side[]) {
        const row = rows[sides[s]]
        if (!row) continue
        for (const leg of m.view.legs)
          for (const v of leg.visits)
            if (v.s === s) {
              row.pts += v.pts
              row.darts += v.d
            }
        if (m.status !== 'done') continue
        row.played++
        row.legsFor += m.view.legsWonTotal[s]
        row.legsAgainst += m.view.legsWonTotal[(1 - s) as Side]
        if (m.view.winner === s) {
          row.won++
          row.points += 2
        } else row.lost++
      }
    }
    const list = Object.values(rows).map(({ pts, darts, ...r }) => ({ ...r, avg: darts ? (pts / darts) * 3 : 0 }))
    list.sort(
      (x, y) =>
        y.points - x.points ||
        y.legsFor - y.legsAgainst - (x.legsFor - x.legsAgainst) ||
        y.legsFor - x.legsFor ||
        y.avg - x.avg ||
        (parts[x.participantId]?.name ?? '').localeCompare(parts[y.participantId]?.name ?? ''),
    )
    standings[gid] = list
    groupComplete[gid] = ms.every((m) => m.status === 'done' || m.status === 'bye')
    return list
  }

  const sourceValue = (src: Source): ID | null | undefined => {
    if (src.kind === 'entry') return src.participantId
    if (src.kind === 'winner') return resolve(src.matchId).winner
    if (src.kind === 'loser') return resolve(src.matchId).loser
    const rows = computeStandings(src.groupId)
    if (!groupComplete[src.groupId]) return undefined
    return rows[src.rank - 1]?.participantId ?? null
  }

  function resolve(id: ID): ResolvedMatch {
    if (byId[id]) return byId[id]
    const plan = t.plan.find((p) => p.id === id)!
    const a = sourceValue(plan.a)
    const b = sourceValue(plan.b)
    const raw = states[id]
    // Dokumente können unvollständig sein (z. B. nur eine Board-Zuordnung)
    const state: MatchState | undefined = raw && { ...raw, id, tid: t.id, startSide: raw.startSide ?? null, visits: raw.visits ?? [] }
    const rm: ResolvedMatch = { plan, a, b, state, view: null, status: 'waiting', winner: undefined, loser: undefined }
    if (a === null || b === null) {
      if (a === undefined || b === undefined) rm.status = 'waiting'
      else {
        rm.status = 'bye'
        rm.winner = a ?? b ?? null
        rm.loser = null
      }
    } else if (a !== undefined && b !== undefined) {
      const view = replay(t.settings.match, state?.startSide ?? null, state?.visits ?? [], [
        parts[a]?.playerIds ?? [],
        parts[b]?.playerIds ?? [],
      ])
      rm.view = view
      if (view.finished && view.winner !== null) {
        rm.status = 'done'
        rm.winner = view.winner === 0 ? a : b
        rm.loser = view.winner === 0 ? b : a
      } else if (state && (state.startSide !== null || state.visits.length)) rm.status = 'live'
      else rm.status = 'ready'
    }
    byId[id] = rm
    return rm
  }

  const matches = t.plan.map((p) => resolve(p.id))
  for (const g of t.groups) computeStandings(g.id)

  let finished = false
  let champion: ID | null = null
  const placements: { rank: number; participantId: ID }[] = []
  if (t.settings.format === 'league') {
    finished = matches.length > 0 && matches.every((m) => m.status === 'done' || m.status === 'bye')
    if (finished) {
      standings.liga.forEach((r, i) => placements.push({ rank: i + 1, participantId: r.participantId }))
      champion = standings.liga[0]?.participantId ?? null
    }
  } else {
    const ko = matches.filter((m) => m.plan.stage === 'ko')
    const maxRound = Math.max(...ko.map((m) => m.plan.round))
    const final = ko.find((m) => m.plan.round === maxRound)
    const third = matches.find((m) => m.plan.stage === 'third')
    const finalDone = !!final && (final.status === 'done' || final.status === 'bye')
    const thirdDone = !third || third.status === 'done' || third.status === 'bye'
    finished = finalDone && thirdDone
    if (finalDone && final.winner) {
      champion = final.winner
      placements.push({ rank: 1, participantId: final.winner })
      if (final.loser) placements.push({ rank: 2, participantId: final.loser })
      if (third && third.status !== 'waiting') {
        if (third.winner) placements.push({ rank: 3, participantId: third.winner })
        if (third.loser) placements.push({ rank: 4, participantId: third.loser })
      } else {
        for (const s of ko.filter((m) => m.plan.round === maxRound - 1)) if (s.loser) placements.push({ rank: 3, participantId: s.loser })
      }
    }
  }

  const playable = matches.filter((m) => m.status !== 'bye')
  return {
    t,
    matches,
    byId,
    standings,
    groupComplete,
    finished,
    champion,
    placements,
    done: playable.filter((m) => m.status === 'done').length,
    total: playable.length,
    boards: planBoards(t, matches),
  }
}

/** Kann ein beendetes Spiel noch korrigiert werden? (Folgespiel noch nicht begonnen) */
export function canReopen(tv: TournamentView, matchId: ID): boolean {
  const m = tv.byId[matchId]
  if (!m) return false
  if (m.plan.groupId) {
    const gid = m.plan.groupId
    const dependents = tv.matches.filter((x) => (x.plan.a.kind === 'group' && x.plan.a.groupId === gid) || (x.plan.b.kind === 'group' && x.plan.b.groupId === gid))
    return dependents.every((x) => x.status !== 'live' && x.status !== 'done')
  }
  const dependents = tv.matches.filter(
    (x) =>
      ((x.plan.a.kind === 'winner' || x.plan.a.kind === 'loser') && x.plan.a.matchId === matchId) ||
      ((x.plan.b.kind === 'winner' || x.plan.b.kind === 'loser') && x.plan.b.matchId === matchId),
  )
  return dependents.every((x) => x.status !== 'live' && x.status !== 'done')
}

// ---------------------------------------------------------------------------
// Statistiken

export type StatsBy = 'player' | 'participant'

export function tournamentStats(tv: TournamentView, by: StatsBy): StatLine[] {
  const t = tv.t
  const parts = participantMap(t)
  const players = Object.fromEntries(t.players.map((p) => [p.id, p]))
  const lines: Record<string, StatLine> = {}
  if (by === 'participant') for (const p of t.participants) lines[p.id] = emptyLine(p.id, p.name)
  else for (const p of t.players) lines[p.id] = emptyLine(p.id, p.name)

  for (const m of tv.matches) {
    if (!m.view || !m.a || !m.b) continue
    const sides = [m.a, m.b]
    for (const s of [0, 1] as Side[]) {
      const part = parts[sides[s]]
      if (!part) continue
      if (by === 'participant') addMatch(lines[part.id], m.view, s, null, true)
      else for (const pid of part.playerIds) if (lines[pid] && players[pid]) addMatch(lines[pid], m.view, s, t.mode === 'team' ? pid : null, true)
    }
  }
  return Object.values(lines)
}

export const nameKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ')

/** Statistik über mehrere Turniere. Spieler werden über ihren Namen zusammengeführt. */
export function allTimeStats(views: TournamentView[], by: StatsBy): StatLine[] {
  const out: Record<string, StatLine> = {}
  for (const tv of views) {
    if (by === 'participant' && tv.t.mode !== 'team') continue
    const playerName = Object.fromEntries(tv.t.players.map((p) => [p.id, p.name]))
    const parts = participantMap(tv.t)
    for (const line of tournamentStats(tv, by)) {
      const key =
        by === 'player'
          ? nameKey(line.name)
          : (parts[line.key]?.playerIds ?? [])
              .map((id) => nameKey(playerName[id] ?? ''))
              .sort()
              .join(' & ')
      if (!out[key]) out[key] = emptyLine(key, line.name)
      mergeLines(out[key], line)
    }
  }
  return Object.values(out)
}

export function drawSingles(players: Player[], rnd: () => number = Math.random): Participant[] {
  return shuffle(players, rnd).map((p) => ({ id: p.id, name: p.name, playerIds: [p.id] }))
}

export function makeTeams(pairs: [Player, Player | null][]): Participant[] {
  return pairs.map(([a, b]) => ({
    id: 't-' + a.id,
    name: b ? `${a.name} & ${b.name}` : a.name,
    playerIds: b ? [a.id, b.id] : [a.id],
  }))
}

export function drawTeams(players: Player[], rnd: () => number = Math.random): Participant[] {
  const s = shuffle(players, rnd)
  const pairs: [Player, Player | null][] = []
  for (let i = 0; i < s.length; i += 2) pairs.push([s[i], s[i + 1] ?? null])
  return makeTeams(pairs)
}
