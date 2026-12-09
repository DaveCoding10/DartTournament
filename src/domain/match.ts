import { dartValue, isFinishingDart, isOneDartFinish, isPossibleScore, minDartsToFinish, type Dart } from './darts'
import type { ID, InMode, MatchSettings, OutMode, Side, Visit } from './types'

export interface LegView {
  /** Satz (ab 0) */
  set: number
  /** Leg innerhalb des Satzes (ab 0) */
  legInSet: number
  /** fortlaufende Leg-Nummer im Spiel (ab 0) */
  index: number
  starter: Side
  visits: Visit[]
  winner: Side | null
}

export interface MatchView {
  legs: LegView[]
  current: LegView | null
  setsWon: [number, number]
  legsWonInSet: [number, number]
  legsWonTotal: [number, number]
  remaining: [number, number]
  /** Double-In: Seite hat im aktuellen Leg schon getroffen */
  opened: [boolean, boolean]
  turn: Side | null
  currentPlayer: ID | null
  winner: Side | null
  started: boolean
  finished: boolean
  legsToWin: number
  setsToWin: number
  withSets: boolean
}

export const winsNeeded = (bestOf: number) => Math.floor(bestOf / 2) + 1

export function legStarter(startSide: Side, set: number, legInSet: number): Side {
  return ((startSide + set + legInSet) % 2) as Side
}

/**
 * Spielt alle Aufnahmen eines Spiels nach und leitet daraus den Spielstand ab.
 * `sides` enthält pro Seite die Spieler-IDs (1 Spieler im Einzel, 2 im Team).
 */
export function replay(settings: MatchSettings, startSide: Side | null, visits: Visit[], sides: [ID[], ID[]]): MatchView {
  const legsToWin = winsNeeded(settings.bestOfLegs)
  const setsToWin = winsNeeded(settings.bestOfSets)
  const view: MatchView = {
    legs: [],
    current: null,
    setsWon: [0, 0],
    legsWonInSet: [0, 0],
    legsWonTotal: [0, 0],
    remaining: [settings.startScore, settings.startScore],
    opened: [settings.inMode === 'straight', settings.inMode === 'straight'],
    turn: null,
    currentPlayer: null,
    winner: null,
    started: startSide !== null,
    finished: false,
    legsToWin,
    setsToWin,
    withSets: settings.bestOfSets > 1,
  }
  if (startSide === null) return view

  let set = 0
  let legInSet = 0
  const newLeg = (): LegView => ({
    set,
    legInSet,
    index: view.legs.length,
    starter: legStarter(startSide, set, legInSet),
    visits: [],
    winner: null,
  })
  let cur: LegView | null = newLeg()
  const legRem: [number, number] = [settings.startScore, settings.startScore]

  for (const raw of visits) {
    if (!cur) break
    // Unmögliche Aufnahmen (z. B. 30 bei 24 Rest) zählen als überworfen
    let v = raw
    const left = legRem[v.s] - v.pts
    if (!v.c && v.pts > 0 && (left <= 0 || (left === 1 && settings.outMode !== 'straight'))) v = { ...v, pts: 0, b: true }
    legRem[v.s] -= v.pts
    cur.visits.push(v)
    if (v.c) {
      legRem[0] = legRem[1] = settings.startScore
      cur.winner = v.s
      view.legs.push(cur)
      view.legsWonInSet[v.s]++
      view.legsWonTotal[v.s]++
      if (view.legsWonInSet[v.s] >= legsToWin) {
        view.setsWon[v.s]++
        if (view.setsWon[v.s] >= setsToWin) {
          view.winner = v.s
        } else {
          set++
          legInSet = 0
          view.legsWonInSet = [0, 0]
        }
      } else {
        legInSet++
      }
      cur = view.winner === null ? newLeg() : null
    }
  }

  if (cur) {
    view.legs.push(cur)
    view.current = cur
    const rem: [number, number] = [settings.startScore, settings.startScore]
    const opened: [boolean, boolean] = [settings.inMode === 'straight', settings.inMode === 'straight']
    for (const v of cur.visits) {
      rem[v.s] -= v.pts
      if (v.pts > 0) opened[v.s] = true
    }
    view.remaining = rem
    view.opened = opened
    const last = cur.visits[cur.visits.length - 1]
    const turn: Side = last ? ((1 - last.s) as Side) : cur.starter
    view.turn = turn
    const players = sides[turn]
    if (players.length) {
      const k = cur.visits.filter((v) => v.s === turn).length
      view.currentPlayer = players[(k + cur.index) % players.length]
    }
  } else {
    view.finished = true
    view.remaining = [0, 0]
  }
  return view
}

export type VisitCheck =
  | { ok: false; error: string }
  | { ok: true; bust: boolean; checkout: boolean; minDarts: number }

/** Prüft eine eingegebene Aufnahme (Eingabe pro Aufnahme). */
export function checkVisitScore(rem: number, thrown: number, out: OutMode): VisitCheck {
  if (!isPossibleScore(thrown)) return { ok: false, error: `${thrown} kann man mit 3 Darts nicht werfen` }
  const left = rem - thrown
  if (left < 0 || (left === 1 && out !== 'straight')) return { ok: true, bust: true, checkout: false, minDarts: 3 }
  if (left === 0) {
    const m = minDartsToFinish(rem, out)
    if (m === null) return { ok: false, error: `${rem} kann man nicht checken` }
    return { ok: true, bust: false, checkout: true, minDarts: m }
  }
  return { ok: true, bust: false, checkout: false, minDarts: 3 }
}

/** Soll nach den Darts aufs Doppel gefragt werden? (ohne Checkout) */
export function shouldAskDoubleDarts(rem: number, thrown: number, out: OutMode, bust: boolean): boolean {
  if (out === 'straight') return false
  if (minDartsToFinish(rem, out) === null) return false
  // Überworfen: ein Doppelversuch ist nur realistisch, wenn spätestens der 2. Dart auf ein Doppel gehen konnte
  return rem <= 50 || (bust ? rem <= 110 : rem - thrown <= 50)
}

export interface DartsResult {
  pts: number
  bust: boolean
  checkout: boolean
  /** Darts aufs Doppel */
  dd: number
  /** bis zum Ende der Aufnahme geworfene Darts */
  used: number
  /** Rest nach den gezählten Darts */
  rem: number
  opened: boolean
  /** Aufnahme ist abgeschlossen (3 Darts, Bust oder Checkout) */
  complete: boolean
}

/** Wertet Einzeldarts einer Aufnahme aus. */
export function scoreDarts(remBefore: number, darts: Dart[], openedBefore: boolean, inMode: InMode, out: OutMode): DartsResult {
  let rem = remBefore
  let opened = openedBefore || inMode === 'straight'
  let dd = 0
  for (let i = 0; i < darts.length; i++) {
    const d = darts[i]
    if (opened && isOneDartFinish(rem, out)) dd++
    if (!opened) {
      if (d[0] === 'D') opened = true
      else continue
    }
    const left = rem - dartValue(d)
    if (left < 0 || (left === 1 && out !== 'straight') || (left === 0 && !isFinishingDart(d, out))) {
      return { pts: 0, bust: true, checkout: false, dd, used: i + 1, rem: remBefore, opened: openedBefore, complete: true }
    }
    rem = left
    if (rem === 0) {
      return { pts: remBefore, bust: false, checkout: true, dd, used: i + 1, rem: 0, opened, complete: true }
    }
  }
  return {
    pts: remBefore - rem,
    bust: false,
    checkout: false,
    dd,
    used: darts.length,
    rem,
    opened,
    complete: darts.length >= 3,
  }
}
