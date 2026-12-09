import { describe, expect, it } from 'vitest'
import { checkoutRoute, dartLabel, minDartsToFinish } from './darts'
import { checkVisitScore, replay, scoreDarts, shouldAskDoubleDarts } from './match'
import { average, doubleRate, firstNine } from './stats'
import {
  buildKO,
  createTournament,
  deriveTournament,
  drawTeams,
  roundRobin,
  seedOrder,
  tournamentStats,
  canReopen,
  type TournamentView,
} from './tournament'
import type { MatchSettings, MatchState, Participant, Player, Side, TournamentSettings, Visit } from './types'

const M501: MatchSettings = { startScore: 501, inMode: 'straight', outMode: 'double', bestOfLegs: 3, bestOfSets: 1 }

const settings = (over: Partial<TournamentSettings> = {}): TournamentSettings => ({
  format: 'ko',
  match: M501,
  thirdPlace: true,
  groupCount: 2,
  qualifiersPerGroup: 2,
  startRule: 'first',
  inputMode: 'visit',
  ...over,
})

const players = (names: string[]): Player[] => names.map((n) => ({ id: n.toLowerCase(), name: n }))
const singles = (ps: Player[]): Participant[] => ps.map((p) => ({ id: p.id, name: p.name, playerIds: [p.id] }))

/** Ein 501-Leg: 180, 180, 141-Checkout (9 Darts) für die gewinnende Seite, Gegner wirft 60er. */
function legVisits(view: ReturnType<typeof replay>, win: Side, sides: [string[], string[]]): Visit[] {
  const out: Visit[] = []
  let v = view
  const plan = [180, 180, 141]
  let k = 0
  const visitsBefore = [...v.legs.flatMap((l) => l.visits)]
  const all = [...visitsBefore]
  while (true) {
    const turn = v.turn!
    const p = v.currentPlayer!
    let visit: Visit
    if (turn === win) {
      const sc = plan[k++]
      const c = sc === 141
      visit = { s: turn, p, pts: sc, th: sc, d: 3, dd: c ? 1 : 0, c: c || undefined }
    } else visit = { s: turn, p, pts: 60, th: 60, d: 3, dd: 0 }
    out.push(visit)
    all.push(visit)
    v = replay(M501, 0, all, sides)
    if (visit.c) break
  }
  return out
}

function playMatch(tv: TournamentView, matchId: string, win: Side): MatchState {
  const m = tv.byId[matchId]
  const parts = Object.fromEntries(tv.t.participants.map((p) => [p.id, p]))
  const sides: [string[], string[]] = [parts[m.a!].playerIds, parts[m.b!].playerIds]
  const visits: Visit[] = []
  let view = replay(tv.t.settings.match, 0, visits, sides)
  while (!view.finished) {
    visits.push(...legVisits(view, win, sides))
    view = replay(tv.t.settings.match, 0, visits, sides)
  }
  return { id: matchId, tid: tv.t.id, startSide: 0, visits, updatedAt: 0 }
}

describe('Finish-Wege', () => {
  it('findet die klassischen Checkouts', () => {
    expect(checkoutRoute(170, 'double')?.map(dartLabel)).toEqual(['T20', 'T20', 'Bull'])
    expect(checkoutRoute(50, 'double')?.map(dartLabel)).toEqual(['Bull'])
    expect(checkoutRoute(2, 'double')?.map(dartLabel)).toEqual(['D1'])
    expect(checkoutRoute(100, 'double')?.map(dartLabel)).toEqual(['T20', 'D20'])
  })
  it('kennt die unmöglichen Reste bei Double Out', () => {
    const none = []
    for (let r = 2; r <= 170; r++) if (!checkoutRoute(r, 'double')) none.push(r)
    expect(none).toEqual([159, 162, 163, 165, 166, 168, 169])
    expect(checkoutRoute(1, 'double')).toBeNull()
    expect(checkoutRoute(171, 'double')).toBeNull()
  })
  it('Master Out und Straight Out', () => {
    expect(checkoutRoute(3, 'master')?.map(dartLabel)).toEqual(['T1'])
    expect(checkoutRoute(1, 'straight')?.map(dartLabel)).toEqual(['1'])
    expect(checkoutRoute(180, 'straight')?.map(dartLabel)).toEqual(['T20', 'T20', 'T20'])
    expect(minDartsToFinish(60, 'master')).toBe(1)
    expect(minDartsToFinish(60, 'double')).toBe(2)
  })
  it('berücksichtigt die verbleibenden Darts', () => {
    expect(checkoutRoute(100, 'double', 1)).toBeNull()
    expect(checkoutRoute(32, 'double', 1)?.map(dartLabel)).toEqual(['D16'])
  })
})

