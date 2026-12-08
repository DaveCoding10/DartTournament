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
 * - Freie Boards bekommen der Reihe nach das nächste bereite Spiel, bei dem
 *   kein Teilnehmer gerade woanders spielt oder schon aufgerufen ist.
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
  const occupy = (m: ResolvedMatch) => {
    if (m.a) busy.add(m.a)
    if (m.b) busy.add(m.b)
  }
  const isBusy = (m: ResolvedMatch) => (!!m.a && busy.has(m.a)) || (!!m.b && busy.has(m.b))

  // 1) laufende Spiele
  const live = sorted.filter((m) => m.status === 'live')
  const liveWithout: ResolvedMatch[] = []
  for (const m of live) {
    occupy(m)
    const b = m.state?.board
    if (valid(b) && !slots[b - 1].live) {
      slots[b - 1].live = m
      boardOf[m.plan.id] = b
    } else liveWithout.push(m)
  }
  for (const m of liveWithout) {
    const slot = slots.find((s) => !s.live)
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
      occupy(m)
    } else open.push(m)
  }

  // 3) freie Boards auffüllen
  for (const slot of slots) {
    if (slot.live || slot.next) continue
    const i = open.findIndex((m) => !isBusy(m))
    if (i < 0) continue
    const [m] = open.splice(i, 1)
    slot.next = m
    boardOf[m.plan.id] = slot.board
    occupy(m)
    unsaved.push({ matchId: m.plan.id, board: slot.board })
  }

  return { count, slots, boardOf, queue: open, unsaved }
}
