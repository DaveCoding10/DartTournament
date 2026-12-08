import type { Format, InMode, OutMode, StartRule, TournamentSettings } from '../domain/types'

const de = (n: number, digits: number) =>
  n.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits })

export const fmt1 = (n: number) => de(n, 1)
export const fmt2 = (n: number) => de(n, 2)
export const pct = (ratio: number) => `${de(ratio * 100, 1)} %`

export function dateDe(iso: string, withWeekday = false): string {
  const d = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('de-DE', {
    weekday: withWeekday ? 'long' : undefined,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const FORMAT_LABEL: Record<Format, string> = {
  ko: 'K.O.',
  groups: 'Gruppen + K.O.',
  league: 'Jeder gegen jeden',
}
export const IN_LABEL: Record<InMode, string> = { straight: 'Straight In', double: 'Double In' }
export const OUT_LABEL: Record<OutMode, string> = { double: 'Double Out', master: 'Master Out', straight: 'Straight Out' }
export const START_LABEL: Record<StartRule, string> = { bull: 'Ausbullen', random: 'Zufall', first: 'Erstgenannter' }

export function matchSummary(s: TournamentSettings): string {
  const m = s.match
  const parts = [`${m.startScore}`, OUT_LABEL[m.outMode]]
  if (m.inMode === 'double') parts.push(IN_LABEL.double)
  parts.push(m.bestOfSets > 1 ? `Best of ${m.bestOfSets} Sätze à ${m.bestOfLegs} Legs` : `Best of ${m.bestOfLegs} Legs`)
  return parts.join(' · ')
}
