import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { checkoutRoute, dartLabel, dartValue, type Dart } from '../../domain/darts'
import { checkVisitScore, replay, scoreDarts, shouldAskDoubleDarts, type MatchView } from '../../domain/match'
import { addMatch, average, doubleRate, emptyLine, firstNine } from '../../domain/stats'
import { canReopen, type ResolvedMatch, type TournamentView } from '../../domain/tournament'
import type { ID, InputMode, MatchState, Participant, Side, Visit } from '../../domain/types'
import { useAuth, useStore, useTournamentView } from '../../store/StoreContext'
import { reportSaveError, Segmented, StatusPill } from '../components'
import { fmt2, IN_LABEL, OUT_LABEL, pct } from '../format'

const QUICK = [26, 41, 45, 60, 81, 85, 100, 140, 180]

/** Rückfrage zur gerade eingegebenen Aufnahme; `at` = Anzahl Aufnahmen beim Eingeben */
type Prompt =
  | { kind: 'checkout'; at: number; thrown: number; minDarts: number; darts: number | null }
  | { kind: 'double'; at: number; thrown: number; bust: boolean }

function playerName(tv: TournamentView, id: ID | null) {
  return tv.t.players.find((p) => p.id === id)?.name ?? ''
}

function PlayerPanel({
  tv,
  view,
  side,
  part,
  pendingDarts,
}: {
  tv: TournamentView
  view: MatchView
  side: Side
  part: Participant
  pendingDarts: Dart[]
}) {
  const s = tv.t.settings.match
  const active = view.turn === side && !view.finished
  const line = emptyLine(part.id, part.name)
  addMatch(line, view, side, null, false)
  const rem = view.remaining[side]
  const pendingSum = active ? pendingDarts.reduce((n, d) => n + dartValue(d), 0) : 0
  const shownRem = active && pendingDarts.length ? Math.max(0, rem - pendingSum) : rem
  const dartsLeft = active ? 3 - pendingDarts.length : 3
  const route = view.finished ? null : checkoutRoute(shownRem, s.outMode, dartsLeft)
  const notOpened = s.inMode === 'double' && !view.opened[side] && !view.finished
  const legVisits = view.current?.visits.filter((v) => v.s === side) ?? []
  const last = [...legVisits].reverse().slice(0, 6)
  const won = view.withSets ? view.setsWon[side] : view.legsWonTotal[side]

  return (
    <section className={`player ${active ? 'active' : ''}`} aria-label={`${part.name}${active ? ', am Wurf' : ''}`}>
      <div className="top">
        <div style={{ minWidth: 0 }}>
          <h2>{part.name}</h2>
          {part.playerIds.length > 1 && (
            <div className="thrower">
              {active && view.currentPlayer ? (
                <>
                  Am Wurf: <strong>{playerName(tv, view.currentPlayer)}</strong>
                </>
              ) : view.current ? (
                <>
                  Als Nächstes: {playerName(tv, part.playerIds[(legVisits.length + view.current.index) % part.playerIds.length])}
                </>
              ) : (
                '\u00a0'
              )}
            </div>
          )}
        </div>
        <div className="legs">
          {view.withSets && (
            <span>
              Sätze<strong>{view.setsWon[side]}</strong>
            </span>
          )}
          <span>
            Legs<strong>{view.withSets ? view.legsWonInSet[side] : won}</strong>
          </span>
        </div>
      </div>
      <div style={{ height: 26 }}>{active && <span className="badge-turn">Am Wurf</span>}</div>
      <p className="remaining">{view.finished ? (view.winner === side ? 'Sieg' : '–') : shownRem}</p>
      <div className="finish">
        {notOpened ? (
          <span>Double In: erst ein Doppel treffen</span>
        ) : route ? (
          <>
            <span style={{ marginRight: 4 }}>Finish</span>
            {route.map((d, i) => (
              <span key={i} className="d">
                {dartLabel(d)}
              </span>
            ))}
          </>
        ) : view.finished ? null : (
          <span>Noch kein Finish möglich</span>
        )}
      </div>
      <dl className="pstats">
        <div>
          <dt>Ø 3-Dart</dt>
          <dd>{fmt2(average(line))}</dd>
        </div>
        <div>
          <dt>First 9 Ø</dt>
          <dd>{line.f9Darts ? fmt2(firstNine(line)) : '–'}</dd>
        </div>
        <div>
          <dt>Doppelquote</dt>
          <dd>{line.doubleDarts ? `${line.checkouts}/${line.doubleDarts} · ${pct(doubleRate(line))}` : '–'}</dd>
        </div>
        <div>
          <dt>Höchstes Finish</dt>
          <dd>{line.highFinish || '–'}</dd>
        </div>
        <div>
          <dt>100+ / 140+</dt>
          <dd>
            {line.t100} / {line.t140}
          </dd>
        </div>
        <div>
          <dt>180er</dt>
          <dd>{line.t180}</dd>
        </div>
      </dl>
      <div>
        <p className="muted" style={{ margin: '0 0 8px', fontSize: 12 }}>
          Letzte Aufnahmen · {legVisits.reduce((n, v) => n + v.d, 0)} Darts in diesem Leg
        </p>
        <div className="last-visits">
          {last.map((v, i) => (
            <span key={i} className={v.b ? 'bust' : ''} title={v.ds ? v.ds.map(dartLabel).join(' ') : undefined}>
              {v.b ? v.th : v.pts}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}

function Choice({ title, hint, options, onPick, onCancel }: { title: string; hint?: string; options: { label: string; value: number }[]; onPick: (n: number) => void; onCancel: () => void }) {
  return (
    <div className="prompt" role="dialog" aria-label={title}>
      <h3>{title}</h3>
      {hint && (
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          {hint}
        </p>
      )}
      <div className={`keys ${options.length === 4 ? 'k4' : ''}`}>
        {options.map((o) => (
          <button key={o.value} type="button" className="key" onClick={() => onPick(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
      <button type="button" className="btn ghost" onClick={onCancel}>
        Abbrechen
      </button>
    </div>
  )
}

function InputPanel({
  tv,
  m,
  view,
  state,
  save,
  pending,
  setPending,
}: {
  tv: TournamentView
  m: ResolvedMatch
  view: MatchView
  state: MatchState
  save: (visits: Visit[]) => void
  pending: Dart[]
  setPending: (d: Dart[]) => void
}) {
  const s = tv.t.settings.match
  const [mode, setMode] = useState<InputMode>(tv.t.settings.inputMode)
  const [input, setInput] = useState('')
  const [msg, setMsg] = useState('')
  const [openPrompt, setPrompt] = useState<Prompt | null>(null)
  // Eine Rückfrage gilt nur für den Spielstand, bei dem sie gestellt wurde –
  // hat sich inzwischen etwas geändert, verfällt sie (nie beim falschen Spieler zählen)
  const at = state.visits.length
  const prompt = openPrompt && openPrompt.at === at ? openPrompt : null
  const [mult, setMult] = useState<'S' | 'D' | 'T'>('S')
  const turn = view.turn as Side
  const rem = view.remaining[turn]
  const parts = [m.a, m.b].map((id) => tv.t.participants.find((p) => p.id === id)!)
  const thrower = parts[turn].playerIds.length > 1 ? playerName(tv, view.currentPlayer) : parts[turn].name

  const commit = (v: Omit<Visit, 's' | 'p'>) => {
    // Sicherheitsnetz: was den Rest unter 0 (bzw. auf 1/0 ohne Checkout) bringt, ist überworfen
    const left = rem - v.pts
    if (!v.c && v.pts > 0 && (left <= 0 || (left === 1 && s.outMode !== 'straight'))) v = { ...v, pts: 0, b: true }
    const visit: Visit = { s: turn, p: view.currentPlayer ?? parts[turn].playerIds[0], ...v }
    const visits = [...state.visits, visit]
    const after = replay(s, state.startSide, visits, [parts[0].playerIds, parts[1].playerIds])
    let text = ''
    if (visit.c) {
      if (after.finished) text = `${parts[turn].name} gewinnt das Spiel!`
      else if (after.setsWon[turn] > view.setsWon[turn]) text = `${parts[turn].name} gewinnt den Satz!`
      else text = `${parts[turn].name} checkt ${visit.pts} und gewinnt das Leg!`
    } else if (visit.b) text = `Überworfen – ${thrower} bleibt auf ${rem}`
    else if (visit.pts === 180) text = 'One hundred and eighty!'
    setMsg(text)
    setInput('')
    setPrompt(null)
    setPending([])
    setMult('S')
    save(visits)
  }

  const submitVisit = (thrown: number) => {
    const check = checkVisitScore(rem, thrown, s.outMode)
    if (!check.ok) {
      setMsg(check.error)
      setInput('')
      return
    }
    if (check.checkout) {
      if (s.outMode === 'straight') {
        if (check.minDarts >= 3) commit({ pts: thrown, th: thrown, d: 3, dd: 0, c: true })
        else setPrompt({ kind: 'checkout', at, thrown, minDarts: check.minDarts, darts: null })
      } else if (check.minDarts >= 3) setPrompt({ kind: 'checkout', at, thrown, minDarts: 3, darts: 3 })
      else setPrompt({ kind: 'checkout', at, thrown, minDarts: check.minDarts, darts: null })
      return
    }
    if (shouldAskDoubleDarts(rem, thrown, s.outMode, check.bust)) {
      setPrompt({ kind: 'double', at, thrown, bust: check.bust })
      return
    }
    commit({ pts: check.bust ? 0 : thrown, th: thrown, d: 3, dd: 0, b: check.bust || undefined })
  }

  const pickCheckoutDarts = (darts: number) => {
    if (!prompt || prompt.kind !== 'checkout') return
    if (s.outMode === 'straight') commit({ pts: prompt.thrown, th: prompt.thrown, d: darts, dd: 0, c: true })
    else if (darts === 1) commit({ pts: prompt.thrown, th: prompt.thrown, d: 1, dd: 1, c: true })
    else setPrompt({ ...prompt, darts })
  }

  const throwDart = (d: Dart) => {
    const darts = [...pending, d]
    const res = scoreDarts(rem, darts, view.opened[turn], s.inMode, s.outMode)
    setMult('S')
    if (res.complete) {
      const th = darts.slice(0, res.used).reduce((n, x) => n + dartValue(x), 0)
      commit({ pts: res.pts, th, d: res.used, dd: res.dd, b: res.bust || undefined, c: res.checkout || undefined, ds: darts.slice(0, res.used) })
    } else {
      setMsg('')
      setPending(darts)
    }
  }

  const undo = () => {
    setPrompt(null)
    if (mode === 'darts' && pending.length) {
      setPending(pending.slice(0, -1))
      return
    }
    if (input) {
      setInput('')
      return
    }
    if (!state.visits.length) {
      setMsg('Nichts zum Rückgängigmachen')
      return
    }
    save(state.visits.slice(0, -1))
    setMsg('Letzte Aufnahme zurückgenommen')
  }

  const press = (digit: string) => {
    setMsg('')
    setInput((cur) => (cur.length >= 3 || (cur === '' && digit === '0') ? cur : cur + digit))
  }
  const ok = () => {
    if (!input) {
      setMsg('Bitte zuerst Punkte eingeben')
      return
    }
    submitVisit(Number(input))
  }

  // Tastatur am Laptop: Ziffern, Enter, Rücktaste
  useEffect(() => {
    if (mode !== 'visit' || prompt) return
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) return
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') setInput((c) => c.slice(0, -1))
      else if (e.key === 'Enter') {
        e.preventDefault()
        ok()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

  return (
    <section className="input-panel" aria-labelledby="eingabe">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <h2 id="eingabe" style={{ fontSize: 16, fontFamily: 'inherit', fontWeight: 600, color: 'var(--text2)' }}>
          {thrower} ist am Wurf
        </h2>
        <div className="tabs" role="group" aria-label="Eingabeart">
          <button type="button" aria-pressed={mode === 'visit'} onClick={() => (setMode('visit'), setPending([]))}>
            Aufnahme
          </button>
          <button type="button" aria-pressed={mode === 'darts'} onClick={() => (setMode('darts'), setInput(''))}>
            Einzeldarts
          </button>
        </div>
      </div>

      {mode === 'visit' ? (
        <div className="input-display">
          <output aria-live="polite" className={input ? '' : 'empty-val'}>
            {input || '–'}
          </output>
          <span className="muted" style={{ fontSize: 14 }}>
            Punkte
          </span>
        </div>
      ) : (
        <div className="input-display" aria-live="polite">
          <span style={{ display: 'flex', gap: 8 }}>
            {[0, 1, 2].map((i) => (
              <span key={i} className="chip" style={{ minWidth: 52, justifyContent: 'center', fontSize: 18, color: pending[i] ? 'var(--text)' : 'var(--input-off)' }}>
                {pending[i] ? dartLabel(pending[i]) : `${i + 1}.`}
              </span>
            ))}
          </span>
          <span className="display num" style={{ fontSize: 28, fontWeight: 700 }}>
            {pending.reduce((n, d) => n + dartValue(d), 0)}
          </span>
        </div>
      )}
      <p className="status-msg" role="status">
        {msg}
      </p>

      {prompt?.kind === 'checkout' && prompt.darts === null && (
        <Choice
          title={`Checkout ${prompt.thrown}! Mit wie vielen Darts?`}
          options={range(prompt.minDarts, 3).map((n) => ({ value: n, label: `${n}` }))}
          onPick={pickCheckoutDarts}
          onCancel={() => setPrompt(null)}
        />
      )}
      {prompt?.kind === 'checkout' && prompt.darts !== null && (
        <Choice
          title="Wie viele Darts davon aufs Doppel?"
          hint="Für die Doppelquote – inklusive des Treffers."
          options={range(1, prompt.darts).map((n) => ({ value: n, label: `${n}` }))}
          onPick={(dd) => commit({ pts: prompt.thrown, th: prompt.thrown, d: prompt.darts!, dd, c: true })}
          onCancel={() => setPrompt(null)}
        />
      )}
      {prompt?.kind === 'double' && (
        <Choice
          title="Wie viele Darts aufs Doppel?"
          hint={prompt.bust ? 'Überworfen – für die Doppelquote bitte trotzdem angeben.' : 'Für die Doppelquote. Kein Versuch = 0.'}
          options={range(0, 3).map((n) => ({ value: n, label: `${n}` }))}
          onPick={(dd) => commit({ pts: prompt.bust ? 0 : prompt.thrown, th: prompt.thrown, d: 3, dd, b: prompt.bust || undefined })}
          onCancel={() => setPrompt(null)}
        />
      )}

      {!prompt && mode === 'visit' && (
        <>
          {s.inMode === 'double' && !view.opened[turn] && (
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              Double In: nur die Punkte ab dem ersten Doppel eintragen.
            </p>
          )}
          <div className="keys">
            {QUICK.map((q) => (
              <button key={q} type="button" className="key quick" onClick={() => submitVisit(q)}>
                {q}
              </button>
            ))}
          </div>
          <div className="keys">
            {range(1, 9).map((d) => (
              <button key={d} type="button" className="key" onClick={() => press(String(d))}>
                {d}
              </button>
            ))}
            <button type="button" className="key" aria-label="Letzte Ziffer löschen" onClick={() => setInput((c) => c.slice(0, -1))}>
              ⌫
            </button>
            <button type="button" className="key" onClick={() => press('0')}>
              0
            </button>
            <button type="button" className="key ok" onClick={ok}>
              OK
            </button>
          </div>
          <div className="key-row">
            <button type="button" className="btn" onClick={undo}>
              Rückgängig
            </button>
            <button type="button" className="btn" onClick={() => submitVisit(0)}>
              No Score
            </button>
          </div>
        </>
      )}

      {!prompt && mode === 'darts' && (
        <>
          <div className="keys" role="group" aria-label="Feld">
            {(['S', 'D', 'T'] as const).map((x) => (
              <button key={x} type="button" className="key small" aria-pressed={mult === x} onClick={() => setMult(mult === x ? 'S' : x)}>
                {x === 'S' ? 'Single' : x === 'D' ? 'Double' : 'Triple'}
              </button>
            ))}
          </div>
          <div className="keys k5">
            {range(1, 20).map((n) => (
              <button key={n} type="button" className="key small" onClick={() => throwDart(`${mult}${n}`)}>
                {mult === 'S' ? n : `${mult}${n}`}
              </button>
            ))}
            <button type="button" className="key small" disabled={mult === 'T'} onClick={() => throwDart(mult === 'D' ? 'D25' : 'S25')}>
              {mult === 'D' ? 'Bull' : '25'}
            </button>
            <button type="button" className="key small" onClick={() => throwDart('D25')}>
              Bull
            </button>
            <button type="button" className="key small" onClick={() => throwDart('M')}>
              0
            </button>
          </div>
          <div className="key-row">
            <button type="button" className="btn" onClick={undo}>
              {pending.length ? 'Dart zurück' : 'Rückgängig'}
            </button>
          </div>
        </>
      )}
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {s.startScore} · {IN_LABEL[s.inMode]} · {OUT_LABEL[s.outMode]}
      </p>
    </section>
  )
}

function StartPanel({
  tv,
  mid,
  parts,
  onStart,
  canEdit,
}: {
  tv: TournamentView
  mid: string
  parts: Participant[]
  onStart: (s: Side, board: number) => void
  canEdit: boolean
}) {
  const { count, slots, boardOf } = tv.boards
  const planned = boardOf[mid]
  const [board, setBoard] = useState<number>(planned ?? slots.find((x) => !x.live)?.board ?? 1)
  const rule = tv.t.settings.startRule
  if (!canEdit)
    return (
      <p className="banner">
        Das Spiel hat noch nicht begonnen.{count > 1 && planned ? ` Es wird auf Board ${planned} gespielt.` : ''}
      </p>
    )
  const go = (side: Side) => onStart(side, board)
  return (
    <section className="card stack" style={{ maxWidth: 640 }}>
      {count > 1 && (
        <Segmented
          label="Auf welchem Board wird gespielt?"
          value={board}
          onChange={setBoard}
          options={slots.map((x) => ({
            value: x.board,
            label: `Board ${x.board}`,
            disabled: !!x.live && x.live.plan.id !== mid,
          }))}
        />
      )}
      <h2>Wer beginnt?</h2>
      {rule === 'random' ? (
        <>
          <p className="muted" style={{ margin: 0 }}>
            Der Anwurf wird ausgelost.
          </p>
          <button type="button" className="btn primary big" onClick={() => go(Math.random() < 0.5 ? 0 : 1)}>
            Auslosen und starten
          </button>
        </>
      ) : rule === 'first' ? (
        <button type="button" className="btn primary big" onClick={() => go(0)}>
          Spiel starten – {parts[0].name} beginnt
        </button>
      ) : (
        <>
          <p className="muted" style={{ margin: 0 }}>
            Wer hat das Ausbullen gewonnen?
          </p>
          <div className="key-row">
            {parts.map((p, i) => (
              <button key={p.id} type="button" className="btn primary big" onClick={() => go(i as Side)}>
                {p.name}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

function NextOnBoard({ tv, board, canEdit }: { tv: TournamentView; board: number; canEdit: boolean }) {
  const navigate = useNavigate()
  if (tv.finished) {
    const champ = tv.t.participants.find((p) => p.id === tv.champion)
    return (
      <div className="next-call">
        <span className="muted">Turnier beendet</span>
        <span className="who">{champ ? `Sieger: ${champ.name}` : 'Alle Spiele sind gespielt.'}</span>
      </div>
    )
  }
  const slot = tv.boards.slots[board - 1]
  const next = slot?.next ?? null
  const multi = tv.boards.count > 1
  const name = (id: string | null | undefined) => tv.t.participants.find((p) => p.id === id)?.name ?? '?'
  if (!next)
    return (
      <div className="next-call" style={{ borderColor: 'var(--border)', background: 'transparent' }}>
        <span className="muted">{multi ? `Board ${board}` : 'Als Nächstes'}</span>
        <span>Gerade ist kein Spiel bereit – es wird auf andere Ergebnisse gewartet.</span>
      </div>
    )
  return (
    <div className="next-call" role="status">
      <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span className="muted">Als Nächstes</span>
        {multi && <span className="board-tag">auf Board {board}</span>}
      </span>
      <span className="who">
        {name(next.a)} <span className="muted" style={{ fontWeight: 500 }}>gegen</span> {name(next.b)}
      </span>
      <span className="muted" style={{ fontSize: 13 }}>
        {next.plan.label}
      </span>
      {canEdit && (
        <button type="button" className="btn primary" onClick={() => navigate(`/t/${tv.t.id}/spiel/${next.plan.id}`)}>
          Zum nächsten Spiel
        </button>
      )}
    </div>
  )
}

export function MatchPage() {
  const { id = '', mid = '' } = useParams()
  // key: beim Wechsel zum nächsten Spiel Eingabezustand zurücksetzen
  return <MatchScreen key={`${id}/${mid}`} id={id} mid={mid} />
}

function MatchScreen({ id, mid }: { id: string; mid: string }) {
  const { tv } = useTournamentView(id)
  const store = useStore()
  const { canEdit } = useAuth()
  const [pending, setPending] = useState<Dart[]>([])
  const m = tv?.byId[mid]

  // Eigene Eingaben sofort anzeigen, ohne auf die Rückmeldung des Speichers zu warten
  // (bei Firebase kann die einen Moment dauern). Sobald der Speicher den Stand
  // bestätigt hat, gilt wieder der gespeicherte Stand – auch für andere Geräte.
  const [local, setLocal] = useState<MatchState | null>(null)
  const remote = m?.state
  const confirmed = !!local && !!remote && remote.updatedAt >= local.updatedAt
  if (confirmed) setLocal(null)
  const state: MatchState = useMemo(
    () => (local && !confirmed ? local : (remote ?? { id: mid, tid: id, startSide: null, visits: [], updatedAt: 0 })),
    [local, confirmed, remote, mid, id],
  )
  const sideIds = (pid: ID | null | undefined) => tv?.t.participants.find((p) => p.id === pid)?.playerIds ?? []
  const sidesKey = `${sideIds(m?.a).join()}|${sideIds(m?.b).join()}`
  const matchSettings = tv?.t.settings.match
  const localView = useMemo(() => {
    if (!matchSettings || !local || confirmed) return null
    const [a, b] = sidesKey.split('|').map((x) => (x ? x.split(',') : []))
    return replay(matchSettings, state.startSide ?? null, state.visits ?? [], [a, b])
  }, [matchSettings, local, confirmed, state, sidesKey])

  if (tv === undefined) return <div className="page-loading">Lade Spiel …</div>
  if (!tv || !m)
    return (
      <main className="page">
        <h1>Spiel nicht gefunden</h1>
        <Link to={tv ? `/t/${tv.t.id}` : '/'}>Zurück</Link>
      </main>
    )

  const back = (
    <Link to={`/t/${tv.t.id}`} style={{ fontWeight: 600, textDecoration: 'none' }}>
      ← {tv.t.name}
    </Link>
  )

  if (m.status === 'waiting' || m.status === 'bye' || !m.view) {
    return (
      <main className="page">
        {back}
        <h1>{m.plan.label}</h1>
        <p className="banner">
          {m.status === 'bye' ? 'Freilos – der Teilnehmer ist direkt weiter.' : 'Die Teilnehmer stehen noch nicht fest.'}
        </p>
      </main>
    )
  }

  const view = localView ?? m.view
  const parts = [m.a, m.b].map((pid) => tv.t.participants.find((p) => p.id === pid)!) as [Participant, Participant]
  const write = (next: Omit<MatchState, 'updatedAt'>) => {
    // Zeitstempel immer größer als der letzte, damit die Reihenfolge eindeutig ist
    const doc: MatchState = { ...next, updatedAt: Math.max(Date.now(), state.updatedAt + 1) }
    setLocal(doc)
    store.saveMatch(doc).catch(reportSaveError)
  }
  const save = (visits: Visit[]) => write({ ...state, visits })
  const planned = tv.boards.boardOf[mid]
  const start = (side: Side, board: number) => {
    write({ ...state, startSide: side, board })
    // anderes Board gewählt: das dort eingeplante Spiel tauscht den Platz
    const other = tv.boards.slots[board - 1]?.next
    if (board !== planned && other && other.plan.id !== mid) store.setMatchBoards(tv.t.id, [{ matchId: other.plan.id, board: planned ?? null }]).catch(reportSaveError)
  }
  const myBoard = state.board && state.board <= tv.boards.count ? state.board : (planned ?? 1)
  const reopen = () => {
    save(state.visits.slice(0, -1))
    // das für dieses Board schon aufgerufene Spiel wieder freigeben
    const following = tv.boards.slots[myBoard - 1]?.next
    if (following && !following.view?.started) store.setMatchBoards(tv.t.id, [{ matchId: following.plan.id, board: null }]).catch(reportSaveError)
  }
  const reopenable = view.finished && canReopen(tv, mid)
  const legNo = view.current ? (view.withSets ? `Satz ${view.current.set + 1} · Leg ${view.current.legInSet + 1}` : `Leg ${view.current.index + 1}`) : 'Beendet'
  const s = tv.t.settings.match

  return (
    <main className="page" style={{ gap: 18, paddingTop: 20 }}>
      <div className="page-head" style={{ alignItems: 'center' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <h1 style={{ fontSize: 24 }}>{m.plan.label}</h1>
          <span className="chip">
            {s.startScore} · {s.inMode === 'double' ? 'Double In · ' : ''}
            {OUT_LABEL[s.outMode]}
          </span>
          <span className="chip">{s.bestOfSets > 1 ? `Best of ${s.bestOfSets} Sätze` : `Best of ${s.bestOfLegs} Legs`}</span>
          {!view.finished && <span className="chip">{legNo}</span>}
          {tv.boards.count > 1 && planned && !view.finished && (
            <span className="board-tag" style={{ fontSize: 14, padding: '5px 10px' }}>
              Board {planned}
            </span>
          )}
          <StatusPill status={m.status} />
        </div>
        {back}
      </div>

      {!view.started ? (
        <StartPanel tv={tv} mid={mid} parts={parts} onStart={start} canEdit={canEdit} />
      ) : (
        <div className="score-layout">
          <div className="players">
            {[0, 1].map((side) => (
              <PlayerPanel key={side} tv={tv} view={view} side={side as Side} part={parts[side]} pendingDarts={pending} />
            ))}
          </div>
          {view.finished ? (
            <section className="input-panel" aria-labelledby="result">
              <h2 id="result" style={{ fontSize: 28 }}>
                {parts[view.winner!].name} gewinnt!
              </h2>
              <p className="display num" style={{ margin: 0, fontSize: 48, fontWeight: 700, color: 'var(--accent)' }}>
                {(view.withSets ? view.setsWon : view.legsWonTotal).join(' : ')}
              </p>
              <p className="muted" style={{ margin: 0 }}>
                {view.withSets ? 'Sätze' : 'Legs'}
              </p>
              <NextOnBoard tv={tv} board={myBoard} canEdit={canEdit} />
              <Link className="btn big" to={`/t/${tv.t.id}`}>
                Zum Turnierplan
              </Link>
              {canEdit && (
                <button
                  type="button"
                  className="btn ghost"
                  disabled={!reopenable}
                  title={reopenable ? undefined : 'Das Folgespiel hat schon begonnen'}
                  onClick={reopen}
                >
                  Letzte Aufnahme korrigieren
                </button>
              )}
            </section>
          ) : canEdit ? (
            <InputPanel tv={tv} m={m} view={view} state={state} save={save} pending={pending} setPending={setPending} />
          ) : (
            <section className="input-panel">
              <span className="pill live" style={{ alignSelf: 'flex-start' }}>
                <span className="dot" />
                Live
              </span>
              <p className="muted" style={{ margin: 0 }}>
                Du schaust live zu. Punkte eingeben kann nur der angemeldete Veranstalter.
              </p>
            </section>
          )}
        </div>
      )}
    </main>
  )
}