describe('Aufnahme prüfen', () => {
  it('erkennt Bust, Checkout und unmögliche Würfe', () => {
    expect(checkVisitScore(40, 41, 'double')).toMatchObject({ ok: true, bust: true })
    expect(checkVisitScore(40, 39, 'double')).toMatchObject({ ok: true, bust: true })
    expect(checkVisitScore(40, 39, 'straight')).toMatchObject({ ok: true, bust: false, checkout: false })
    expect(checkVisitScore(40, 40, 'double')).toMatchObject({ ok: true, checkout: true, minDarts: 1 })
    expect(checkVisitScore(170, 170, 'double')).toMatchObject({ ok: true, checkout: true, minDarts: 3 })
    expect(checkVisitScore(169, 169, 'double').ok).toBe(false)
    expect(checkVisitScore(501, 179, 'double').ok).toBe(false)
    expect(checkVisitScore(501, 181, 'double').ok).toBe(false)
  })
  it('fragt nur sinnvoll nach Darts aufs Doppel', () => {
    expect(shouldAskDoubleDarts(501, 60, 'double', false)).toBe(false)
    expect(shouldAskDoubleDarts(40, 20, 'double', false)).toBe(true)
    expect(shouldAskDoubleDarts(100, 60, 'double', false)).toBe(true)
    expect(shouldAskDoubleDarts(169, 60, 'double', false)).toBe(false)
    expect(shouldAskDoubleDarts(40, 20, 'straight', false)).toBe(false)
    expect(shouldAskDoubleDarts(161, 180, 'double', true)).toBe(false)
    expect(shouldAskDoubleDarts(80, 81, 'double', true)).toBe(true)
  })
})

describe('Einzeldarts', () => {
  it('zählt Punkte und Checkout mit Doppel', () => {
    const r = scoreDarts(40, ['S20', 'D10'], true, 'straight', 'double')
    expect(r).toMatchObject({ pts: 40, checkout: true, used: 2, dd: 2 })
  })
  it('Bust bei Checkout ohne Doppel', () => {
    expect(scoreDarts(20, ['S20'], true, 'straight', 'double')).toMatchObject({ bust: true, pts: 0, used: 1 })
    expect(scoreDarts(20, ['S20'], true, 'straight', 'straight')).toMatchObject({ checkout: true, pts: 20 })
  })
  it('zählt Fehlwürfe aufs Doppel', () => {
    expect(scoreDarts(32, ['S16', 'S8', 'D4'], true, 'straight', 'double')).toMatchObject({ checkout: true, dd: 3 })
    expect(scoreDarts(32, ['M', 'M', 'M'], true, 'straight', 'double')).toMatchObject({ pts: 0, dd: 3, complete: true })
  })
  it('Double In: Punkte zählen erst ab dem ersten Doppel', () => {
    expect(scoreDarts(501, ['T20', 'D20', 'T20'], false, 'double', 'double')).toMatchObject({ pts: 100, opened: true })
    expect(scoreDarts(501, ['T20', 'T20', 'T20'], false, 'double', 'double')).toMatchObject({ pts: 0, opened: false })
  })
})

describe('Spielablauf', () => {
  it('wechselt den Anwurf pro Leg und zählt Sätze', () => {
    const s: MatchSettings = { ...M501, bestOfLegs: 3, bestOfSets: 3 }
    const sides: [string[], string[]] = [['a'], ['b']]
    const v0 = replay(s, 1, [], sides)
    expect(v0.turn).toBe(1)
    const checkout = (side: Side): Visit => ({ s: side, p: side ? 'b' : 'a', pts: 501, th: 501, d: 3, dd: 1, c: true })
    // Leg 1: B beginnt und checkt sofort (nur zum Testen)
    const v1 = replay(s, 1, [checkout(1)], sides)
    expect(v1.current?.starter).toBe(0)
    expect(v1.legsWonInSet).toEqual([0, 1])
    const v2 = replay(s, 1, [checkout(1), checkout(0)], sides)
    expect(v2.current?.starter).toBe(1)
    const v3 = replay(s, 1, [checkout(1), checkout(0), checkout(1)], sides)
    expect(v3.setsWon).toEqual([0, 1])
    expect(v3.legsWonInSet).toEqual([0, 0])
    // Satz 2 beginnt mit der anderen Seite als Satz 1
    expect(v3.current?.starter).toBe(0)
  })
  it('wechselt im Team die Spieler ab', () => {
    const sides: [string[], string[]] = [['a1', 'a2'], ['b1', 'b2']]
    const order: string[] = []
    const visits: Visit[] = []
    for (let i = 0; i < 4; i++) {
      const v = replay(M501, 0, visits, sides)
      order.push(v.currentPlayer!)
      visits.push({ s: v.turn!, p: v.currentPlayer!, pts: 60, th: 60, d: 3, dd: 0 })
    }
    expect(order).toEqual(['a1', 'b1', 'a2', 'b2'])
  })
})

