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

/** Ablauf eines Loses: kurze Wartezeiten zuerst, dann immer langsamer. */
const ROLL = {
  normal: { ticks: [55, 55, 60, 65, 75, 90, 110, 135, 170, 215, 270], hold: 1100, pause: 900 },
  schnell: { ticks: [45, 50, 60, 80, 110], hold: 550, pause: 350 },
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
  const [rolling, setRolling] = useState<string | null>(null)
  /** true = gerade wird ein Los gezogen */
  const [active, setActive] = useState(true)
  /** Standard: nach jedem Los auf „Nächstes Los ziehen“ warten */
  const [auto, setAuto] = useState(false)
  const [tempo, setTempo] = useState<'normal' | 'schnell'>('normal')
  const done = revealed >= steps.length
  const waiting = !active && !done
  const primaryRef = useRef<HTMLButtonElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const autoRef = useRef(auto)
  const waitingRef = useRef(waiting)
  useEffect(() => {
    autoRef.current = auto
    waitingRef.current = waiting
  })
  const drawNext = () => setActive(true)

  const closeRef = useRef(() => onClose(done))
  useEffect(() => {
    closeRef.current = () => onClose(done)
  })

  // Hintergrund nicht scrollen, Fokus in den Dialog, Escape schließt
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
      // Leertaste/Enter zieht das nächste Los (z. B. mit einem Presenter)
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

  // Ein Los ziehen: Namen im Topf „rollen“ lassen, dann den gezogenen zeigen und platzieren
  useEffect(() => {
    if (!active || done) return
    const target = steps[revealed].name
    const remaining = steps.slice(revealed).map((s) => s.name)
    const others = remaining.filter((n) => n !== target)
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[others[i], others[j]] = [others[j], others[i]]
    }
    const timers: number[] = []
    const plan = reducedMotion() ? { ticks: [], hold: 700, pause: 600 } : ROLL[tempo]
    // automatisch: kurz stehen lassen, wo das letzte Los gelandet ist
    let t = autoRef.current && revealed > 0 ? plan.pause : 150
    plan.ticks.forEach((d, i) => {
      t += d
      const name = others.length ? others[i % others.length] : target
      timers.push(window.setTimeout(() => setRolling(name), t))
    })
    t += 120
    timers.push(window.setTimeout(() => setRolling(target), t))
    t += plan.hold
    timers.push(
      window.setTimeout(() => {
        setRevealed((r) => r + 1)
        // per Klick: nach jedem Los anhalten
        if (!autoRef.current) setActive(false)
      }, t),
    )
    return () => timers.forEach((x) => window.clearTimeout(x))
  }, [revealed, active, done, tempo, steps])

  const placed = useMemo(() => {
    const map = new Map<string, string>()
    steps.slice(0, revealed).forEach((s) => map.set(s.slot, s.name))
    return map
  }, [steps, revealed])
  const drawnNames = useMemo(() => {
    const count = new Map<string, number>()
    steps.slice(0, revealed).forEach((s) => count.set(s.name, (count.get(s.name) ?? 0) + 1))
    return count
  }, [steps, revealed])
  const last = revealed > 0 ? steps[revealed - 1] : null
  const current = !done ? steps[revealed] : null
  const drumName = done ? null : (rolling ?? null)
  const isFinal = !!current && rolling === current.name
  const afterLanding = !isFinal && !!last && rolling === last.name

  const potSeen = new Map<string, number>()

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
                <button type="button" aria-pressed={!auto} onClick={() => setAuto(false)}>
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
                  <button key={x} type="button" aria-pressed={tempo === x} onClick={() => setTempo(x)}>
                    {x === 'normal' ? 'Normal' : 'Schnell'}
                  </button>
                ))}
              </div>
              {auto && (
                <button type="button" className="btn" onClick={() => setActive((a) => !a)}>
                  {active ? 'Pause' : 'Weiter'}
                </button>
              )}
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setActive(false)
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
          <div className={`draw-drum ${isFinal || afterLanding ? 'final' : ''} ${done ? 'done' : ''}`} aria-hidden="true">
            {done ? (
              <span className="draw-drum-name">Fertig!</span>
            ) : drumName ? (
              <span key={isFinal || afterLanding ? `final-${rolling}` : 'roll'} className="draw-drum-name">
                {drumName}
              </span>
            ) : (
              <span className="draw-drum-name muted">…</span>
            )}
            <span className="draw-drum-target">
              {done
                ? 'Alle Lose sind gezogen'
                : isFinal
                  ? `→ ${current!.target}`
                  : afterLanding
                    ? `✓ ${last!.target}`
                    : `Los ${revealed + 1} von ${steps.length}`}
            </span>
          </div>
          {!done && (!auto || !active) && (
            <div className="stack" style={{ gap: 6 }}>
              <button
                ref={nextRef}
                type="button"
                className="btn primary big draw-next"
                disabled={active}
                onClick={drawNext}
              >
                {active ? 'Los wird gezogen …' : auto ? 'Weiter' : revealed === 0 ? 'Erstes Los ziehen' : 'Nächstes Los ziehen'}
              </button>
              {!auto && (
                <span className="muted" style={{ fontSize: 13, textAlign: 'center' }}>
                  oder Leertaste drücken
                </span>
              )}
            </div>
          )}
          <p className="sr-only" aria-live="polite">
            {last ? `${last.name}: ${last.target}` : ''}
          </p>
          <div className="stack" style={{ gap: 10 }}>
            <span className="label" style={{ margin: 0 }}>
              Lostopf · {steps.length - revealed} übrig
            </span>
            <div className="draw-pot">
              {pot.map((n, i) => {
                const k = (potSeen.get(n) ?? 0) + 1
                potSeen.set(n, k)
                const gone = (drawnNames.get(n) ?? 0) >= k
                const hot = !gone && rolling === n && !done
                return (
                  <span key={`${n}-${i}`} className={`draw-ball ${gone ? 'gone' : ''} ${hot ? 'hot' : ''}`}>
                    {n}
                  </span>
                )
              })}
            </div>
          </div>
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
