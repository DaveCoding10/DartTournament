import { useMemo, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  createTournament,
  drawSingles,
  drawTeams,
  makeTeams,
  nameKey,
  shuffle,
  uid,
} from '../../domain/tournament'
import type { Format, InMode, InputMode, OutMode, Player, StartRule, TournamentMode } from '../../domain/types'
import { useAuth, useStore, useTournaments } from '../../store/StoreContext'
import { MAX_BOARDS } from '../../domain/boards'
import { reportSaveError, Segmented, Stepper, Switch } from '../components'
import { DrawShow } from '../DrawShow'
import { buildDraw } from '../drawPlan'
import { FORMAT_LABEL, START_LABEL, todayIso } from '../format'

/** Reproduzierbarer Zufall, damit die Vorschau der Auslosung stabil bleibt. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface TeamRow {
  id: string
  a: string
  b: string
}

const LEG_OPTIONS = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21]
const SET_OPTIONS = [1, 3, 5, 7]

export function CreatePage() {
  const store = useStore()
  const { canEdit } = useAuth()
  const navigate = useNavigate()
  const existing = useTournaments()

  const [name, setName] = useState('')
  const [date, setDate] = useState(todayIso())
  const [mode, setMode] = useState<TournamentMode>('single')
  const [teamBuild, setTeamBuild] = useState<'draw' | 'manual'>('draw')
  const [players, setPlayers] = useState<Player[]>([])
  const [draft, setDraft] = useState('')
  const [teams, setTeams] = useState<TeamRow[]>([{ id: uid(), a: '', b: '' }])

  const [format, setFormat] = useState<Format>('ko')
  const [startScore, setStartScore] = useState(501)
  const [inMode, setInMode] = useState<InMode>('straight')
  const [outMode, setOutMode] = useState<OutMode>('double')
  const [bestOfLegs, setBestOfLegs] = useState(3)
  const [bestOfSets, setBestOfSets] = useState(1)
  const [thirdPlace, setThirdPlace] = useState(true)
  const [groupCount, setGroupCount] = useState(2)
  const [qualifiers, setQualifiers] = useState(2)
  const [startRule, setStartRule] = useState<StartRule>('bull')
  const [inputMode, setInputMode] = useState<InputMode>('visit')
  const [boards, setBoards] = useState(1)
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9))
  const [busy, setBusy] = useState(false)
  const [showDraw, setShowDraw] = useState(false)
  const [drawnKey, setDrawnKey] = useState<string | null>(null)

  const knownNames = useMemo(() => {
    const names = new Map<string, string>()
    for (const t of existing ?? []) for (const p of t.players) names.set(nameKey(p.name), p.name)
    return [...names.values()].sort((a, b) => a.localeCompare(b))
  }, [existing])

  const manual = mode === 'team' && teamBuild === 'manual'

  // Spieler und Teilnehmer in ausgeloster Reihenfolge
  const { allPlayers, participants, problem } = useMemo(() => {
    const r = rng(seed)
    if (manual) {
      const rows = teams.filter((t) => t.a.trim() || t.b.trim())
      const ps: Player[] = []
      const pairs: [Player, Player | null][] = []
      for (const row of rows) {
        const pa = { id: row.id + 'a', name: row.a.trim() }
        const pb = { id: row.id + 'b', name: row.b.trim() }
        ps.push(pa, pb)
        pairs.push([pa, pb])
      }
      const incomplete = rows.some((t) => !t.a.trim() || !t.b.trim())
      return {
        allPlayers: ps,
        participants: shuffle(makeTeams(pairs), r),
        problem: incomplete ? 'Bitte bei jedem Team beide Namen eintragen.' : '',
      }
    }
    if (mode === 'team') {
      return {
        allPlayers: players,
        participants: drawTeams(players, r),
        problem: players.length % 2 ? 'Für Zweier-Teams wird eine gerade Anzahl Spieler benötigt.' : '',
      }
    }
    return { allPlayers: players, participants: drawSingles(players, r), problem: '' }
  }, [seed, manual, mode, teams, players])

  const n = participants.length
  const duplicate = (() => {
    const seen = new Set<string>()
    for (const p of allPlayers) {
      const k = nameKey(p.name)
      if (k && seen.has(k)) return p.name
      seen.add(k)
    }
    return null
  })()

  const maxGroups = Math.max(1, Math.floor(n / 2))
  const groupsUsed = Math.min(groupCount, maxGroups)
  const minGroupSize = groupsUsed ? Math.floor(n / groupsUsed) : 0
  const qualUsed = Math.max(1, Math.min(qualifiers, minGroupSize))

  const settings = {
    format,
    match: { startScore, inMode, outMode, bestOfLegs, bestOfSets },
    thirdPlace,
    groupCount: groupsUsed,
    qualifiersPerGroup: qualUsed,
    startRule,
    inputMode,
    boards,
  }

  const preview = useMemo(
    () =>
      n >= 2
        ? createTournament({ name, date, mode, players: allPlayers, participants, settings }, 'preview')
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [n, participants, allPlayers, format, groupsUsed, qualUsed, thirdPlace],
  )

  const error =
    problem ||
    (duplicate ? `Der Name „${duplicate}“ kommt doppelt vor.` : '') ||
    (n < 2 ? `Mindestens zwei ${mode === 'team' ? 'Teams' : 'Spieler'} eintragen.` : '') ||
    (format === 'groups' && n < 4 ? 'Für Gruppen + K.O. braucht es mindestens 4 Teilnehmer.' : '')

  // Die Auslosung gilt nur, solange Teilnehmer und Turnierform gleich bleiben
  const drawKey = `${seed}|${participants.map((p) => p.id).join(',')}|${format}|${groupsUsed}|${qualUsed}|${thirdPlace}`
  const drawn = drawnKey === drawKey
  const draw = useMemo(
    () => (preview ? buildDraw(preview, participants, allPlayers, mode === 'team' && !manual) : null),
    [preview, participants, allPlayers, mode, manual],
  )
  const newSeed = () => setSeed(Math.floor(Math.random() * 1e9))

  const addPlayer = () => {
    const names = draft
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (!names.length) return
    setPlayers((ps) => [...ps, ...names.map((nm) => ({ id: uid(), name: nm }))])
    setDraft('')
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      addPlayer()
    }
  }

  const start = () => {
    if (error || !preview) return
    setBusy(true)
    const t = createTournament({
      name: name.trim() || `Turnier ${date.split('-').reverse().join('.')}`,
      date,
      mode,
      players: allPlayers,
      participants,
      settings,
    })
    // nicht auf den Server warten: Firestore zeigt die Änderung sofort lokal an (auch offline)
    store.saveTournament(t).catch(reportSaveError)
    navigate(`/t/${t.id}`)
  }

  if (!canEdit) {
    return (
      <main className="page">
        <h1>Neues Turnier</h1>
        <p className="muted">Bitte zuerst als Veranstalter anmelden.</p>
      </main>
    )
  }

  const firstRound = preview?.plan.filter((p) => p.stage === 'ko' && p.round === 0) ?? []
  const pName = (src: { kind: string; participantId?: string | null }) =>
    src.kind === 'entry' ? (participants.find((p) => p.id === src.participantId)?.name ?? null) : null

  return (
    <main className="page">
      <div>
        <p className="eyebrow">Turnier erstellen</p>
        <h1>Neues Turnier</h1>
      </div>

      <div className="row">
        {/* 1 · Teilnehmer */}
        <section className="card third stack" aria-labelledby="s1">
          <h2 id="s1">
            <span style={{ color: 'var(--accent)' }}>1</span> · Teilnehmer
          </h2>
          <div className="field">
            <label className="label" htmlFor="tname">
              Turniername
            </label>
            <input id="tname" className="input" value={name} placeholder="z. B. Neujahrsturnier 2027" onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="field">
            <label className="label" htmlFor="tdate">
              Datum
            </label>
            <input id="tdate" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <Segmented
            label="Modus"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'single', label: 'Einzel' },
              { value: 'team', label: 'Zweier-Teams' },
            ]}
          />
          {mode === 'team' && (
            <Segmented
              label="Teams"
              value={teamBuild}
              onChange={setTeamBuild}
              options={[
                { value: 'draw', label: 'Auslosen' },
                { value: 'manual', label: 'Selbst festlegen' },
              ]}
            />
          )}

          <datalist id="known-names">
            {knownNames.map((nm) => (
              <option key={nm} value={nm} />
            ))}
          </datalist>

          {manual ? (
            <div className="stack" style={{ gap: 10 }}>
              <span className="label" style={{ margin: 0 }}>
                Teams ({teams.filter((t) => t.a.trim() && t.b.trim()).length})
              </span>
              {teams.map((t, i) => (
                <div key={t.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    className="input"
                    list="known-names"
                    aria-label={`Team ${i + 1}, Spieler 1`}
                    placeholder="Spieler 1"
                    value={t.a}
                    onChange={(e) => setTeams((ts) => ts.map((x) => (x.id === t.id ? { ...x, a: e.target.value } : x)))}
                  />
                  <span className="muted">&amp;</span>
                  <input
                    className="input"
                    list="known-names"
                    aria-label={`Team ${i + 1}, Spieler 2`}
                    placeholder="Spieler 2"
                    value={t.b}
                    onChange={(e) => setTeams((ts) => ts.map((x) => (x.id === t.id ? { ...x, b: e.target.value } : x)))}
                  />
                  <button
                    type="button"
                    className="btn small ghost"
                    aria-label={`Team ${i + 1} entfernen`}
                    onClick={() => setTeams((ts) => (ts.length > 1 ? ts.filter((x) => x.id !== t.id) : ts))}
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button type="button" className="btn" onClick={() => setTeams((ts) => [...ts, { id: uid(), a: '', b: '' }])}>
                + Team hinzufügen
              </button>
            </div>
          ) : (
            <div className="stack" style={{ gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="label" style={{ margin: 0 }}>
                  Spieler
                </span>
                <span className="muted" style={{ fontSize: 13 }}>
                  {players.length} Spieler{mode === 'team' && players.length >= 2 ? ` · ${Math.floor(players.length / 2)} Teams` : ''}
                </span>
              </div>
              {players.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {players.map((p) => (
                    <span key={p.id} className="player-chip">
                      {p.name}
                      <button type="button" aria-label={`${p.name} entfernen`} onClick={() => setPlayers((ps) => ps.filter((x) => x.id !== p.id))}>
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div style={{ display: 'flex', gap: 8 }}>
                <label htmlFor="newname" className="sr-only">
                  Name hinzufügen
                </label>
                <input
                  id="newname"
                  className="input"
                  list="known-names"
                  placeholder="Name eingeben …"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={onKey}
                />
                <button type="button" className="btn" onClick={addPlayer}>
                  Hinzufügen
                </button>
              </div>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                Tipp: Mehrere Namen auf einmal mit Komma trennen.
              </p>
            </div>
          )}
        </section>

        {/* 2 · Spielformat */}
        <section className="card third stack" style={{ flexGrow: 1.3 }} aria-labelledby="s2">
          <h2 id="s2">
            <span style={{ color: 'var(--accent)' }}>2</span> · Spielformat
          </h2>
          <Segmented
            label="Turnierformat"
            value={format}
            onChange={setFormat}
            options={(['ko', 'groups', 'league'] as Format[]).map((f) => ({ value: f, label: FORMAT_LABEL[f] }))}
          />
          {format === 'groups' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
              <Segmented
                label="Anzahl Gruppen"
                value={groupsUsed}
                onChange={setGroupCount}
                options={[2, 3, 4, 6, 8].filter((g) => g <= Math.max(2, maxGroups)).map((g) => ({ value: g, label: String(g) }))}
              />
              <Segmented
                label="Weiter pro Gruppe"
                value={qualUsed}
                onChange={setQualifiers}
                options={[1, 2, 3, 4].filter((q) => q <= Math.max(2, minGroupSize)).map((q) => ({ value: q, label: String(q) }))}
              />
            </div>
          )}
          <Segmented
            label="Startpunkte"
            value={startScore}
            onChange={setStartScore}
            options={[301, 501, 701].map((s) => ({ value: s, label: String(s) }))}
          />
          <Segmented
            label="Check-in"
            value={inMode}
            onChange={setInMode}
            options={[
              { value: 'straight', label: 'Straight In' },
              { value: 'double', label: 'Double In' },
            ]}
          />
          <Segmented
            label="Check-out"
            value={outMode}
            onChange={setOutMode}
            options={[
              { value: 'double', label: 'Double Out' },
              { value: 'master', label: 'Master Out' },
              { value: 'straight', label: 'Straight Out' },
            ]}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px 32px' }}>
            <Stepper
              label={bestOfSets > 1 ? 'Legs pro Satz' : 'Spiellänge'}
              display={`Best of ${bestOfLegs} Legs`}
              decLabel="Weniger Legs"
              incLabel="Mehr Legs"
              onDec={() => setBestOfLegs(LEG_OPTIONS[Math.max(0, LEG_OPTIONS.indexOf(bestOfLegs) - 1)])}
              onInc={() => setBestOfLegs(LEG_OPTIONS[Math.min(LEG_OPTIONS.length - 1, LEG_OPTIONS.indexOf(bestOfLegs) + 1)])}
            />
            <Stepper
              label="Sätze"
              display={bestOfSets > 1 ? `Best of ${bestOfSets} Sätze` : 'ohne Sätze'}
              decLabel="Weniger Sätze"
              incLabel="Mehr Sätze"
              onDec={() => setBestOfSets(SET_OPTIONS[Math.max(0, SET_OPTIONS.indexOf(bestOfSets) - 1)])}
              onInc={() => setBestOfSets(SET_OPTIONS[Math.min(SET_OPTIONS.length - 1, SET_OPTIONS.indexOf(bestOfSets) + 1)])}
            />
          </div>
          <Segmented
            label="Wer beginnt ein Spiel?"
            value={startRule}
            onChange={setStartRule}
            options={(['bull', 'random', 'first'] as StartRule[]).map((s) => ({ value: s, label: START_LABEL[s] }))}
          />
          <Segmented
            label="Punkte-Eingabe (im Spiel umschaltbar)"
            value={inputMode}
            onChange={setInputMode}
            options={[
              { value: 'visit', label: 'Pro Aufnahme' },
              { value: 'darts', label: 'Einzeldarts' },
            ]}
          />
          <Stepper
            label="Dartscheiben (Boards)"
            display={`${boards} ${boards === 1 ? 'Board' : 'Boards'}`}
            decLabel="Ein Board weniger"
            incLabel="Ein Board mehr"
            onDec={() => setBoards((b) => Math.max(1, b - 1))}
            onInc={() => setBoards((b) => Math.min(MAX_BOARDS, b + 1))}
          />
          {format !== 'league' && (
            <Switch checked={thirdPlace} onChange={setThirdPlace}>
              Spiel um Platz 3
            </Switch>
          )}
        </section>

        {/* 3 · Auslosung */}
        <section className="card third stack" aria-labelledby="s3">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <h2 id="s3">
              <span style={{ color: 'var(--accent)' }}>3</span> · Auslosung
            </h2>
            {drawn && (
              <button
                type="button"
                className="btn small"
                onClick={() => {
                  newSeed()
                  setShowDraw(true)
                }}
              >
                Neu auslosen
              </button>
            )}
          </div>

          {n < 2 ? (
            <p className="muted" style={{ margin: 0 }}>
              Sobald mindestens zwei {mode === 'team' ? 'Teams' : 'Spieler'} eingetragen sind, kann ausgelost werden.
            </p>
          ) : !drawn ? (
            <div className="stack" style={{ gap: 14 }}>
              <p style={{ margin: 0 }}>{draw?.subtitle}</p>
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                Bei der Auslosung wird ein Los nach dem anderen gezogen – am besten auf dem Fernseher zeigen.
              </p>
              <button type="button" className="btn primary big" disabled={!!error} onClick={() => setShowDraw(true)}>
                Auslosung starten
              </button>
              <button type="button" className="link-btn" disabled={!!error} onClick={() => setDrawnKey(drawKey)} style={{ alignSelf: 'flex-start' }}>
                Ohne Animation auslosen
              </button>
            </div>
          ) : (
            <>
              {mode === 'team' && (
                <div className="stack" style={{ gap: 8 }}>
                  <span className="label" style={{ margin: 0 }}>
                    Teams
                  </span>
                  {participants.map((p, i) => (
                    <div key={p.id} className="chip" style={{ justifyContent: 'flex-start', gap: 10, padding: '10px 12px', fontSize: 15, color: 'var(--text)' }}>
                      <span style={{ color: 'var(--hl)' }}>{i + 1}</span>
                      {p.name}
                    </div>
                  ))}
                </div>
              )}
              {preview && format === 'ko' && (
                <div className="stack" style={{ gap: 8 }}>
                  <span className="label" style={{ margin: 0 }}>
                    {firstRound[0]?.label.replace(/ \d+$/, '')}
                  </span>
                  {firstRound.map((m) => {
                    const a = pName(m.a as { kind: string; participantId?: string | null })
                    const b = pName(m.b as { kind: string; participantId?: string | null })
                    return (
                      <div key={m.id} className="match-card">
                        {a && b ? (
                          <span>
                            <strong>{a}</strong> <span className="muted">vs.</span> <strong>{b}</strong>
                          </span>
                        ) : (
                          <span>
                            <strong>{a ?? b}</strong> <span className="muted">– Freilos, direkt weiter</span>
                          </span>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
              {preview && format === 'groups' && (
                <div className="stack" style={{ gap: 10 }}>
                  {preview.groups.map((g) => (
                    <div key={g.id} className="match-card">
                      <strong>{g.name}</strong>
                      <span className="muted">{g.participantIds.map((id) => participants.find((p) => p.id === id)?.name).join(', ')}</span>
                    </div>
                  ))}
                  <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                    Die besten {qualUsed} jeder Gruppe kommen in die K.O.-Runde.
                  </p>
                </div>
              )}
              {preview && format === 'league' && (
                <p className="muted" style={{ margin: 0 }}>
                  Jeder spielt gegen jeden: {preview.plan.length} Spiele an {Math.max(...preview.plan.map((p) => p.round)) + 1} Spieltagen.
                </p>
              )}
            </>
          )}

          {error && n > 0 && (
            <p className="error" role="alert" style={{ margin: 0 }}>
              {error}
            </p>
          )}
          {drawn && (
            <button type="button" className="btn primary big" onClick={start} disabled={!!error || busy}>
              Turnier starten
            </button>
          )}
        </section>
      </div>

      {showDraw && draw && (
        <DrawShow
          key={seed}
          title={name.trim() || 'Neues Turnier'}
          subtitle={draw.subtitle}
          steps={draw.steps}
          pot={draw.pot}
          renderTargets={draw.renderTargets}
          onClose={(finished) => {
            setShowDraw(false)
            if (finished) setDrawnKey(drawKey)
          }}
          onRedraw={newSeed}
          onStart={start}
        />
      )}
    </main>
  )
}

