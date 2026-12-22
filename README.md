# Schreibstube – Schreib-App (Prototyp)

Eine ablenkungsfreie Schreib-App als **Progressive Web App (PWA)**. Sie läuft im Browser,
lässt sich auf Handy, Tablet und Computer „installieren“ und funktioniert **komplett offline**.
Alle Texte werden lokal im Browser (IndexedDB) gespeichert.

## Funktionen (Version 0.2)

Die vollständige Wunschliste mit Stand steht in [FEATURES.md](FEATURES.md).

- **Bibliothek** mit Ordnern (beliebig verschachtelt) und Dokumenten, Ordner- und Listenansicht,
  Anzahl Dokumente pro Ordner, Sortierung (A–Z, Z–A, zuletzt bearbeitet, neueste, älteste),
  Filter nach Status
- **Ordner und Dokumente** anlegen, umbenennen, duplizieren, kopieren, verschieben (Menü oder Drag-and-drop), löschen
- **Status** pro Dokument: Aktiv, Entwurf, Überarbeitung, Pausiert, Abgeschlossen
- **Suche** (Strg+K) über Titel, Ordner und Text, mit Vorschlägen und Tab-Vervollständigung
- **Editor** (TipTap): Fett, Kursiv, Unterstrichen, Durchgestrichen, Überschriften, Zitat, Liste, Szenentrenner
- **Textausrichtung** (linksbündig, zentriert, rechtsbündig, Blocksatz) und **Seitenumbruch** mit Strg+Enter / Cmd+Return
- **Kapitel** im Dokument (Überschrift 1) und **Gliederung** zum Springen, mit Wortzahl pro Kapitel
- **Notizen** pro Dokument in der rechten Leiste
- **Finden und Ersetzen** (Strg+F)
- **Zoom**, **Ansicht endlos, als einzelne A4-Seiten oder mehrere Seiten nebeneinander**, **Seitenanzahl**, **Format** pro Dokument und **Standard für neue Dokumente**
- **Wörter und Zeichen** für das ganze Dokument oder die Markierung, **Lesezeit**, **Tagesziel**
- **Pomodoro-Timer** (Vorgaben 5–60 Minuten oder eigene Dauer) mit Start, Pause und Zurücksetzen,
  am Ende eine Meldung mit den in dieser Zeit geschriebenen Wörtern
- **Themes**: „Mondlichtung“ (Grundtheme) und „Stille Seite“, jeweils hell und dunkel; Schriften, Ecken, Papier und
  Szenentrenner lassen sich ändern und als eigenes Theme speichern
- **Farben** unabhängig vom Theme: 14 fertige Paletten für hell und dunkel, dazu eigene Farben
- **Rechtschreibprüfung** in 19 Sprachen (u. a. Deutsch DE/AT/CH, Englisch US/UK, Französisch, Spanisch, Italienisch),
  Standardsprache plus bis zu drei Sprachen pro Dokument, eigenes Wörterbuch, offline nach dem ersten Laden,
  an/aus direkt neben dem Dokumentnamen
- **Handschrift-Ansicht** (✎), **Fokus-Modus** (Strg+Umschalt+F), **zur letzten Stelle springen**
- **Sauberes Kopieren und Einfügen**: unsichtbare Zeichen (z. B. aus Word) werden automatisch entfernt,
  Emojis und Sonderzeichen mit Funktion bleiben erhalten
- **Export** als PDF, HTML, Markdown oder Text; Ordner als ZIP
- **Komplett-Sicherung** aller Dokumente als ZIP und **Wiederherstellen**
- Läuft **offline** und lässt sich als App installieren

Daten aus Version 0.1 werden beim ersten Start übernommen (Projekt → Ordner, Kapitel → Unterordner, Szene → Dokument).

## Starten

