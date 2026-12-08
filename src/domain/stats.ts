import type { LegView, MatchView } from './match'
import type { ID, Side, Visit } from './types'

export interface StatLine {
  key: string
  name: string
  matches: number
  won: number
  lost: number
  legsWon: number
  legsLost: number
  points: number
  darts: number
  f9Points: number
  f9Darts: number
  doubleDarts: number
  checkouts: number
  t180: number
  t140: number
  t100: number
  highScore: number
  highFinish: number
  /** wenigste Darts in einem gewonnenen Leg */
  bestLeg: number | null
}

export function emptyLine(key: string, name: string): StatLine {
  return {
    key,
    name,
    matches: 0,
    won: 0,
    lost: 0,
    legsWon: 0,
    legsLost: 0,
    points: 0,
    darts: 0,
    f9Points: 0,
    f9Darts: 0,
    doubleDarts: 0,
    checkouts: 0,
    t180: 0,
    t140: 0,
    t100: 0,
    highScore: 0,
    highFinish: 0,
    bestLeg: null,
  }
}

export const average = (l: StatLine) => (l.darts ? (l.points / l.darts) * 3 : 0)
export const firstNine = (l: StatLine) => (l.f9Darts ? (l.f9Points / l.f9Darts) * 3 : 0)
export const doubleRate = (l: StatLine) => (l.doubleDarts ? l.checkouts / l.doubleDarts : 0)

function addVisit(line: StatLine, v: Visit, nth: number) {
  line.points += v.pts
  line.darts += v.d
  if (nth < 3) {
    line.f9Points += v.pts
    line.f9Darts += v.d
  }
  line.doubleDarts += v.dd
  if (v.c) {
    line.checkouts++
    line.highFinish = Math.max(line.highFinish, v.pts)
  }
  if (!v.b) {
    if (v.pts === 180) line.t180++
    else if (v.pts >= 140) line.t140++
    else if (v.pts >= 100) line.t100++
    line.highScore = Math.max(line.highScore, v.pts)
  }
}

/** Statistik einer Seite (Teilnehmer) bzw. eines Spielers in einem Spiel hinzufügen. */
export function addMatch(
  line: StatLine,
  view: MatchView,
  side: Side,
  playerId: ID | null,
  counted: boolean,
) {
  const legs: LegView[] = view.legs.filter((l) => l.visits.length > 0)
  if (!legs.length && !view.finished) return
  for (const leg of legs) {
    let nth = 0
    for (const v of leg.visits) {
      if (v.s !== side || (playerId && v.p !== playerId)) continue
      addVisit(line, v, nth++)
    }
    if (leg.winner !== null) {
      if (leg.winner === side) {
        line.legsWon++
        const darts = leg.visits.filter((v) => v.s === side).reduce((n, v) => n + v.d, 0)
        line.bestLeg = line.bestLeg === null ? darts : Math.min(line.bestLeg, darts)
      } else {
        line.legsLost++
      }
    }
  }
  if (counted && view.finished) {
    line.matches++
    if (view.winner === side) line.won++
    else line.lost++
  }
}

export function mergeLines(into: StatLine, from: StatLine) {
  into.matches += from.matches
  into.won += from.won
  into.lost += from.lost
  into.legsWon += from.legsWon
  into.legsLost += from.legsLost
  into.points += from.points
  into.darts += from.darts
  into.f9Points += from.f9Points
  into.f9Darts += from.f9Darts
  into.doubleDarts += from.doubleDarts
  into.checkouts += from.checkouts
  into.t180 += from.t180
  into.t140 += from.t140
  into.t100 += from.t100
  into.highScore = Math.max(into.highScore, from.highScore)
  into.highFinish = Math.max(into.highFinish, from.highFinish)
  if (from.bestLeg !== null) into.bestLeg = into.bestLeg === null ? from.bestLeg : Math.min(into.bestLeg, from.bestLeg)
}
