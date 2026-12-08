import type { ID, MatchState, Tournament } from '../domain/types'
import type { Store } from './types'

const T_KEY = 'dartturnier:tournaments'
const M_KEY = (tid: ID) => `dartturnier:matches:${tid}`

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

/**
 * Speichert alles im Browser (localStorage). Änderungen werden auch an andere
 * Fenster/Tabs desselben Browsers weitergegeben – z. B. an die TV-Ansicht.
 */
export function createLocalStore(): Store {
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((l) => l())
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key.startsWith('dartturnier:')) notify()
  })
  const listen = (fn: () => void) => {
    listeners.add(fn)
    fn()
    return () => {
      listeners.delete(fn)
    }
  }
  const tournaments = () => read<Record<ID, Tournament>>(T_KEY, {})

  return {
    kind: 'local',
    requiresLogin: false,
    subscribeTournaments: (cb) => listen(() => cb(Object.values(tournaments()))),
    subscribeTournament: (id, cb) => listen(() => cb(tournaments()[id] ?? null)),
    subscribeMatches: (tid, cb) => listen(() => cb(read(M_KEY(tid), {}))),
    subscribeAllMatches: (cb) =>
      listen(() => {
        const out: Record<ID, Record<ID, MatchState>> = {}
        for (const tid of Object.keys(tournaments())) out[tid] = read(M_KEY(tid), {})
        cb(out)
      }),
    async saveTournament(t) {
      const all = tournaments()
      all[t.id] = t
      localStorage.setItem(T_KEY, JSON.stringify(all))
      notify()
    },
    async deleteTournament(id) {
      const all = tournaments()
      delete all[id]
      localStorage.setItem(T_KEY, JSON.stringify(all))
      localStorage.removeItem(M_KEY(id))
      notify()
    },
    async saveMatch(m) {
      const all = read<Record<ID, MatchState>>(M_KEY(m.tid), {})
      all[m.id] = m
      localStorage.setItem(M_KEY(m.tid), JSON.stringify(all))
      notify()
    },
    async setMatchBoards(tid, changes) {
      const all = read<Record<ID, MatchState>>(M_KEY(tid), {})
      const now = Date.now()
      for (const { matchId, board } of changes) {
        const cur = all[matchId] ?? { id: matchId, tid, startSide: null, visits: [], updatedAt: 0 }
        all[matchId] = { ...cur, board, updatedAt: now }
      }
      localStorage.setItem(M_KEY(tid), JSON.stringify(all))
      notify()
    },
    subscribeAuth(cb) {
      cb(null)
      return () => {}
    },
    async signIn() {},
    async signOut() {},
  }
}
