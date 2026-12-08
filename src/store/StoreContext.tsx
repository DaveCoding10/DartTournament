import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { deriveTournament, type TournamentView } from '../domain/tournament'
import type { ID, MatchState, Tournament } from '../domain/types'
import { firebaseConfig } from '../firebase-config'
import { createLocalStore } from './localStore'
import type { AuthUser, Store } from './types'

let storePromise: Promise<Store> | null = null

function getStore(): Promise<Store> {
  if (!storePromise) {
    storePromise = firebaseConfig
      ? import('./firebaseStore').then((m) => m.createFirebaseStore(firebaseConfig!))
      : Promise.resolve(createLocalStore())
  }
  return storePromise
}

const StoreCtx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<Store | null>(null)
  useEffect(() => {
    getStore().then(setStore)
  }, [])
  if (!store) return <div className="page-loading">Lade …</div>
  return <StoreCtx.Provider value={store}>{children}</StoreCtx.Provider>
}

export function useStore(): Store {
  const s = useContext(StoreCtx)
  if (!s) throw new Error('StoreProvider fehlt')
  return s
}

/** Abonniert Daten aus dem Speicher. undefined = wird noch geladen. */
function useSubscription<T>(subscribe: (cb: (v: T) => void) => () => void, deps: unknown[]): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined)
  useEffect(() => {
    setValue(undefined)
    return subscribe(setValue)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return value
}

export function useTournaments(): Tournament[] | undefined {
  const store = useStore()
  return useSubscription<Tournament[]>((cb) => store.subscribeTournaments(cb), [store])
}

export function useTournament(id: ID): Tournament | null | undefined {
  const store = useStore()
  return useSubscription<Tournament | null>((cb) => store.subscribeTournament(id, cb), [store, id])
}

export function useMatches(tid: ID): Record<ID, MatchState> | undefined {
  const store = useStore()
  return useSubscription<Record<ID, MatchState>>((cb) => store.subscribeMatches(tid, cb), [store, tid])
}

export function useAllMatches(): Record<ID, Record<ID, MatchState>> | undefined {
  const store = useStore()
  return useSubscription<Record<ID, Record<ID, MatchState>>>((cb) => store.subscribeAllMatches(cb), [store])
}

export function useAuth(): { user: AuthUser | null; canEdit: boolean; ready: boolean } {
  const store = useStore()
  const user = useSubscription<AuthUser | null>((cb) => store.subscribeAuth(cb), [store])
  return { user: user ?? null, canEdit: !store.requiresLogin || !!user, ready: user !== undefined }
}

// Board-Zuordnungen, die dieses Gerät schon zu speichern versucht hat (verhindert Endlosschleifen bei Fehlern)
const boardWrites = new Set<string>()

/** Turnier samt abgeleitetem Spielstand aller Spiele. */
export function useTournamentView(id: ID): { tv: TournamentView | null | undefined; states: Record<ID, MatchState> } {
  const store = useStore()
  const { canEdit } = useAuth()
  const t = useTournament(id)
  const states = useMatches(id)
  const tv = useMemo(() => {
    if (t === undefined || states === undefined) return undefined
    if (t === null) return null
    return deriveTournament(t, states)
  }, [t, states])

  // Sobald ein Spiel einem Board zugeteilt wird, die Zuteilung speichern –
  // so bleibt „als Nächstes auf Board 2“ stabil und alle Geräte sehen dasselbe.
  useEffect(() => {
    if (!tv || !canEdit) return
    const changes = tv.boards.unsaved.filter(({ matchId, board }) => !boardWrites.has(`${tv.t.id}/${matchId}/${board}`))
    if (!changes.length) return
    const keys = changes.map(({ matchId, board }) => `${tv.t.id}/${matchId}/${board}`)
    keys.forEach((k) => boardWrites.add(k))
    store
      .setMatchBoards(tv.t.id, changes)
      .then(() => keys.forEach((k) => boardWrites.delete(k)))
      .catch((e) => console.error('Board speichern:', e))
  }, [tv, canEdit, store])

  return { tv, states: states ?? {} }
}

/** Alle Turniere mit abgeleitetem Stand (für Übersicht und Allzeit-Statistik). */
export function useAllTournamentViews(): TournamentView[] | undefined {
  const list = useTournaments()
  const all = useAllMatches()
  return useMemo(() => {
    if (!list || !all) return undefined
    return list
      .map((t) => deriveTournament(t, all[t.id] ?? {}))
      .sort((a, b) => b.t.date.localeCompare(a.t.date) || b.t.createdAt - a.t.createdAt)
  }, [list, all])
}
