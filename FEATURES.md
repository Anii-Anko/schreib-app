# Anforderungen

Wunschliste von Nastja (21.12.2026), abgeglichen mit dem Stand des Prototyps.

Legende: ✅ umgesetzt · 🟡 teilweise · ⬜ offen · *(optional)* = Kann-Funktion

## Layout, Struktur

| Wunsch | Stand im Prototyp 0.1 | Plan |
| --- | --- | --- |
| Hell-/Dunkel-Modus | ✅ | – |
| Eigene Farben (Hintergrund, Schrift) | ⬜ | Schritt 2 |
| Listenansicht / Ordneransicht | ⬜ (nur Kapitelbaum) | Schritt 1 |
| Anzahl Dokumente in einem Ordner | ⬜ | Schritt 1 |
| Status für Dokumente (aktiv, abgeschlossen, pausiert, …) | ⬜ | Schritt 1 |
| Seiten- oder Endlosansicht (Pages/Pageless) | ⬜ | Schritt 2 |
| Navigation im Dokument über Überschriften (Outline) | ⬜ | Schritt 2 |
| Zoom für das Dokument | 🟡 (nur Schriftgröße) | Schritt 2 |

## Funktionen

| Wunsch | Stand im Prototyp 0.1 | Plan |
| --- | --- | --- |
| Suchleiste mit Autovervollständigung | ⬜ | Schritt 1 |
| Sortierung (A–Z, neu/alt) | ⬜ | Schritt 1 |
| Ordner/Dokumente anlegen, kopieren, duplizieren, löschen, verschieben | 🟡 (anlegen, löschen, per Drag-and-drop sortieren) | Schritt 1 |
| Zeichen/Wörter zählen (Markierung oder ganzes Dokument) | 🟡 (nur Wörter, ganzes Dokument) | Schritt 2 |
| Lesezeit *(optional)* | ⬜ | Schritt 2 |
| Pomodoro-Timer (10/15/20/… Minuten) mit Start/Stop/Reset | ⬜ | Schritt 2 |
| Fokus-Modus | ✅ | – |
| Dokument-Standard festlegen (Schrift, Seitenformat, …) | 🟡 (Schrift global) | Schritt 2 |
| Versionshistorie *(optional)* | ⬜ | später |
| Rechtschreibprüfung an/aus, mit eigenen Begriffen | 🟡 (nur Browser-Prüfung, immer an) | Schritt 3 |
| Finden/Ersetzen | ⬜ | Schritt 2 |
| Infodumper/Notizen pro Dokument | ⬜ | Schritt 2 |
| Mehrere Kapitel pro Dokument | 🟡 (Kapitel waren eigene Einträge) | Schritt 2 |
| Export (HTML, MD, Text, PDF) | 🟡 (nur Markdown) | Schritt 4 |
| Zum letzten Bearbeitungspunkt zurückkehren *(optional)* | ⬜ | Schritt 2 |
| Scribble-/Handschrift-Schalter *(optional)* | ⬜ | Schritt 2 |

## Plattform („name the cat“)

| Wunsch | Stand im Prototyp 0.1 | Plan |
| --- | --- | --- |
| Läuft auf iOS, macOS, Windows | ✅ als installierbare Web-App (PWA) | später zusätzlich als echte App (Tauri/Capacitor) |
| Online- und Offline-Verfügbarkeit | 🟡 offline ✅, online braucht Hosting | Hosting klären |
| Komplett-Export aller Dokumente (Full Dump) | ⬜ | Schritt 4 |
| Schreibstatistik | 🟡 (Tagesziel) | noch offen, erst überlegen |

## Reihenfolge

1. **Struktur und Bibliothek:** Ordner und Dokumente statt Projekt/Kapitel/Szene, Listen- und
   Ordneransicht, Anzahl pro Ordner, Status, Sortierung, Suche mit Vorschlägen, Anlegen, Kopieren,
   Duplizieren, Verschieben, Löschen. Das ist die Grundlage für alles andere.
2. **Schreiben:** Kapitel im Dokument mit Outline, Zoom, Seiten-/Endlosansicht, Finden/Ersetzen,
   Notizen, Zählen der Markierung, Lesezeit, Pomodoro, eigene Farben, Dokument-Standards,
   letzter Bearbeitungspunkt, Handschrift-Schalter.
3. **Rechtschreibprüfung** mit eigenem Wörterbuch (offline, Deutsch).
4. **Export und Backup:** HTML, Markdown, Text, PDF und Komplett-Sicherung aller Dokumente mit Wiederherstellung.
5. **Später:** Versionshistorie, Schreibstatistik, Sync zwischen Geräten, native Apps.
