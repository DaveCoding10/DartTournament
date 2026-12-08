import { average, doubleRate, firstNine, type StatLine } from '../domain/stats'
import { fmt2, pct } from './format'

export interface RecordTile {
  label: string
  value: string
  who: string
}

function best(
  lines: StatLine[],
  metric: (l: StatLine) => number | null,
  better: 'max' | 'min',
): { value: number; who: string } | null {
  let top: number | null = null
  let names: string[] = []
  for (const l of lines) {
    const v = metric(l)
    if (v === null || !Number.isFinite(v)) continue
    if (top === null || (better === 'max' ? v > top + 1e-9 : v < top - 1e-9)) {
      top = v
      names = [l.name]
    } else if (Math.abs(v - top) < 1e-9) names.push(l.name)
  }
  return top === null ? null : { value: top, who: names.join(', ') }
}

/** Bestwerte für die Bestenliste. */
export function recordTiles(lines: StatLine[]): RecordTile[] {
  const played = lines.filter((l) => l.darts > 0)
  const withDoubles = played.filter((l) => l.doubleDarts >= 5)
  const tiles: RecordTile[] = []
  const add = (label: string, r: { value: number; who: string } | null, fmt: (n: number) => string) => {
    if (r) tiles.push({ label, value: fmt(r.value), who: r.who })
  }
  add('Bester Average', best(played, average, 'max'), fmt2)
  add('Bester First-9-Average', best(played.filter((l) => l.f9Darts > 0), firstNine, 'max'), fmt2)
  add('Meiste 180er', best(played, (l) => (l.t180 > 0 ? l.t180 : null), 'max'), String)
  add('Beste Doppelquote', best(withDoubles.length ? withDoubles : played.filter((l) => l.doubleDarts > 0), doubleRate, 'max'), pct)
  add('Höchstes Finish', best(played, (l) => (l.highFinish > 0 ? l.highFinish : null), 'max'), String)
  add('Kürzestes Leg', best(played, (l) => l.bestLeg, 'min'), (n) => `${n} Darts`)
  add('Höchste Aufnahme', best(played, (l) => (l.highScore > 0 ? l.highScore : null), 'max'), String)
  add('Meiste 100+ Aufnahmen', best(played, (l) => (l.t100 + l.t140 + l.t180 > 0 ? l.t100 + l.t140 + l.t180 : null), 'max'), String)
  return tiles
}
