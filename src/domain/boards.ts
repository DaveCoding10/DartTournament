import type { ResolvedMatch } from './tournament'
import type { ID, MatchPlan, Tournament } from './types'

export interface BoardSlot {
  board: number
  /** Spiel, das gerade auf diesem Board läuft */
  live: ResolvedMatch | null
  /** Spiel, das als Nächstes auf diesem Board gespielt wird (noch nicht begonnen) */
  next: ResolvedMatch | null
}

export interface BoardPlan {
  count: number
  slots: BoardSlot[]
  /** Spiel-ID → Board (laufend, reserviert oder vorgeschlagen) */
  boardOf: Record<ID, number>
  /** bereite Spiele ohne Board, in Spielreihenfolge */
  queue: ResolvedMatch[]
  /** Zuordnungen, die noch nicht gespeichert sind */
  unsaved: { matchId: ID; board: number }[]
}

export const MAX_BOARDS = 8

export const boardCount = (t: Tournament) => Math.max(1, Math.floor(t.settings.boards ?? 1))

/**
 * Reihenfolge, in der Spiele aufgerufen werden: Gruppenphase Spieltag für
 * Spieltag über alle Gruppen, danach K.O.-Runde für K.O.-Runde
 * (Spiel um Platz 3 vor dem Finale).
 */
export function playOrder(t: Tournament): (p: MatchPlan) => number {
  const groupIndex = Object.fromEntries(t.groups.map((g, i) => [g.id, i]))
  return (p) => {
    if (p.stage === 'group' || p.stage === 'league') return p.round * 1e6 + (groupIndex[p.groupId ?? ''] ?? 0) * 1e3 + p.index
    const round = p.stage === 'third' ? p.round - 0.5 : p.round
    return 1e9 + round * 1e6 + p.index
  }
}

/**
 * Verteilt die Spiele auf die Boards.
 *
 * - Laufende Spiele bleiben auf ihrem Board.
 * - Ein gespeicherter Platz („als Nächstes auf Board 2“) bleibt stabil.
 * - Ein freies Board bekommt das Spiel, das gerade am dringendsten ist –
 *   unabhängig von der Gruppe: zuerst Spieler, die bisher am wenigsten
 *   gespielt haben, dann die Gruppe, die am weitesten zurückliegt, dann wer
 *   am längsten Pause hat. Niemand wird gleichzeitig auf zwei Boards
 *   aufgerufen. In der K.O.-Runde gilt die Reihenfolge des Turnierbaums.
 */
export function planBoards(t: Tournament, matches: ResolvedMatch[]): BoardPlan {
  const count = boardCount(t)
  const order = playOrder(t)
  const sorted = [...matches].sort((x, y) => order(x.plan) - order(y.plan))
  const slots: BoardSlot[] = Array.from({ length: count }, (_, i) => ({ board: i + 1, live: null, next: null }))
  const boardOf: Record<ID, number> = {}
  const unsaved: { matchId: ID; board: number }[] = []
  const busy = new Set<ID>()
  const valid = (b: unknown): b is number => typeof b === 'number' && Number.isInteger(b) && b >= 1 && b <= count
  const isBusy = (m: ResolvedMatch) => (!!m.a && busy.has(m.a)) || (!!m.b && busy.has(m.b))

  // Wie viel jeder schon gespielt hat und wann zuletzt; wie weit jede Gruppe ist
  const played = new Map<ID, number>()
  const lastSeen = new Map<ID, number>()
  const groupLoad = new Map<ID, number>()
  const count1 = (m: ResolvedMatch) => {
    for (const id of [m.a, m.b]) if (id) played.set(id, (played.get(id) ?? 0) + 1)
    const g = m.plan.groupId
    if (g) groupLoad.set(g, (groupLoad.get(g) ?? 0) + 1)
  }
  for (const m of matches) {
    if (m.status !== 'done' && m.status !== 'live') continue
    count1(m)
    const at = m.state?.updatedAt ?? 0
    for (const id of [m.a, m.b]) if (id) lastSeen.set(id, Math.max(lastSeen.get(id) ?? 0, at))
  }
  const occupy = (m: ResolvedMatch, counted: boolean) => {
    if (m.a) busy.add(m.a)
    if (m.b) busy.add(m.b)
    if (!counted) count1(m)
  }
  /** Dringlichkeit: kleiner = zuerst */
  const need = (m: ResolvedMatch): number[] => {
    if (m.plan.stage === 'ko' || m.plan.stage === 'third') return [0, 0, 0, 0, order(m.plan)]
    const pa = played.get(m.a ?? '') ?? 0
    const pb = played.get(m.b ?? '') ?? 0
    const rest = Math.max(lastSeen.get(m.a ?? '') ?? 0, lastSeen.get(m.b ?? '') ?? 0)
    return [Math.max(pa, pb), pa + pb, groupLoad.get(m.plan.groupId ?? '') ?? 0, rest, order(m.plan)]
  }
  const byNeed = (x: ResolvedMatch, y: ResolvedMatch) => {
    const a = need(x)
    const b = need(y)
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]
    return 0
  }

  // 1) laufende Spiele
  const live = sorted.filter((m) => m.status === 'live')
  const liveWithout: ResolvedMatch[] = []
  for (const m of live) {
    occupy(m, true)
    const b = m.state?.board
    if (valid(b) && !slots[b - 1].live) {
      slots[b - 1].live = m
      boardOf[m.plan.id] = b
    } else liveWithout.push(m)
  }
  for (const m of liveWithout) {
    const slot = slots.find((x) => !x.live)
    if (!slot) continue
    slot.live = m
    boardOf[m.plan.id] = slot.board
    unsaved.push({ matchId: m.plan.id, board: slot.board })
  }

  // 2) gespeicherte Plätze
  const ready = sorted.filter((m) => m.status === 'ready')
  const open: ResolvedMatch[] = []
  for (const m of ready) {
    const b = m.state?.board
    if (valid(b) && !slots[b - 1].live && !slots[b - 1].next) {
      slots[b - 1].next = m
      boardOf[m.plan.id] = b
      occupy(m, false)
    } else open.push(m)
  }

  // 3) freie Boards nach Dringlichkeit auffüllen
  for (const slot of slots) {
    if (slot.live || slot.next) continue
    const candidates = open.filter((m) => !isBusy(m)).sort(byNeed)
    const m = candidates[0]
    if (!m) continue
    open.splice(open.indexOf(m), 1)
    slot.next = m
    boardOf[m.plan.id] = slot.board
    occupy(m, false)
    unsaved.push({ matchId: m.plan.id, board: slot.board })
  }

  return { count, slots, boardOf, queue: open.sort(byNeed), unsaved }
}

/** Spiele, die statt des eingeplanten auf diesem Board gespielt werden könnten. */
export function alternativesFor(plan: BoardPlan, board: number): ResolvedMatch[] {
  const slot = plan.slots[board - 1]
  if (!slot || slot.live) return []
  const busy = new Set<ID>()
  for (const x of plan.slots) {
    if (x.board === board) continue
    for (const m of [x.live, x.next]) {
      if (m?.a) busy.add(m.a)
      if (m?.b) busy.add(m.b)
    }
  }
  return plan.queue.filter((m) => !(m.a && busy.has(m.a)) && !(m.b && busy.has(m.b)))
}
