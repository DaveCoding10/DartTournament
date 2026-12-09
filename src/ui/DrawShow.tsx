import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

export interface DrawStep {
  /** gezogener Name */
  name: string
  /** Platz, auf dem der Name landet */
  slot: string
  /** kurze Ansage, z. B. „Gruppe A“ */
  target: string
}

export interface DrawTargetsProps {
  /** Name auf einem Platz – oder null, solange noch nicht gezogen */
  shown: (slot: string) => string | null
  /** Platz, der gerade gefüllt wurde (für die Hervorhebung) */
  landed: string | null
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Ablauf einer Drehung: Dauer, volle Umdrehungen, Stehenlassen, Pause vor der nächsten (automatisch) */
const SPIN = {
  normal: { duration: 4600, turns: 5, hold: 1500, pause: 900 },
  schnell: { duration: 1900, turns: 3, hold: 700, pause: 350 },
}

/** Farben der Felder im Rad (Mitternachtsblau bis Eisblau) */
const COLORS = [
  { fill: '#173058', text: '#eef3ff' },
  { fill: '#2b5f9b', text: '#eef3ff' },
  { fill: '#4db8ff', text: '#04111f' },
]

interface Segment {
  /** Platz im Lostopf (eindeutig, auch bei gleichen Namen) */
  key: number
  name: string
}

const R = 200
const HUB = 38

/** Punkt auf dem Kreis: 0° = oben, im Uhrzeigersinn */
function polar(deg: number, r: number): [number, number] {
  const rad = (deg * Math.PI) / 180
  return [r * Math.sin(rad), -r * Math.cos(rad)]
}

function Wheel({
  segments,
  rotation,
  labelRotation,
  duration,
  spinning,
  winner,
  onSpin,
}: {
  segments: Segment[]
  rotation: number
  /** Stellung, nach der die Namen ausgerichtet werden (die zuletzt ruhende) */
  labelRotation: number
  duration: number
  spinning: boolean
  winner: number | null
  onSpin?: () => void
}) {
  const n = segments.length
  const a = n ? 360 / n : 360
  const font = n <= 6 ? 24 : n <= 10 ? 20 : n <= 14 ? 17 : n <= 20 ? 14 : n <= 28 ? 11 : 9
  const maxChars = Math.max(6, Math.floor((R - HUB - 26) / (font * 0.58)))
  const colorOf = (i: number) => {
    // erstes und letztes Feld liegen nebeneinander und sollen sich unterscheiden
    const c = i === n - 1 && n % COLORS.length === 1 && n > 1 ? 1 : i % COLORS.length
    return COLORS[c]
  }
  return (
    <div className={`wheel ${spinning ? 'spinning' : ''} ${winner !== null ? 'stopped' : ''} ${onSpin ? 'can-spin' : ''}`} onClick={onSpin} aria-hidden="true">
      <svg viewBox="-230 -236 460 466" role="presentation">
        <circle r={R + 10} className="wheel-rim" />
        <g className="wheel-rotor" style={{ transform: `rotate(${rotation}deg)`, transition: spinning ? `transform ${duration}ms cubic-bezier(0.12, 0.62, 0.1, 1)` : 'none' }}>
          {n === 0 && <circle r={R} className="wheel-empty" />}
          {segments.map((s, i) => {
            const col = colorOf(i)
            const [x1, y1] = polar(i * a, R)
            const [x2, y2] = polar((i + 1) * a, R)
            const label = s.name.length > maxChars ? `${s.name.slice(0, maxChars - 1)}…` : s.name
            // auf der linken Hälfte den Namen drehen, damit er im Stillstand lesbar ist
            const screen = ((((i + 0.5) * a + labelRotation) % 360) + 360) % 360
            const flip = n > 1 && screen > 190 && screen < 350
            return (
              <g key={s.key} className={winner === s.key ? 'seg win' : 'seg'}>
                {n === 1 ? (
                  <circle r={R} fill={col.fill} />
                ) : (
                  <path d={`M 0 0 L ${x1} ${y1} A ${R} ${R} 0 ${a > 180 ? 1 : 0} 1 ${x2} ${y2} Z`} fill={col.fill} />
                )}
                <g transform={`rotate(${(i + 0.5) * a})`}>
                  <text
                    transform={flip ? 'rotate(90)' : 'rotate(-90)'}
                    x={flip ? -(R - 16) : R - 16}
                    y={0}
                    textAnchor={flip ? 'start' : 'end'}
                    dominantBaseline="central"
                    fontSize={font}
                    fill={col.text}
                  >
                    {label}
                  </text>
                </g>
              </g>
            )
          })}
          {n > 1 && segments.map((s, i) => {
            const [x, y] = polar(i * a, R)
            return <line key={`l${s.key}`} x1={0} y1={0} x2={x} y2={y} className="wheel-divider" />
          })}
        </g>
        <circle r={HUB} className="wheel-hub" />
        <circle r={HUB - 12} className="wheel-hub-ring" />
        <circle r={6} className="wheel-hub-dot" />
        <path d="M -20 -232 L 20 -232 L 0 -184 Z" className="wheel-pointer" />
      </svg>
    </div>
  )
}

export function DrawShow({
  title,
  subtitle,
  steps,
  pot,
  renderTargets,
  onClose,
  onRedraw,
  onStart,
}: {
  title: string
  subtitle: string
  steps: DrawStep[]
  /** Alle Lose im Topf (alphabetisch, damit nichts verraten wird) */
  pot: string[]
  renderTargets: (p: DrawTargetsProps) => ReactNode
  /** finished = alle Lose wurden gezogen */
  onClose: (finished: boolean) => void
  onRedraw: () => void
  onStart: () => void
}) {
  const [revealed, setRevealed] = useState(0)
  /** true = das Rad wird gerade gedreht (bzw. gleich) */
  const [active, setActive] = useState(false)
  /** Standard: nach jedem Los auf „Rad drehen“ warten */
  const [auto, setAuto] = useState(false)
  const [tempo, setTempo] = useState<'normal' | 'schnell'>('normal')
  const [rotation, setRotation] = useState(0)
  /** Stellung, in der das Rad zuletzt stand (für die Ausrichtung der Namen) */
  const [restRotation, setRestRotation] = useState(0)
  const [phase, setPhase] = useState<'idle' | 'spin' | 'stop'>('idle')
  const [winner, setWinner] = useState<number | null>(null)
  const done = revealed >= steps.length
  const waiting = !active && !done
  const primaryRef = useRef<HTMLButtonElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const autoRef = useRef(auto)
  const tempoRef = useRef(tempo)
  const waitingRef = useRef(waiting)
  useEffect(() => {
    autoRef.current = auto
    tempoRef.current = tempo
    waitingRef.current = waiting
  })
  const spin = () => setActive(true)

  const closeRef = useRef(() => onClose(done))
  useEffect(() => {
    closeRef.current = () => onClose(done)
  })

  // Reihenfolge der Felder im Rad: gemischt, damit die Nachbarn nichts verraten
  const wheelOrder = useMemo<Segment[]>(() => {
    const list = pot.map((name, key) => ({ key, name }))
    let h = 2166136261
    for (const ch of pot.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
    const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1))
      ;[list[i], list[j]] = [list[j], list[i]]
    }
    return list
  }, [pot])

  // Felder, die noch im Rad sind (gezogene Namen fliegen raus)
  const segments = useMemo(() => {
    const left = [...wheelOrder]
    for (const s of steps.slice(0, revealed)) {
      const i = left.findIndex((x) => x.name === s.name)
      if (i >= 0) left.splice(i, 1)
    }
    return left
  }, [wheelOrder, steps, revealed])
  const segmentsRef = useRef(segments)
  const rotationRef = useRef(rotation)
  useEffect(() => {
    segmentsRef.current = segments
    rotationRef.current = rotation
  })

  // Hintergrund nicht scrollen, Fokus in den Dialog, Escape schließt
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
      // Leertaste/Enter dreht das Rad (z. B. mit einem Presenter)
      else if ((e.key === ' ' || e.key === 'Enter') && waitingRef.current && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        setActive(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  useEffect(() => {
    if (done) primaryRef.current?.focus()
    else if (waiting) nextRef.current?.focus({ preventScroll: true })
  }, [done, waiting])

  // Ein Los ziehen: Rad drehen, auf dem gezogenen Namen anhalten, dann platzieren
  useEffect(() => {
    if (!active || done) return
    const segs = segmentsRef.current
    const target = segs.find((x) => x.name === steps[revealed].name)
    if (!target) return
    const n = segs.length
    const a = 360 / n
    const idx = segs.indexOf(target)
    const plan = reducedMotion() ? { duration: 0, turns: 0, hold: 900, pause: 500 } : SPIN[tempoRef.current]
    // nicht immer genau in der Mitte des Feldes landen
    const center = (idx + 0.5) * a + (Math.random() - 0.5) * a * 0.6
    const timers: number[] = []
    let finalRotation = rotationRef.current
    let t = autoRef.current && revealed > 0 ? plan.pause : 40
    timers.push(
      window.setTimeout(() => {
        setWinner(null)
        const base = rotationRef.current + plan.turns * 360
        const want = ((-center % 360) + 360) % 360
        const now = ((base % 360) + 360) % 360
        finalRotation = base + ((want - now + 360) % 360)
        setRotation(finalRotation)
        setPhase('spin')
      }, t),
    )
    t += plan.duration + 60
    timers.push(
      window.setTimeout(() => {
        setPhase('stop')
        setWinner(target.key)
      }, t),
    )
    t += plan.hold
    timers.push(
      window.setTimeout(() => {
        setPhase('idle')
        setWinner(null)
        // Namen erst jetzt neu ausrichten, wenn das Feld rausfliegt (nicht im Moment des Anhaltens)
        setRestRotation(finalRotation)
        setRevealed((r) => r + 1)
        // per Klick: nach jedem Los anhalten
        if (!autoRef.current) setActive(false)
      }, t),
    )
    return () => timers.forEach((x) => window.clearTimeout(x))
  }, [revealed, active, done, steps])

  const placed = useMemo(() => {
    const map = new Map<string, string>()
    steps.slice(0, revealed).forEach((s) => map.set(s.slot, s.name))
    return map
  }, [steps, revealed])
  const last = revealed > 0 ? steps[revealed - 1] : null
  const current = !done ? steps[revealed] : null
  const duration = reducedMotion() ? 0 : SPIN[tempo].duration

  return (
    <div className="draw-overlay" role="dialog" aria-modal="true" aria-labelledby="draw-title" tabIndex={-1} ref={dialogRef}>
      <div className="draw-head">
        <div>
          <p className="eyebrow" style={{ margin: 0 }}>
            Auslosung
          </p>
          <h1 id="draw-title" style={{ fontSize: 32 }}>
            {title}
          </h1>
          <p className="subtitle" style={{ margin: 0 }}>
            {subtitle}
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {!done && (
            <>
              <div className="tabs" role="group" aria-label="Ablauf">
                <button
                  type="button"
                  aria-pressed={!auto}
                  onClick={() => {
                    setAuto(false)
                    nextRef.current?.focus({ preventScroll: true })
                  }}
                >
                  Per Klick
                </button>
                <button
                  type="button"
                  aria-pressed={auto}
                  onClick={() => {
                    setAuto(true)
                    setActive(true)
                  }}
                >
                  Automatisch
                </button>
              </div>
              <div className="tabs" role="group" aria-label="Tempo">
                {(['normal', 'schnell'] as const).map((x) => (
                  <button
                    key={x}
                    type="button"
                    aria-pressed={tempo === x}
                    onClick={() => {
                      setTempo(x)
                      // Leertaste soll danach wieder das Rad drehen
                      nextRef.current?.focus({ preventScroll: true })
                    }}
                  >
                    {x === 'normal' ? 'Normal' : 'Schnell'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setActive(false)
                  setPhase('idle')
                  setWinner(null)
                  setRevealed(steps.length)
                }}
              >
                Alles aufdecken
              </button>
            </>
          )}
          <button type="button" className="btn ghost" onClick={() => onClose(done)} aria-label="Auslosung schließen">
            ✕
          </button>
        </div>
      </div>

      <div className="draw-body">
        <div className="draw-left">
          <Wheel
            segments={segments}
            rotation={rotation}
            labelRotation={restRotation}
            duration={duration}
            spinning={phase === 'spin'}
            winner={phase === 'stop' ? winner : null}
            onSpin={waiting ? spin : undefined}
          />
          <div className={`draw-result ${phase === 'stop' ? 'hit' : ''}`} aria-hidden="true">
            {done ? (
              <>
                <span className="draw-result-name">Fertig!</span>
                <span className="draw-result-target">Alle Lose sind gezogen</span>
              </>
            ) : phase === 'stop' && current ? (
              <>
                <span key={`hit-${revealed}`} className="draw-result-name">
                  {current.name}
                </span>
                <span className="draw-result-target">→ {current.target}</span>
              </>
            ) : phase === 'spin' ? (
              <>
                <span className="draw-result-name muted">Das Rad dreht sich …</span>
                <span className="draw-result-target">
                  Los {revealed + 1} von {steps.length}
                </span>
              </>
            ) : last ? (
              <>
                <span className="draw-result-name small">{last.name}</span>
                <span className="draw-result-target">✓ {last.target}</span>
              </>
            ) : (
              <>
                <span className="draw-result-name muted">Bereit?</span>
                <span className="draw-result-target">{steps.length} Lose im Rad</span>
              </>
            )}
          </div>
          {!done && (!auto || !active) && (
            <div className="stack" style={{ gap: 6 }}>
              <button ref={nextRef} type="button" className="btn primary big draw-next" disabled={active} onClick={spin}>
                {active ? (phase === 'stop' ? 'Gezogen!' : 'Das Rad dreht sich …') : auto ? 'Weiter' : revealed === 0 ? 'Rad drehen' : 'Nächstes Los – Rad drehen'}
              </button>
              {!auto && (
                <span className="muted" style={{ fontSize: 13, textAlign: 'center' }}>
                  oder aufs Rad tippen bzw. Leertaste drücken
                </span>
              )}
            </div>
          )}
          <p className="sr-only" aria-live="polite">
            {last ? `${last.name}: ${last.target}` : ''}
          </p>
          {!done && (
            <span className="muted" style={{ fontSize: 14, textAlign: 'center' }}>
              Noch {steps.length - revealed} {steps.length - revealed === 1 ? 'Los' : 'Lose'} im Rad
            </span>
          )}
        </div>

        <div className="draw-right">{renderTargets({ shown: (slot) => placed.get(slot) ?? null, landed: last?.slot ?? null })}</div>
      </div>

      {done && (
        <div className="draw-foot">
          <button type="button" className="btn" onClick={onRedraw}>
            Neu auslosen
          </button>
          <button type="button" className="btn" onClick={() => onClose(true)}>
            Zurück zu den Einstellungen
          </button>
          <button ref={primaryRef} type="button" className="btn primary big" onClick={onStart}>
            Turnier starten
          </button>
        </div>
      )}
    </div>
  )
}

/** Ein Platz, auf dem ein gezogener Name landet. */
export function DrawSlot({ name, landed, placeholder = '?' }: { name: string | null; landed: boolean; placeholder?: string }) {
  return <span className={`draw-slot ${name ? 'filled' : ''} ${landed ? 'landed' : ''}`}>{name ?? placeholder}</span>
}
