import { useMemo, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { average, doubleRate, firstNine, type StatLine } from '../../domain/stats'
import { allTimeStats, tournamentStats, type StatsBy, type TournamentView } from '../../domain/tournament'
import { useAllTournamentViews, useTournamentView } from '../../store/StoreContext'
import { Segmented } from '../components'
import { dateDe, fmt2, pct } from '../format'
import { recordTiles } from '../records'

interface Column {
  key: string
  label: string
  title?: string
  get: (l: StatLine) => number | null
  show: (l: StatLine) => string
  better: 'max' | 'min'
}

const dash = (n: number | null, f: (n: number) => string = String) => (n === null ? '–' : f(n))

const COLUMNS: Column[] = [
  { key: 'matches', label: 'Spiele', get: (l) => l.matches, show: (l) => String(l.matches), better: 'max' },
  { key: 'won', label: 'Siege', get: (l) => l.won, show: (l) => String(l.won), better: 'max' },
  { key: 'legs', label: 'Legs', title: 'Gewonnene : verlorene Legs', get: (l) => l.legsWon - l.legsLost, show: (l) => `${l.legsWon} : ${l.legsLost}`, better: 'max' },
  { key: 'avg', label: 'Ø', title: '3-Dart-Average', get: (l) => (l.darts ? average(l) : null), show: (l) => (l.darts ? fmt2(average(l)) : '–'), better: 'max' },
  { key: 'f9', label: 'First 9 Ø', get: (l) => (l.f9Darts ? firstNine(l) : null), show: (l) => (l.f9Darts ? fmt2(firstNine(l)) : '–'), better: 'max' },
  {
    key: 'dq',
    label: 'Doppelquote',
    title: 'Checkouts geteilt durch Darts aufs Doppel',
    get: (l) => (l.doubleDarts ? doubleRate(l) : null),
    show: (l) => (l.doubleDarts ? `${pct(doubleRate(l))} (${l.checkouts}/${l.doubleDarts})` : '–'),
    better: 'max',
  },
  { key: 't180', label: '180er', get: (l) => l.t180, show: (l) => String(l.t180), better: 'max' },
  { key: 't140', label: '140+', get: (l) => l.t140, show: (l) => String(l.t140), better: 'max' },
  { key: 't100', label: '100+', get: (l) => l.t100, show: (l) => String(l.t100), better: 'max' },
  { key: 'hf', label: 'High Finish', get: (l) => l.highFinish || null, show: (l) => dash(l.highFinish || null), better: 'max' },
  { key: 'bl', label: 'Bestes Leg', title: 'Wenigste Darts in einem gewonnenen Leg', get: (l) => l.bestLeg, show: (l) => dash(l.bestLeg, (n) => `${n} Darts`), better: 'min' },
  { key: 'hs', label: 'Top-Aufnahme', title: 'Höchste Aufnahme', get: (l) => l.highScore || null, show: (l) => dash(l.highScore || null), better: 'max' },
]

function StatsTable({ lines, who }: { lines: StatLine[]; who: string }) {
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' }>({ key: 'avg', dir: 'desc' })
  const played = lines.filter((l) => l.darts > 0)

  const best = useMemo(() => {
    const out: Record<string, number | null> = {}
    for (const c of COLUMNS) {
      const vals = played.map(c.get).filter((v): v is number => v !== null && v > 0 && Number.isFinite(v))
      out[c.key] = vals.length ? (c.better === 'max' ? Math.max(...vals) : Math.min(...vals)) : null
    }
    return out
  }, [played])

  const sorted = useMemo(() => {
    const col = COLUMNS.find((c) => c.key === sort.key)
    const rows = [...lines]
    rows.sort((a, b) => {
      if (!col) return a.name.localeCompare(b.name, 'de')
      const va = col.get(a)
      const vb = col.get(b)
      if (va === null && vb === null) return a.name.localeCompare(b.name, 'de')
      if (va === null) return 1
      if (vb === null) return -1
      return sort.dir === 'asc' ? va - vb : vb - va
    })
    if (!col) return sort.dir === 'asc' ? rows : rows.reverse()
    return rows
  }, [lines, sort])

  const toggle = (key: string) => {
    const col = COLUMNS.find((c) => c.key === key)
    const natural = key === 'name' ? 'asc' : col?.better === 'min' ? 'asc' : 'desc'
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: natural }))
  }
  const ariaSort = (key: string) => (sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined)

  if (!lines.length) return <p className="empty">Noch keine Daten.</p>

  return (
    <div className="table-wrap">
      <table className="dense" style={{ minWidth: 1040 }}>
        <thead>
          <tr>
            <th className="c">#</th>
            <th aria-sort={ariaSort('name')}>
              <button type="button" onClick={() => toggle('name')}>
                {who}
              </button>
            </th>
            {COLUMNS.map((c) => (
              <th key={c.key} className="r" aria-sort={ariaSort(c.key)} title={c.title}>
                <button type="button" onClick={() => toggle(c.key)}>
                  {c.label}
                  {sort.key === c.key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((l, i) => (
            <tr key={l.key}>
              <td className="c muted">{i + 1}</td>
              <td style={{ fontWeight: 600 }}>{l.name}</td>
              {COLUMNS.map((c) => {
                const v = c.get(l)
                const isBest = l.darts > 0 && v !== null && best[c.key] !== null && Math.abs(v - best[c.key]!) < 1e-9 && played.length > 1
                return (
                  <td key={c.key} className={`r ${isBest ? 'best' : ''}`}>
                    {c.show(l)}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function StatsBody({ lines, by, setBy, teamsAvailable, title, eyebrow, back }: {
  lines: StatLine[]
  by: StatsBy
  setBy: (b: StatsBy) => void
  teamsAvailable: boolean
  title: string
  eyebrow: string
  back?: ReactNode
}) {
  const tiles = recordTiles(lines)
  return (
    <main className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          {teamsAvailable && (
            <Segmented
              label="Statistik für"
              value={by}
              options={[
                { value: 'player', label: 'Spieler' },
                { value: 'participant', label: 'Teams' },
              ]}
              onChange={setBy}
            />
          )}
          {back}
        </div>
      </div>
      {tiles.length > 0 ? (
        <section aria-labelledby="best" className="stack">
          <h2 id="best">Bestwerte</h2>
          <div className="tiles">
            {tiles.map((t) => (
              <div key={t.label} className="tile">
                <span className="muted" style={{ fontSize: 13 }}>
                  {t.label}
                </span>
                <span className="value num">{t.value}</span>
                <span style={{ fontWeight: 600 }}>{t.who}</span>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <p className="empty">Sobald die ersten Aufnahmen eingetragen sind, erscheinen hier die Bestwerte.</p>
      )}
      <section aria-labelledby="table" className="stack">
        <h2 id="table">{by === 'participant' ? 'Alle Teams' : 'Alle Spieler'}</h2>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          Zum Sortieren auf eine Spaltenüberschrift tippen. Der beste Wert jeder Spalte ist hervorgehoben.
        </p>
        <StatsTable lines={lines} who={by === 'participant' ? 'Team' : 'Spieler'} />
      </section>
    </main>
  )
}

function TournamentStats({ tv }: { tv: TournamentView }) {
  const [by, setBy] = useState<StatsBy>('player')
  const lines = useMemo(() => tournamentStats(tv, by), [tv, by])
  return (
    <StatsBody
      lines={lines}
      by={by}
      setBy={setBy}
      teamsAvailable={tv.t.mode === 'team'}
      eyebrow={`Statistiken · ${dateDe(tv.t.date)}`}
      title={tv.t.name}
      back={
        <Link className="btn" to={`/t/${tv.t.id}`}>
          Zum Turnierplan
        </Link>
      }
    />
  )
}

function AllTimeStats({ views }: { views: TournamentView[] }) {
  const [by, setBy] = useState<StatsBy>('player')
  const lines = useMemo(() => allTimeStats(views, by), [views, by])
  const teams = views.some((v) => v.t.mode === 'team')
  return (
    <StatsBody
      lines={lines}
      by={by}
      setBy={setBy}
      teamsAvailable={teams}
      eyebrow={`Allzeit · ${views.length} ${views.length === 1 ? 'Turnier' : 'Turniere'}`}
      title="Statistiken"
    />
  )
}

function TournamentStatsRoute({ id }: { id: string }) {
  const { tv } = useTournamentView(id)
  if (tv === undefined) return <div className="page-loading">Lade Statistiken …</div>
  if (tv === null)
    return (
      <main className="page">
        <h1>Turnier nicht gefunden</h1>
        <Link to="/">Zur Übersicht</Link>
      </main>
    )
  return <TournamentStats tv={tv} />
}

function AllTimeRoute() {
  const views = useAllTournamentViews()
  if (!views) return <div className="page-loading">Lade Statistiken …</div>
  return <AllTimeStats views={views} />
}

export function StatsPage() {
  const { id } = useParams()
  return id ? <TournamentStatsRoute id={id} /> : <AllTimeRoute />
}
