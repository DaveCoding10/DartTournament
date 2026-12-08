export type ID = string
export type Side = 0 | 1
export type InMode = 'straight' | 'double'
export type OutMode = 'double' | 'master' | 'straight'
export type Format = 'ko' | 'groups' | 'league'
export type StartRule = 'bull' | 'random' | 'first'
export type InputMode = 'visit' | 'darts'
export type TournamentMode = 'single' | 'team'

export interface Player {
  id: ID
  name: string
}

/** Ein Teilnehmer im Turnier: ein Spieler (Einzel) oder ein Zweier-Team. */
export interface Participant {
  id: ID
  name: string
  playerIds: ID[]
}

export interface MatchSettings {
  startScore: number
  inMode: InMode
  outMode: OutMode
  /** Best of X Legs (pro Satz, falls mit Sätzen gespielt wird). Immer ungerade. */
  bestOfLegs: number
  /** Best of X Sätze. 1 = ohne Sätze. */
  bestOfSets: number
}

export interface TournamentSettings {
  format: Format
  match: MatchSettings
  thirdPlace: boolean
  groupCount: number
  qualifiersPerGroup: number
  startRule: StartRule
  inputMode: InputMode
  /** Anzahl Dartscheiben (Boards), auf denen gleichzeitig gespielt wird. Fehlt bei alten Turnieren = 1. */
  boards?: number
}

/** Woher ein Platz in einem Spiel kommt. participantId null = Freilos. */
export type Source =
  | { kind: 'entry'; participantId: ID | null }
  | { kind: 'winner'; matchId: ID }
  | { kind: 'loser'; matchId: ID }
  | { kind: 'group'; groupId: ID; rank: number }

export type Stage = 'group' | 'league' | 'ko' | 'third'

export interface MatchPlan {
  id: ID
  stage: Stage
  /** Runde (K.O.) bzw. Spieltag (Gruppe/Liga), ab 0. */
  round: number
  index: number
  groupId?: ID
  label: string
  a: Source
  b: Source
}

export interface Group {
  id: ID
  name: string
  participantIds: ID[]
}

export interface Tournament {
  id: ID
  name: string
  /** ISO-Datum yyyy-mm-dd */
  date: string
  mode: TournamentMode
  players: Player[]
  participants: Participant[]
  settings: TournamentSettings
  groups: Group[]
  plan: MatchPlan[]
  createdAt: number
  updatedAt: number
}

/** Eine Aufnahme (bis zu 3 Darts). */
export interface Visit {
  /** Seite im Spiel: 0 = erster Teilnehmer, 1 = zweiter */
  s: Side
  /** Spieler, der geworfen hat */
  p: ID
  /** gezählte Punkte (0 bei Bust) */
  pts: number
  /** eingegebene / geworfene Punkte */
  th: number
  /** Anzahl geworfener Darts */
  d: number
  /** Darts auf ein Doppel (für die Doppelquote) */
  dd: number
  /** überworfen */
  b?: boolean
  /** Leg beendet (Checkout) */
  c?: boolean
  /** Einzeldarts, z. B. ["T20", "S5", "D16"] */
  ds?: string[]
}

export interface MatchState {
  id: ID
  tid: ID
  /** Wer das erste Leg beginnt; null = noch nicht festgelegt */
  startSide: Side | null
  visits: Visit[]
  /** Board, auf dem das Spiel läuft bzw. als Nächstes gespielt wird */
  board?: number | null
  updatedAt: number
}
