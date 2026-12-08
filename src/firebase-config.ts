import type { FirebaseOptions } from 'firebase/app'

/**
 * Firebase-Konfiguration für den Live-Modus (mehrere Geräte).
 *
 * Solange hier `null` steht, läuft die App im lokalen Modus: alles wird nur
 * im Browser dieses Geräts gespeichert.
 *
 * Die Werte findest du in der Firebase-Konsole unter
 * Projekteinstellungen → Allgemein → Meine Apps → SDK-Konfiguration.
 * Sie sind nicht geheim – geschützt werden die Daten über die Firestore-Regeln.
 *
 * Alternativ kann die Konfiguration beim Bauen über die Umgebungsvariable
 * VITE_FIREBASE_CONFIG (als JSON) übergeben werden.
 */
const config: FirebaseOptions | null = {
  apiKey: 'AIzaSyAXPh6bdVu5WQlepLhnfxBOk0ZNIjKdPIg',
  authDomain: 'darttournament-d444e.firebaseapp.com',
  projectId: 'darttournament-d444e',
  storageBucket: 'darttournament-d444e.firebasestorage.app',
  messagingSenderId: '842824546051',
  appId: '1:842824546051:web:6c5c1e543841a790cf5b36',
}

function fromEnv(): FirebaseOptions | null {
  const raw = import.meta.env.VITE_FIREBASE_CONFIG as string | undefined
  if (!raw) return null
  try {
    return JSON.parse(raw) as FirebaseOptions
  } catch {
    console.error('VITE_FIREBASE_CONFIG ist kein gültiges JSON')
    return null
  }
}

// VITE_LOCAL_ONLY=1 erzwingt den lokalen Modus (zum Ausprobieren und für Tests)
export const firebaseConfig: FirebaseOptions | null = import.meta.env.VITE_LOCAL_ONLY ? null : (config ?? fromEnv())
