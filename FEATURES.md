# Anforderungen

Wunschliste von Nastja (21.12.2026), abgeglichen mit dem Stand des Prototyps.

Legende: ✅ umgesetzt · 🟡 teilweise · ⬜ offen · *(optional)* = Kann-Funktion

## Layout, Struktur

| Wunsch | Stand | Plan |
| --- | --- | --- |
| Hell-/Dunkel-Modus | ✅ | – |
| Theme-Einstellung mit mitgelieferten Themes (hell/dunkel) und eigenen Themes | ✅ „Mondlichtung“ und „Stille Seite“, frei kombinierbar mit 14 Farbpaletten, eigene Themes und eigene Farben | erledigt (0.3) |
| Eigene Farben (Hintergrund, Schrift) | ✅ Hintergrund, Papier und Schrift, getrennt für Hell und Dunkel | erledigt (0.2) |
| Listenansicht / Ordneransicht | ✅ | erledigt (0.2) |
| Anzahl Dokumente in einem Ordner | ✅ (inkl. Unterordner) | erledigt (0.2) |
| Status für Dokumente (aktiv, abgeschlossen, pausiert, …) | ✅ Aktiv, Entwurf, Überarbeitung, Pausiert, Abgeschlossen, mit Filter | erledigt (0.2) |
| Seiten- oder Endlosansicht (Pages/Pageless) | ✅ Endlos, eine A4-Seite oder mehrere Seiten nebeneinander, pro Dokument; Seitenanzahl in der Statusleiste | erledigt (0.2) |
| Navigation im Dokument über Überschriften (Outline) | ✅ Gliederung mit Wortzahl pro Kapitel | erledigt (0.2) |
| Zoom für das Dokument | ✅ 50–200 % | erledigt (0.2) |

## Funktionen

| Wunsch | Stand | Plan |
| --- | --- | --- |
| Suchleiste mit Autovervollständigung | ✅ Titel, Ordner und Volltext; Tab vervollständigt | erledigt (0.2) |
| Sortierung (A–Z, neu/alt) | ✅ A–Z, Z–A, zuletzt bearbeitet, neueste, älteste | erledigt (0.2) |
| Ordner/Dokumente anlegen, kopieren, duplizieren, löschen, verschieben | ✅ per Menü (⋯ oder Rechtsklick) und Drag-and-drop | erledigt (0.2) |
| Zeichen/Wörter zählen (Markierung oder ganzes Dokument) | ✅ | erledigt (0.2) |
| Lesezeit *(optional)* | ✅ abschaltbar | erledigt (0.2) |
| Pomodoro-Timer (10/15/20/… Minuten) mit Start/Stop/Reset | ✅ Vorgaben 5–60 Minuten oder eigene Dauer, am Ende (ohne Ton) Meldung mit geschriebenen Wörtern | erledigt (0.2) |
| Fokus-Modus | ✅ | – |
| Dokument-Standard festlegen (Schrift, Seitenformat, …) | ✅ Schrift, Größe, Zeilenabstand, Einzug, Ansicht, Start mit „Kapitel 1“ | erledigt (0.2) |
| Versionshistorie *(optional)* | ⬜ | später |
| Rechtschreibprüfung an/aus, mit eigenen Begriffen | ✅ Deutsch, offline, Vorschläge per Rechtsklick | erledigt (0.2) |
| Rechtschreibprüfung im Dokument an/aus | ✅ Knopf neben dem Dokumentnamen | erledigt |
| Schriftgröße unter 12 px, Zeilenabstand unter 1,3 | ✅ ab 6 px, ab 1,0 | erledigt |
| Textausrichtung (links, rechts, zentriert, Blocksatz) | ✅ pro Absatz, auch in PDF und HTML | erledigt |
| Seitenumbruch mit Strg+Enter / Cmd+Return | ✅ auch als Knopf, wirkt auch im PDF | erledigt |
| Rechtschreibprüfung in verschiedenen Sprachen | ✅ 19 Sprachen, Standard + bis zu 3 pro Dokument | erledigt (0.3) |
| Finden/Ersetzen | ✅ mit Groß-/Kleinschreibung und „ganzes Wort“ | erledigt (0.2) |
| Infodumper/Notizen pro Dokument | ✅ Notizen-Leiste rechts | erledigt (0.2) |
| Mehrere Kapitel pro Dokument | ✅ Kapitel = Überschrift 1 | erledigt (0.2) |
| Export (HTML, MD, Text, PDF) | ✅ PDF über den Druckdialog | erledigt (0.2) |
| Zum letzten Bearbeitungspunkt zurückkehren *(optional)* | ✅ abschaltbar | erledigt (0.2) |
| Scribble-/Handschrift-Schalter *(optional)* | ✅ ✎-Knopf bzw. Schrift „Handschrift“ | erledigt (0.2) |

## Plattform („name the cat“)

| Wunsch | Stand | Plan |
| --- | --- | --- |
| Läuft auf iOS, macOS, Windows | ✅ als installierbare Web-App (PWA) | später zusätzlich als echte App (Tauri/Capacitor) |
| Online- und Offline-Verfügbarkeit | ✅ online über GitHub Pages, offline als PWA | – |
| Sync zwischen Geräten | 🟡 über Dropbox, Google Drive oder OneDrive (Datei-Sync) | später evtl. Echtzeit-Sync (Yjs) |
| Komplett-Export aller Dokumente (Full Dump) | ✅ ZIP mit Sicherung, Markdown, HTML, Text; Wiederherstellen möglich | erledigt (0.2) |
| Schreibstatistik | 🟡 (Tagesziel) | noch offen, erst überlegen |

## Reihenfolge

Schritte 1 bis 4 sind mit Version 0.2 umgesetzt.

1. **Struktur und Bibliothek:** Ordner und Dokumente statt Projekt/Kapitel/Szene, Listen- und
   Ordneransicht, Anzahl pro Ordner, Status, Sortierung, Suche mit Vorschlägen, Anlegen, Kopieren,
   Duplizieren, Verschieben, Löschen. Das ist die Grundlage für alles andere.
2. **Schreiben:** Kapitel im Dokument mit Outline, Zoom, Seiten-/Endlosansicht, Finden/Ersetzen,
   Notizen, Zählen der Markierung, Lesezeit, Pomodoro, eigene Farben, Dokument-Standards,
   letzter Bearbeitungspunkt, Handschrift-Schalter.
3. **Rechtschreibprüfung** mit eigenem Wörterbuch (offline, Deutsch).
4. **Export und Backup:** HTML, Markdown, Text, PDF und Komplett-Sicherung aller Dokumente mit Wiederherstellung.
5. **Später:** Versionshistorie, Schreibstatistik, Sync zwischen Geräten, native Apps.