Voraussetzung: [Node.js](https://nodejs.org) 20 oder neuer.

```bash
npm install
npm run dev       # Entwicklungsserver auf http://localhost:5173
npm run build     # fertige App im Ordner dist/
npm run preview   # gebaute App testen (inkl. Offline-Modus)
```

Zum Installieren als App: die gebaute Version im Browser öffnen und
„App installieren“ (Chrome/Edge) bzw. „Zum Home-Bildschirm“ (Safari auf iPhone/iPad) wählen.

## Online-Version

Bei jedem Push auf `main` baut GitHub Actions die App und veröffentlicht sie auf GitHub Pages
unter https://anii-anko.github.io/schreib-app/ (Workflow: `.github/workflows/pages.yml`).
Voraussetzung: Das Repo ist öffentlich und unter *Settings → Pages* ist als Quelle „GitHub Actions“ gewählt.

## Sync zwischen Geräten (Dropbox, Google Drive, OneDrive)

Die App gleicht alle Ordner und Dokumente über eine Datei (`schreibstube-sync.json`) im **eigenen Cloud-Speicher** ab.
Es gibt keinen eigenen Server. Neuere Änderungen gewinnen, Löschungen werden weitergegeben, und wurde ein Dokument
auf zwei Geräten verschieden geändert, bleibt die ältere Fassung als „(Konflikt …)“-Kopie erhalten. Synchronisiert wird
kurz nach jeder Änderung, beim Öffnen der App, alle drei Minuten und sobald wieder Internet da ist.
Alle Geräte müssen denselben Anbieter nutzen.

| Anbieter | Ort der Datei | Wie lange bleibt man angemeldet? |
| --- | --- | --- |
| Dropbox | `Apps/<App-Name>/` | dauerhaft |
| OneDrive | `Apps/<App-Name>/` | 24 Stunden (Vorgabe von Microsoft für Web-Apps) |
| Google Drive | „Meine Ablage“ | etwa 1 Stunde (Google gibt Web-Apps ohne Server keinen dauerhaften Zugang) |

Ist die Anmeldung abgelaufen, erneuert die App sie beim nächsten Start möglichst selbst. Sonst wird die Wolke oben rot,
und ein Klick darauf verbindet wieder. Die Texte bleiben in der Zwischenzeit auf dem Gerät gespeichert.

**Google Drive** ist fertig eingerichtet: Auf „Verbinden“ klicken und mit dem eigenen Google-Konto anmelden
(Google-Projekt „Schreibstube“, Kennung in `src/config.js`). Das Projekt ist im Testmodus: Es klappt nur mit Google-Adressen,
die dort unter *Audience → Test users* stehen (höchstens 100), und die Zustimmung läuft nach sieben Tagen ab.
Wer nicht eingeladen ist, kann eine eigene Kennung eintragen. Welche Daten die App nutzt, steht in `public/datenschutz.html`.

Bei **Dropbox und OneDrive** richtet jede Person ihren Anbieter einmal selbst ein und trägt die Kennung in der App unter
Einstellungen → Synchronisierung ein, auf allen eigenen Geräten dieselbe. Die Schritte stehen auch dort.
Alternativ kann eine Kennung fest in `src/config.js` stehen; dann entfällt die Einrichtung für alle. Ein *secret* wird nirgends gebraucht und gehört nicht in den Code.
Für lokale Tests zusätzlich `http://localhost:5173/` als Weiterleitungsadresse eintragen.

**Dropbox** (`DROPBOX_APP_KEY`)

1. Auf https://www.dropbox.com/developers/apps → *Create app* → **Scoped access** → **App folder** → Name vergeben.
2. Reiter *Permissions*: `files.content.read` und `files.content.write` anhaken → *Submit*.
3. Reiter *Settings* → *OAuth 2 → Redirect URIs*: `https://anii-anko.github.io/schreib-app/` hinzufügen.
   *Allow public clients (PKCE)* muss auf **Allow** stehen.
4. Den **App key** kopieren.

**Google Drive** (`GOOGLE_CLIENT_ID`)

1. Auf https://console.cloud.google.com ein neues Projekt anlegen.
2. *APIs & Services → Library* → **Google Drive API** → *Enable*.
3. *Google Auth Platform* → *Get started*: App-Name und E-Mail eintragen, Audience **External**.
4. *Data Access* → *Add or remove scopes* → `.../auth/drive.file` anhaken und speichern.
5. *Audience* → **Publish app**. Im Testmodus könnten sich nur eingetragene Testnutzer anmelden.
6. *Clients* → *Create client* → **Web application** → unter *Authorized redirect URIs*
   `https://anii-anko.github.io/schreib-app/` eintragen (mit Schrägstrich am Ende).
7. Die **Client ID** kopieren.

**OneDrive** (`MICROSOFT_CLIENT_ID`)

1. Voraussetzung ist ein Azure-Konto (Microsoft erlaubt neue Apps nur noch in einem eigenen Verzeichnis).
2. Auf https://entra.microsoft.com → *Entra ID → App registrations → New registration*.
3. *Supported account types*: **Any Entra ID Tenant + Personal Microsoft accounts** → *Register*.
4. *Authentication* → *Add Redirect URI* → **Single-page application** → `https://anii-anko.github.io/schreib-app/`.
5. Auf *Overview* die **Application (client) ID** kopieren.

Die Zugangsdaten bleiben auf dem jeweiligen Gerät und landen nie in einer Sicherung.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `src/main.js` | Oberfläche: Bibliothek, Suche, Editor, Gliederung, Notizen, Einstellungen |
| `src/db.js` | Speicherung in IndexedDB (Ordner, Dokumente, Tagesziel, Einstellungen, Sicherung) |
| `src/export.js`, `src/markdown.js` | Export (PDF, HTML, Markdown, Text, ZIP) |
| `src/extensions/` | Editor-Erweiterungen: Seitenansichten, Finden/Ersetzen, Rechtschreibprüfung, sauberes Kopieren/Einfügen |
| `src/clean-text.js` | Regeln, welche unsichtbaren Zeichen entfernt werden |
| `src/spell-worker.js` | Rechtschreibprüfung im Hintergrund (Hunspell) |
| `src/sync.js`, `src/cloud.js` | Sync: Abgleich und Liste der Cloud-Anbieter |
| `src/dropbox.js`, `src/google-drive.js`, `src/onedrive.js` | Anmeldung und Datei beim jeweiligen Anbieter |
| `src/feedback.js`, `supabase/feedback.sql` | Feedback-Knopf (mit Screenshot) und die gemeinsame Feedback-Datenbank |
| `src/oauth.js`, `src/config.js` | Gemeinsame Anmelde-Bausteine, Kennungen der App |
| `src/themes.js` | Mitgelieferte Themes und Anwenden eines Themes |
| `src/palettes.js` | Farbpaletten, unabhängig vom Theme |
| `src/looks.js`, `src/looks.css` | Oberflächen „Mondlichtung“ und „Stille Seite“ (Zeichnungen, Startseite, Flächen) |
| `src/pomodoro.js`, `src/ui.js` | Pomodoro-Timer, Menüs und Dialoge |
| `src/style.css` | Gestaltung inkl. Dark Mode und Handy-Ansicht |
| `vite.config.js` | Build und PWA-Einstellungen (Manifest, Service Worker) |

## Bekannte Grenzen

- Google Drive verlangt etwa stündlich eine neue Anmeldung (ein Klick), OneDrive täglich. Ohne Sync liegen die Daten nur auf dem jeweiligen Gerät;
  dann regelmäßig eine Komplett-Sicherung machen (Einstellungen → Daten).
- Ein Wörterbuch wird beim ersten Gebrauch einer Sprache aus dem Netz geladen; danach steht es offline bereit.
- Drag-and-drop in der Bibliothek funktioniert am besten mit Maus; auf Touch-Geräten gibt es dafür „Verschieben nach …“ im Menü.
- PDF entsteht über den Druckdialog des Systems („Als PDF sichern“).

## Lizenzen

Die Wörterbücher stammen aus [wooorm/dictionaries](https://github.com/wooorm/dictionaries) (npm-Pakete `dictionary-*`);
jedes hat seine eigene Lizenz (u. a. GPL, LGPL, MPL, MIT, BSD), siehe die jeweilige `license`-Datei.
Das deutsche Wörterbuch ist igerman98 von Björn Jacke (GPL-2.0 oder GPL-3.0). Icons: [Lucide](https://lucide.dev) (ISC).
Schriften: Literata, Courier Prime, Caveat, Cinzel (SIL Open Font License) über Fontsource.
