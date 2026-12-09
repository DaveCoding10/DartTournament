# Dartturnier

Web-App für Dart-Turniere unter Freunden – läuft im Browser auf Laptop, Tablet, Handy und Fernseher.

- Turniere im **Einzel** oder mit **Zweier-Teams** (ausgelost oder selbst zusammengestellt)
- **Auslosung mit dem Losrad**: das Rad dreht sich für jedes Los, bleibt beim gezogenen Namen stehen und der Name landet in Gruppe, Paarung oder Team
- Spielen auf **mehreren Dartscheiben (Boards)**: ein freies Board bekommt automatisch das Spiel, wo gerade Bedarf ist – gruppenübergreifend („Als Nächstes auf Board 2: Anna gegen Ben“)
- Formate: **K.O.-System** (mit Freilosen und Spiel um Platz 3), **Gruppen + K.O.**, **Jeder gegen jeden**
- Spielformat: 301 / 501 / 701, Straight/Double In, Double/Master/Straight Out, Best of Legs, Sätze
- Punkte-Eingabe **pro Aufnahme** (Schnelltasten, Ziffernblock, Tastatur) oder **pro Dart**, im Spiel umschaltbar
- Live-Werte im Spiel: Restpunkte, Finish-Weg, 3-Dart-Average, First-9-Average, Doppelquote, 100+/140+/180er
- Turnierplan mit Tabellen und Endstand, **Turnierbaum als eigene Ansicht** (mit Linien, Sieger und Vollbild für den Fernseher)
- Statistiken je Turnier und über alle Turniere (Spieler und Teams), Bestwerte und Rekorde
- **TV-Ansicht** für den Fernseher
- Alles wird automatisch gespeichert, alle Turniere bleiben abrufbar

## Zwei Betriebsarten

| | Ohne Firebase | Mit Firebase (Live-Modus) |
|---|---|---|
| Speicherort | nur im Browser dieses Geräts | in der Cloud |
| Mehrere Geräte | nein (aber mehrere Fenster, z. B. TV-Ansicht) | ja, alle sehen live mit |
| Anmeldung | keine | Veranstalter meldet sich an, Zuschauer nur lesen |

Ohne Einrichtung läuft die App sofort im lokalen Modus. Für den Turniertag mit mehreren Geräten wird Firebase eingerichtet (kostenlos, siehe unten).

## Veröffentlichen mit GitHub Pages

1. Im GitHub-Repository: **Settings → Pages → Build and deployment → Source: GitHub Actions** wählen.
2. Bei jedem Push auf `main` baut GitHub die App und veröffentlicht sie unter
   `https://<dein-github-name>.github.io/<repo-name>/`.
3. Den Fortschritt siehst du im Reiter **Actions**.

## Firebase einrichten (Live auf allen Geräten)

Firebase ist im kostenlosen „Spark“-Tarif mehr als ausreichend.

1. **Projekt anlegen:** <https://console.firebase.google.com> → *Projekt hinzufügen* → Name z. B. `dartturnier`. Google Analytics wird nicht gebraucht.
2. **Datenbank:** *Build → Firestore Database → Datenbank erstellen* → Standort in Europa (z. B. `eur3`) → *Produktionsmodus*.
3. **Regeln:** In Firestore den Reiter *Regeln* öffnen, den Inhalt der Datei [`firestore.rules`](firestore.rules) hineinkopieren, **deine E-Mail-Adresse** an der markierten Stelle eintragen und *Veröffentlichen*.
4. **Anmeldung:** *Build → Authentication → Jetzt starten* → Anbieter **E-Mail/Passwort** aktivieren.
5. **Veranstalter-Konto:** In Authentication unter *Users* → *Nutzer hinzufügen* → deine E-Mail-Adresse und ein Passwort.
6. **Registrierung sperren** (empfohlen): *Authentication → Settings → User actions* → Haken bei *Enable create (sign-up)* entfernen.
7. **Domain freigeben:** *Authentication → Settings → Autorisierte Domains* → `<dein-github-name>.github.io` hinzufügen.
8. **Web-App registrieren:** *Projekteinstellungen (Zahnrad) → Allgemein → Meine Apps → Web (`</>`)* → Name `dartturnier` → *App registrieren*. Firebase zeigt dann ein Objekt `firebaseConfig` mit `apiKey`, `authDomain`, `projectId` usw.
9. **Konfiguration eintragen** – eine der beiden Möglichkeiten:
   - in [`src/firebase-config.ts`](src/firebase-config.ts) statt `null` das Objekt eintragen, z. B.
     ```ts
     const config: FirebaseOptions | null = {
       apiKey: '…',
       authDomain: 'dartturnier-xxxx.firebaseapp.com',
       projectId: 'dartturnier-xxxx',
       storageBucket: 'dartturnier-xxxx.firebasestorage.app',
       messagingSenderId: '…',
       appId: '…',
     }
     ```
   - oder im GitHub-Repository unter *Settings → Secrets and variables → Actions → Variables* eine Variable `FIREBASE_CONFIG` mit dem Objekt als JSON anlegen.

   Die Werte sind nicht geheim; geschützt werden die Daten durch die Regeln aus Schritt 3.

