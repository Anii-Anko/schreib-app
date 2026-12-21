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
- **Zoom**, **Seiten- oder Endlosansicht**, **Format** pro Dokument und **Standard für neue Dokumente**
- **Wörter und Zeichen** für das ganze Dokument oder die Markierung, **Lesezeit**, **Tagesziel**
- **Pomodoro-Timer** (Vorgaben 5–60 Minuten oder eigene Dauer) mit Start, Pause und Zurücksetzen
- **Themes**: sechs Beispiel-Themes (u. a. „Mondwald“ im Fantasy-Stil), jeweils hell und dunkel;
  eigene Themes neu anlegen oder aus einem Beispiel kopieren (Farben, Schriften, Ecken, Papier, Szenentrenner)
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

## Sync zwischen Geräten (Dropbox)

Die App gleicht alle Ordner und Dokumente über eine Datei in der **eigenen Dropbox** ab
(`Apps/<App-Name>/schreibstube-sync.json`). Es gibt keinen eigenen Server. Neuere Änderungen gewinnen,
Löschungen werden weitergegeben, und wurde ein Dokument auf zwei Geräten verschieden geändert,
bleibt die ältere Fassung als „(Konflikt …)“-Kopie erhalten. Synchronisiert wird kurz nach jeder Änderung,
beim Öffnen der App, alle drei Minuten und sobald wieder Internet da ist.

**Einmalig einrichten (Dropbox-App anlegen):**

1. Auf https://www.dropbox.com/developers/apps → *Create app* → **Scoped access** → **App folder** → Name vergeben.
2. Reiter *Permissions*: `files.content.read` und `files.content.write` anhaken → *Submit*.
3. Reiter *Settings* → *OAuth 2 → Redirect URIs*: `https://anii-anko.github.io/schreib-app/` hinzufügen
   (für lokale Tests zusätzlich `http://localhost:5173/`). *Allow public clients (PKCE)* muss auf **Allow** stehen.
4. Den **App key** in `src/config.js` eintragen. Bis dahin kann man ihn auch in der App unter
   Einstellungen → Synchronisierung eingeben. Das *App secret* wird nicht gebraucht und gehört nicht in den Code.

Die Dropbox-Zugangsdaten bleiben auf dem jeweiligen Gerät und landen nie in einer Sicherung.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `src/main.js` | Oberfläche: Bibliothek, Suche, Editor, Gliederung, Notizen, Einstellungen |
| `src/db.js` | Speicherung in IndexedDB (Ordner, Dokumente, Tagesziel, Einstellungen, Sicherung) |
| `src/export.js`, `src/markdown.js` | Export (PDF, HTML, Markdown, Text, ZIP) |
| `src/extensions/` | Editor-Erweiterungen: Finden/Ersetzen, Rechtschreibprüfung, sauberes Kopieren/Einfügen |
| `src/clean-text.js` | Regeln, welche unsichtbaren Zeichen entfernt werden |
| `src/spell-worker.js` | Rechtschreibprüfung im Hintergrund (Hunspell) |
| `src/sync.js`, `src/dropbox.js`, `src/config.js` | Sync über Dropbox (Abgleich, Anmeldung, Datei) |
| `src/themes.js` | Beispiel-Themes und Anwenden eines Themes |
| `src/pomodoro.js`, `src/ui.js` | Pomodoro-Timer, Menüs und Dialoge |
| `src/style.css` | Gestaltung inkl. Dark Mode und Handy-Ansicht |
| `vite.config.js` | Build und PWA-Einstellungen (Manifest, Service Worker) |

## Bekannte Grenzen

- Sync gibt es zurzeit nur über Dropbox. Ohne Sync liegen die Daten nur auf dem jeweiligen Gerät;
  dann regelmäßig eine Komplett-Sicherung machen (Einstellungen → Daten).
- Ein Wörterbuch wird beim ersten Gebrauch einer Sprache aus dem Netz geladen; danach steht es offline bereit.
- Drag-and-drop in der Bibliothek funktioniert am besten mit Maus; auf Touch-Geräten gibt es dafür „Verschieben nach …“ im Menü.
- PDF entsteht über den Druckdialog des Systems („Als PDF sichern“).

## Lizenzen

Die Wörterbücher stammen aus [wooorm/dictionaries](https://github.com/wooorm/dictionaries) (npm-Pakete `dictionary-*`);
jedes hat seine eigene Lizenz (u. a. GPL, LGPL, MPL, MIT, BSD), siehe die jeweilige `license`-Datei.
Das deutsche Wörterbuch ist igerman98 von Björn Jacke (GPL-2.0 oder GPL-3.0). Icons: [Lucide](https://lucide.dev) (ISC).
Schriften: Literata, Courier Prime, Caveat, Cinzel (SIL Open Font License) über Fontsource.
