import type { OutMode } from './types'

/** Dart-Notation: S20, D16, T19, S25 (25), D25 (Bull = 50), M (daneben). */
export type Dart = string

export function dartValue(d: Dart): number {
  if (d === 'M') return 0
  const mult = d[0] === 'T' ? 3 : d[0] === 'D' ? 2 : 1
  return mult * Number(d.slice(1))
}

export function isDouble(d: Dart): boolean {
  return d[0] === 'D'
}

export function isTreble(d: Dart): boolean {
  return d[0] === 'T'
}

export function dartLabel(d: Dart): string {
  if (d === 'M') return '0'
  if (d === 'D25') return 'Bull'
  if (d[0] === 'S') return d.slice(1)
  return d
}

/** Darf mit diesem Dart ein Leg beendet werden? */
export function isFinishingDart(d: Dart, out: OutMode): boolean {
  if (out === 'straight') return d !== 'M'
  if (out === 'double') return isDouble(d)
  return isDouble(d) || isTreble(d)
}

/** Ist dieser Rest mit einem einzigen gültigen Dart checkbar? (zählt als Wurf aufs Doppel) */
export function isOneDartFinish(rem: number, out: OutMode): boolean {
  if (out === 'straight') return false
  if (rem === 50 || (rem >= 2 && rem <= 40 && rem % 2 === 0)) return true
  return out === 'master' && rem >= 3 && rem <= 60 && rem % 3 === 0
}

/** Mit 3 Darts nicht werfbare Punktzahlen. */
export const IMPOSSIBLE_SCORES = [163, 166, 169, 172, 173, 175, 176, 178, 179]

export function isPossibleScore(n: number): boolean {
  return Number.isInteger(n) && n >= 0 && n <= 180 && !IMPOSSIBLE_SCORES.includes(n)
}

const range = (from: number, to: number) => {
  const out: number[] = []
  for (let i = from; from <= to ? i <= to : i >= to; i += from <= to ? 1 : -1) out.push(i)
  return out
}

const DOUBLE_PREF = [20, 16, 18, 12, 10, 8, 19, 17, 15, 14, 13, 11, 9, 7, 6, 5, 4, 3, 2, 1].map((n) => 'D' + n)

function finishers(out: OutMode): Dart[] {
  if (out === 'double') return [...DOUBLE_PREF, 'D25']
  if (out === 'master') return [...DOUBLE_PREF, 'D25', ...range(20, 1).map((n) => 'T' + n)]
  return [...range(20, 1).map((n) => 'S' + n), 'S25', ...DOUBLE_PREF, 'D25', ...range(20, 1).map((n) => 'T' + n)]
}

/** Ein einzelner Dart, der genau x Punkte bringt (bevorzugt einfache Felder). */
function setupDart(x: number): Dart | null {
  if (x >= 1 && x <= 20) return 'S' + x
  if (x === 25) return 'S25'
  if (x === 50) return 'D25'
  if (x > 0 && x % 3 === 0 && x / 3 <= 20) return 'T' + x / 3
  if (x > 0 && x % 2 === 0 && x / 2 <= 20) return 'D' + x / 2
  return null
}

const FIRST_DARTS: Dart[] = [
  ...range(20, 1).map((n) => 'T' + n),
  'D25',
  'S25',
  ...range(20, 1).map((n) => 'S' + n),
]

function findRoute(rem: number, n: number, out: OutMode): Dart[] | null {
  if (rem <= 0) return null
  const fin = finishers(out)
  if (n === 1) {
    const f = fin.find((d) => dartValue(d) === rem)
    return f ? [f] : null
  }
  if (n === 2) {
    for (const f of fin) {
      const s = setupDart(rem - dartValue(f))
      if (s) return [s, f]
    }
    return null
  }
  for (const first of FIRST_DARTS) {
    const rest = findRoute(rem - dartValue(first), 2, out)
    if (rest) return [first, ...rest]
  }
  return null
}

/** Finish-Weg mit höchstens `dartsLeft` Darts, oder null wenn nicht möglich. */
export function checkoutRoute(rem: number, out: OutMode, dartsLeft = 3): Dart[] | null {
  for (let n = 1; n <= dartsLeft; n++) {
    const r = findRoute(rem, n, out)
    if (r) return r
  }
  return null
}

/** Mindestanzahl Darts, um diesen Rest zu checken (oder null). */
export function minDartsToFinish(rem: number, out: OutMode): number | null {
  const r = checkoutRoute(rem, out, 3)
  return r ? r.length : null
}