Danach zeigt die App oben rechts „Live auf allen Geräten“ und einen Button *Veranstalter-Login*.

## Am Turniertag

- **Auslosung:** Nach dem Eintragen der Teilnehmer auf *Auslosung starten* tippen – am besten auf dem Fernseher zeigen. Mit *Rad drehen* (oder per Tipp aufs Rad bzw. Leertaste) wird das nächste Los gezogen; mit *Automatisch* dreht sich das Rad von allein weiter. Tempo umschaltbar, *Alles aufdecken* jederzeit möglich. Wer es eilig hat, nimmt *Ohne Animation auslosen*.
- **Boards:** Die Anzahl der Dartscheiben stellst du beim Anlegen ein; im Turnierplan lässt sie sich jederzeit ändern. Sobald ein Spiel endet, zeigt die App, welches Spiel als Nächstes auf diesem Board dran ist – auch in der TV-Ansicht. Boards gehören zu keiner Gruppe: Ein freies Board bekommt das Spiel, bei dem gerade Bedarf ist – zuerst die Spieler, die bisher am wenigsten gespielt haben, dann die Gruppe, die am weitesten zurückliegt, dann wer am längsten Pause hat. In der K.O.-Runde geht es nach dem Turnierbaum. Niemand wird gleichzeitig auf zwei Boards aufgerufen.
- **Anderes Spiel aufs Board:** Im Turnierplan hat jedes Board, auf dem gerade nichts läuft, die Auswahl *Anderes Spiel auf Board …* – damit holst du ein anderes bereites Spiel auf das Board. Beim Start eines Spiels kann das Board ebenfalls noch geändert werden.
- **Turnierbaum:** Reiter *Turnierbaum* im Turnier; mit *Vollbild* passt er sich an den Bildschirm an, z. B. für den Fernseher.

- **Eingabegerät** (Laptop oder Tablet am Board): als Veranstalter anmelden, Spiel öffnen, Punkte eingeben. Bei zwei Boards einfach auf zwei Geräten anmelden – Spiele laufen parallel.
- **Fernseher:** Im Turnierplan *TV-Ansicht öffnen* und im Vollbild (F11) anzeigen.
- **Zuschauer:** Den Link aufs Handy schicken – Spielstände, Tabellen und Statistiken aktualisieren sich live.
- Fällt das WLAN kurz aus, wird weiter gespeichert und automatisch nachgeladen.

### Punkte eingeben

- **Aufnahme:** Summe der drei Darts eintippen (oder Schnelltaste wie 60/100/140/180) → *OK*. Am Laptop geht auch die Tastatur: Ziffern + Enter.
- Bei einem Checkout fragt die App, mit wie vielen Darts gecheckt wurde und wie viele davon aufs Doppel gingen – daraus entsteht die **Doppelquote**. Steht ein Spieler im Finish-Bereich, fragt sie nach den Darts aufs Doppel.
- **Einzeldarts:** Single/Double/Triple wählen und Feld antippen. Doppelquote und Checkout werden automatisch erkannt.
- **Rückgängig** nimmt die letzte Aufnahme zurück – auch nach Spielende, solange das Folgespiel noch nicht begonnen hat.
- **No Score** für eine Aufnahme ohne Punkte; überworfene Aufnahmen erkennt die App selbst.

## Entwicklung

Benötigt Node.js 22.

```bash
npm install
npm run dev      # Entwicklungsserver
VITE_LOCAL_ONLY=1 npm run dev   # ohne Firebase, alles nur im Browser
npm test         # Tests der Spiel- und Turnierlogik
npm run build    # Produktionsversion nach dist/
```

Aufbau:

- `src/domain/` – Spielregeln, Checkout-Wege, Turnierplan, Statistiken (ohne Oberfläche, mit Tests)
- `src/store/` – Speicher: lokal (`localStorage`) oder Firebase Firestore
- `src/ui/` – Oberfläche (React)
