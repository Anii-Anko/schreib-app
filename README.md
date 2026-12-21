# Schreibstube – Schreib-App (Prototyp)

Eine ablenkungsfreie Schreib-App als **Progressive Web App (PWA)**. Sie läuft im Browser,
lässt sich auf Handy, Tablet und Computer „installieren“ und funktioniert **komplett offline**.
Alle Texte werden lokal im Browser (IndexedDB) gespeichert.

## Funktionen (Version 0.1)

- **Projekte** anlegen, umbenennen und löschen
- **Kapitel und Szenen**, per Drag-and-drop sortierbar (auch Szenen zwischen Kapiteln verschieben)
- **Editor** auf Basis von [TipTap](https://tiptap.dev): fett, kursiv, durchgestrichen, Überschrift,
  Zitat, Liste, Szenentrenner (⁂), Rückgängig/Wiederholen
- **Automatisches Speichern** während des Schreibens (Strg+S speichert sofort)
- **Wortzähler** pro Szene, Kapitel und Projekt
- **Tagesziel** mit Fortschrittsbalken (zählt die heute geschriebenen Wörter)
- **Dark Mode**, Schriftwahl (Serif, Sans, Schreibmaschine) und Schriftgröße
- **Fokus-Modus** im Vollbild (Strg+Umschalt+F, beenden mit Esc)
- **Export als Markdown**
- **Offline-Anzeige**; Schriften und App werden für die Offline-Nutzung zwischengespeichert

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

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `src/main.js` | Oberfläche, Editor, Kapitelbaum, Statistik, Fokus-Modus |
| `src/db.js` | Speicherung in IndexedDB (Projekte, Kapitel/Szenen, Tagesziel, Einstellungen) |
| `src/markdown.js` | Umwandlung der Texte in Markdown für den Export |
| `src/style.css` | Gestaltung inkl. Dark Mode und Handy-Ansicht |
| `vite.config.js` | Build und PWA-Einstellungen (Manifest, Service Worker) |

## Bekannte Grenzen des Prototyps

- Die Daten liegen nur auf dem jeweiligen Gerät. Es gibt noch keinen Sync zwischen Geräten
  (geplant über Yjs). Bis dahin: regelmäßig als Markdown exportieren.
- Drag-and-drop in der Seitenleiste funktioniert am besten mit Maus; auf Touch-Geräten noch eingeschränkt.
- Export nach DOCX/PDF, automatische Versionen, Notizen zu Figuren/Orten und gemeinsames Schreiben folgen später.