describe('Turnierbaum', () => {
  it('Setzreihenfolge', () => {
    expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6])
  })
  it('verteilt Freilose an die ersten Setzplätze', () => {
    const plan = buildKO(
      ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ kind: 'entry' as const, participantId: id })),
      false,
    )
    const r0 = plan.filter((p) => p.round === 0)
    expect(r0).toHaveLength(4)
    const byes = r0.filter((p) => (p.a.kind === 'entry' && !p.a.participantId) || (p.b.kind === 'entry' && !p.b.participantId))
    expect(byes).toHaveLength(2)
  })
  it('Jeder gegen jeden: jedes Paar genau einmal', () => {
    for (const n of [3, 4, 5, 8]) {
      const ids = Array.from({ length: n }, (_, i) => 'p' + i)
      const pairs = roundRobin(ids).flat().map(([a, b]) => [a, b].sort().join('-'))
      expect(new Set(pairs).size).toBe((n * (n - 1)) / 2)
      expect(pairs.length).toBe((n * (n - 1)) / 2)
    }
  })
})

describe('Turnier komplett durchspielen', () => {
  it('K.O. mit 5 Spielern, Freilosen und Spiel um Platz 3', () => {
    const ps = players(['Lena', 'Tom', 'Max', 'Sara', 'Mia'])
    const t = createTournament({ name: 'Test', date: '2027-01-02', mode: 'single', players: ps, participants: singles(ps), settings: settings() })
    const states: Record<string, MatchState> = {}
    let tv = deriveTournament(t, states)
    expect(tv.matches.filter((m) => m.status === 'bye')).toHaveLength(3)
    let guard = 0
    while (!tv.finished && guard++ < 20) {
      const next = tv.matches.find((m) => m.status === 'ready')!
      expect(next).toBeTruthy()
      states[next.plan.id] = playMatch(tv, next.plan.id, 0)
      tv = deriveTournament(t, states)
    }
    expect(tv.finished).toBe(true)
    expect(tv.champion).toBe('lena')
    expect(tv.placements.map((p) => p.rank)).toEqual([1, 2, 3, 4])
    const stats = tournamentStats(tv, 'player')
    const lena = stats.find((s) => s.key === 'lena')!
    expect(lena.won).toBe(2)
    expect(average(lena)).toBeCloseTo(167, 0)
    expect(firstNine(lena)).toBeCloseTo(167, 0)
    expect(doubleRate(lena)).toBe(1)
    expect(lena.t180).toBe(lena.legsWon * 2)
    expect(lena.bestLeg).toBe(9)
    expect(lena.highFinish).toBe(141)
  })

  it('Gruppen + K.O.: Gruppenerste und -zweite kommen weiter', () => {
    const ps = players(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'])
    const t = createTournament({
      name: 'Gruppen',
      date: '2027-01-02',
      mode: 'single',
      players: ps,
      participants: singles(ps),
      settings: settings({ format: 'groups', thirdPlace: false }),
    })
    expect(t.groups).toHaveLength(2)
    const states: Record<string, MatchState> = {}
    let tv = deriveTournament(t, states)
    const firstKo = tv.matches.find((m) => m.plan.stage === 'ko')!
    expect(firstKo.status).toBe('waiting')
    let guard = 0
    while (!tv.finished && guard++ < 40) {
      const next = tv.matches.find((m) => m.status === 'ready')!
      states[next.plan.id] = playMatch(tv, next.plan.id, 0)
      tv = deriveTournament(t, states)
      if (next.plan.stage === 'group') expect(canReopen(tv, next.plan.id)).toBe(true)
    }
    expect(tv.finished).toBe(true)
    expect(Object.values(tv.groupComplete).every(Boolean)).toBe(true)
    // Die Gruppenersten müssen im Halbfinale stehen
    const semis = tv.matches.filter((m) => m.plan.stage === 'ko' && m.plan.round === 0)
    const inSemis = semis.flatMap((m) => [m.a, m.b])
    for (const g of t.groups) expect(inSemis).toContain(tv.standings[g.id][0].participantId)
    expect(canReopen(tv, semis[0].plan.id)).toBe(false)
  })

  it('Liga mit Teams', () => {
    const ps = players(['A', 'B', 'C', 'D', 'E', 'F'])
    const teams = drawTeams(ps, () => 0.5)
    expect(teams).toHaveLength(3)
    const t = createTournament({ name: 'Liga', date: '2027-01-02', mode: 'team', players: ps, participants: teams, settings: settings({ format: 'league' }) })
    const states: Record<string, MatchState> = {}
    let tv = deriveTournament(t, states)
    expect(tv.total).toBe(3)
    while (!tv.finished) {
      const next = tv.matches.find((m) => m.status === 'ready')!
      states[next.plan.id] = playMatch(tv, next.plan.id, 0)
      tv = deriveTournament(t, states)
    }
    expect(tv.placements).toHaveLength(3)
    const teamStats = tournamentStats(tv, 'participant')
    expect(teamStats.reduce((n, l) => n + l.won, 0)).toBe(3)
    const playerStats = tournamentStats(tv, 'player')
    // Im Team teilen sich zwei Spieler die Aufnahmen
    expect(playerStats.reduce((n, l) => n + l.darts, 0)).toBe(teamStats.reduce((n, l) => n + l.darts, 0))
  })
})

describe('Boards', () => {
  const live = (tid: string, id: string, board?: number): MatchState => ({ id, tid, startSide: 0, visits: [], board, updatedAt: 1 })

  it('verteilt Gruppenspiele spieltagweise und ohne Doppelbelegung', () => {
    const ps = players(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'])
    const t = createTournament({ name: 'x', date: '2027-01-02', mode: 'single', players: ps, participants: singles(ps), settings: settings({ format: 'groups', boards: 3 }) }, 't')
    const tv = deriveTournament(t, {})
    const ids = tv.boards.slots.map((s) => s.next?.plan.id)
    // Spieltag 1 aus Gruppe A und B zuerst
    expect(ids.every((id) => id && /^g\d-0-/.test(id))).toBe(true)
    const people = tv.boards.slots.flatMap((s) => [s.next!.a, s.next!.b])
    expect(new Set(people).size).toBe(people.length)
    expect(tv.boards.unsaved).toHaveLength(3)
  })

  it('hält gespeicherte Zuordnungen stabil und füllt freie Boards', () => {
    const ps = players(['A', 'B', 'C', 'D', 'E', 'F'])
    const t = createTournament({ name: 'x', date: '2027-01-02', mode: 'single', players: ps, participants: singles(ps), settings: settings({ format: 'league', boards: 2 }) }, 't')
    let tv = deriveTournament(t, {})
    const [m1, m2] = tv.boards.slots.map((s) => s.next!.plan.id)
    // Board 2 startet zuerst, Board 1 bleibt reserviert
    let states: Record<string, MatchState> = { [m1]: { ...live('t', m1, 1), startSide: null }, [m2]: live('t', m2, 2) }
    tv = deriveTournament(t, states)
    expect(tv.boards.slots[0].next?.plan.id).toBe(m1)
    expect(tv.boards.slots[1].live?.plan.id).toBe(m2)
    expect(tv.boards.unsaved).toHaveLength(0)
    // Spiel auf Board 2 endet -> nächstes bereites Spiel ohne beschäftigte Spieler kommt auf Board 2
    states = { ...states, [m2]: { ...playMatch(tv, m2, 0), board: 2 } }
    tv = deriveTournament(t, states)
    const next2 = tv.boards.slots[1].next!
    expect(next2).toBeTruthy()
    const onBoard1 = [tv.byId[m1].a, tv.byId[m1].b]
    expect(onBoard1).not.toContain(next2.a)
    expect(onBoard1).not.toContain(next2.b)
    expect(tv.boards.unsaved).toEqual([{ matchId: next2.plan.id, board: 2 }])
  })

  it('ruft Spiel um Platz 3 vor dem Finale auf', () => {
    const ps = players(['A', 'B', 'C', 'D'])
    const t = createTournament({ name: 'x', date: '2027-01-02', mode: 'single', players: ps, participants: singles(ps), settings: settings({ boards: 2 }) }, 't')
    let tv = deriveTournament(t, {})
    const states: Record<string, MatchState> = {}
    for (const id of ['ko0-0', 'ko0-1']) {
      states[id] = playMatch(tv, id, 0)
      tv = deriveTournament(t, states)
    }
    expect(tv.boards.slots.map((s) => s.next?.plan.id)).toEqual(['third', 'ko1-0'])
  })

  it('alte Turniere ohne Board-Angabe nutzen ein Board', () => {
    const ps = players(['A', 'B', 'C', 'D'])
    const t = createTournament({ name: 'x', date: '2027-01-02', mode: 'single', players: ps, participants: singles(ps), settings: settings() }, 't')
    const tv = deriveTournament(t, { 'ko0-1': live('t', 'ko0-1') })
    expect(tv.boards.count).toBe(1)
    expect(tv.boards.slots[0].live?.plan.id).toBe('ko0-1')
    expect(tv.boards.queue.map((m) => m.plan.id)).toEqual(['ko0-0'])
  })
})

describe('Boards nach Bedarf', () => {
  it('startet in jeder Gruppe gleichzeitig, statt eine Gruppe zu bevorzugen', () => {
    const ps = players(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'])
    const t = createTournament({ name: 'x', date: '2027-01-02', mode: 'single', players: ps, participants: singles(ps), settings: settings({ format: 'groups', boards: 2 }) }, 't')
    const tv = deriveTournament(t, {})
    expect(tv.boards.slots.map((s) => s.next!.plan.groupId).sort()).toEqual(['g0', 'g1'])
  })

  it('gibt Spielern mit weniger Spielen den Vorrang (Pause für die, die gerade gespielt haben)', () => {
    const ps = players(['A', 'B', 'C', 'D', 'E', 'F'])
    const t = createTournament({ name: 'x', date: '2027-01-02', mode: 'single', players: ps, participants: singles(ps), settings: settings({ format: 'league', boards: 2 }) }, 't')
    let tv = deriveTournament(t, {})
    const [m1, m2] = tv.boards.slots.map((s) => s.next!.plan.id)
    let states: Record<string, MatchState> = {
      [m1]: { id: m1, tid: 't', startSide: 0, visits: [], board: 1, updatedAt: 1 },
      [m2]: { id: m2, tid: 't', startSide: 0, visits: [], board: 2, updatedAt: 1 },
    }
    tv = deriveTournament(t, states)
    states = { ...states, [m1]: { ...playMatch(tv, m1, 0), board: 1 } }
    tv = deriveTournament(t, states)
    const next = tv.boards.slots[0].next!
    const justPlayed = [tv.byId[m1].a, tv.byId[m1].b]
    // die beiden, die noch gar nicht gespielt haben, kommen zuerst
    expect(justPlayed).not.toContain(next.a)
    expect(justPlayed).not.toContain(next.b)
  })
})

describe('Unmögliche Aufnahmen', () => {
  const sides: [string[], string[]] = [['m'], ['d']]
  const v = (s: Side, pts: number, extra: Partial<Visit> = {}): Visit => ({ s, p: s ? 'd' : 'm', pts, th: pts, d: 3, dd: 0, ...extra })

  it('zählt eine Aufnahme, die den Rest unter 0 bringt, als überworfen', () => {
    // Daniel steht auf 24 und bekommt 30 gutgeschrieben (alter Fehler) – das ist ein Bust
    const visits = [v(0, 140), v(1, 180), v(0, 140), v(1, 180), v(0, 100), v(1, 117), v(0, 0), v(1, 30, { dd: 3 })]
    const view = replay(M501, 0, visits, sides)
    expect(view.remaining[1]).toBe(24)
    const last = view.current!.visits.at(-1)!
    expect(last.pts).toBe(0)
    expect(last.b).toBe(true)
  })

  it('lässt bei Double Out keinen Rest von 1 und keine 0 ohne Checkout zu', () => {
    const one = replay(M501, 0, [v(0, 180), v(1, 0), v(0, 180), v(1, 0), v(0, 140)], sides)
    expect(one.remaining[0]).toBe(141)
    const zero = replay(M501, 0, [v(0, 180), v(1, 0), v(0, 180), v(1, 0), v(0, 141)], sides)
    expect(zero.remaining[0]).toBe(141)
    expect(zero.legsWonTotal).toEqual([0, 0])
  })

  it('beginnt jedes Leg wieder bei der Startpunktzahl', () => {
    const leg1 = [v(0, 180), v(1, 0), v(0, 180), v(1, 0), v(0, 141, { c: true })]
    const view = replay(M501, 0, [...leg1, v(1, 180), v(0, 180)], sides)
    expect(view.remaining).toEqual([321, 321])
  })
})
