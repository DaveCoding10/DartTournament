import { initializeApp, type FirebaseOptions } from 'firebase/app'
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDocs,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  writeBatch,
} from 'firebase/firestore'
import type { ID, MatchState, Tournament } from '../domain/types'
import type { Store } from './types'

/**
 * Live-Speicher über Firebase Firestore. Alle Geräte sehen Änderungen sofort.
 * Die lokale Zwischenspeicherung sorgt dafür, dass die App bei kurzem
 * Internet-Ausfall weiterläuft und Änderungen später nachgereicht werden.
 */
export function createFirebaseStore(config: FirebaseOptions): Store {
  const app = initializeApp(config)
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    ignoreUndefinedProperties: true,
  })
  const auth = getAuth(app)
  const tCol = collection(db, 'tournaments')
  const mCol = (tid: ID) => collection(db, 'tournaments', tid, 'matches')
  const onError = (e: Error) => console.error('Firestore:', e)

  return {
    kind: 'firebase',
    requiresLogin: true,
    subscribeTournaments: (cb) => onSnapshot(tCol, (snap) => cb(snap.docs.map((d) => d.data() as Tournament)), onError),
    subscribeTournament: (id, cb) =>
      onSnapshot(doc(tCol, id), (snap) => cb(snap.exists() ? (snap.data() as Tournament) : null), onError),
    subscribeMatches: (tid, cb) =>
      onSnapshot(
        mCol(tid),
        (snap) => cb(Object.fromEntries(snap.docs.map((d) => [d.id, d.data() as MatchState]))),
        onError,
      ),
    subscribeAllMatches: (cb) =>
      onSnapshot(
        collectionGroup(db, 'matches'),
        (snap) => {
          const out: Record<ID, Record<ID, MatchState>> = {}
          for (const d of snap.docs) {
            const m = d.data() as MatchState
            ;(out[m.tid] ??= {})[m.id] = m
          }
          cb(out)
        },
        onError,
      ),
    async saveTournament(t) {
      await setDoc(doc(tCol, t.id), t)
    },
    async deleteTournament(id) {
      const snap = await getDocs(mCol(id))
      const batch = writeBatch(db)
      snap.docs.forEach((d) => batch.delete(d.ref))
      await batch.commit()
      await deleteDoc(doc(tCol, id))
    },
    async saveMatch(m) {
      await setDoc(doc(mCol(m.tid), m.id), m)
    },
    async setMatchBoards(tid, changes) {
      // nur das Board-Feld schreiben, damit parallel eingetragene Würfe nicht überschrieben werden;
      // alle Änderungen in einem Schritt, damit kein Zwischenstand sichtbar wird
      const batch = writeBatch(db)
      const now = Date.now()
      for (const { matchId, board } of changes) batch.set(doc(mCol(tid), matchId), { id: matchId, tid, board, updatedAt: now }, { merge: true })
      await batch.commit()
    },
    subscribeAuth: (cb) => onAuthStateChanged(auth, (u) => cb(u ? { email: u.email ?? '' } : null)),
    async signIn(email, password) {
      await signInWithEmailAndPassword(auth, email, password)
    },
    async signOut() {
      await signOut(auth)
    },
  }
}
