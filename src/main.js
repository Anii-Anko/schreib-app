import '@fontsource/literata/400.css';
import '@fontsource/literata/400-italic.css';
import '@fontsource/literata/600.css';
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';
import '@fontsource/caveat/400.css';
import '@fontsource/caveat/600.css';
import '@fontsource/cinzel/500.css';
import '@fontsource/cinzel/600.css';
import '@fontsource/figtree/400.css';
import '@fontsource/figtree/600.css';
import './style.css';
import './looks.css';
import { registerSW } from 'virtual:pwa-register';
import { Editor } from '@tiptap/core';
import { Placeholder } from '@tiptap/extension-placeholder';
import * as db from './db.js';
import { STATUSES } from './db.js';
import { baseExtensions } from './editor-extensions.js';
import { Search } from './extensions/search.js';
import { CleanClipboard, cleanTextFields } from './extensions/clean-clipboard.js';
import { Spellcheck, spellState, suggest } from './extensions/spellcheck.js';
import * as exp from './export.js';
import { esc, fmt, showMenu, closeMenu, promptDialog, confirmDialog, pickFolder, customDialog, toast } from './ui.js';
import { pomodoroHTML, mountPomodoro, addWords } from './pomodoro.js';
import { icon } from './icons.js';
import { Sync } from './sync.js';
import * as themes from './themes.js';
import * as palettes from './palettes.js';
import { decoHTML, welcomeHTML } from './looks.js';
import { LANGUAGES } from './languages.js';
import * as cloud from './cloud.js';
import { clearPages, layoutPages, wheelPages } from './extensions/pages.js';
import { feedbackEnabled, openFeedback, flushFeedback } from './feedback.js';

registerSW({ immediate: true });
navigator.storage?.persist?.(); // Browser bitten, die Daten nicht automatisch zu löschen

cleanTextFields();

// ======================================================================
// Zustand & Einstellungen
// ======================================================================
const FONTS = {
  serif: { label: 'Serif (Literata)', css: "'Literata', 'Iowan Old Style', Georgia, serif" },
  sans: { label: 'Sans (System)', css: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
  mono: { label: 'Schreibmaschine', css: "'Courier Prime', 'Courier New', ui-monospace, monospace" },
  hand: { label: 'Handschrift (Caveat)', css: "'Caveat', 'Segoe Print', 'Bradley Hand', cursive" },
};
const PAGE_MODES = { pageless: 'Endlos (pageless)', paged: 'Eine Seite (A4)', multi: 'Mehrere Seiten nebeneinander' };
const pageModeOf = (f) => (PAGE_MODES[f.pageMode] ? f.pageMode : 'pageless');
const nameOf = (x) => (x.title ?? x.name ?? '').trim() || 'Ohne Titel';
const SORTS = {
  updated: { label: 'Zuletzt bearbeitet', fn: (a, b) => b.updatedAt - a.updatedAt },
  az: { label: 'Name A–Z', fn: (a, b) => nameOf(a).localeCompare(nameOf(b), 'de', { numeric: true }) },
  za: { label: 'Name Z–A', fn: (a, b) => nameOf(b).localeCompare(nameOf(a), 'de', { numeric: true }) },
  newest: { label: 'Neueste zuerst', fn: (a, b) => b.createdAt - a.createdAt },
  oldest: { label: 'Älteste zuerst', fn: (a, b) => a.createdAt - b.createdAt },
};

const DEFAULTS = {
  theme: 'auto',
  colors: { light: null, dark: null }, // alt (v0.2), wird in ein eigenes Theme umgewandelt
  themeId: themes.DEFAULT_THEME,
  customThemes: [],
  themeEdits: {}, // Änderungen an den mitgelieferten Themes
  paletteId: null, // Farben, unabhängig vom Theme
  customPalettes: [],
  view: 'tree',
  sort: 'updated',
  statusFilter: '',
  docDefaults: { font: 'serif', size: 20, lineHeight: 1.7, indent: false, pageMode: 'pageless', startWithChapter: true },
  zoom: 100,
  multiZoom: null, // eigener Zoom für mehrere Seiten nebeneinander, null = passend
  scribble: false,
  spell: true,
  spellLangs: ['de'],
  customWords: [],
  dailyGoal: 500,
  showReadingTime: true,
  resumePosition: true,
  syncProvider: 'dropbox',
  dropboxKey: '',
  googleClientId: '',
  microsoftClientId: '',
  panel: null,
  expanded: [],
};

const S = { ...DEFAULTS }; // aktuelle Einstellungen
const state = {
  folders: [], docs: [], current: null, editor: null, baseline: 0,
  saveTimer: null, dirty: false, posTimer: null, outlineTimer: null, libTimer: null,
};

async function loadSettings() {
  for (const { key, value } of await db.allSettings()) if (key in DEFAULTS) S[key] = value;
  S.docDefaults = { ...DEFAULTS.docDefaults, ...S.docDefaults };
  S.colors = { ...DEFAULTS.colors, ...S.colors };
  spellState.enabled = S.spell;
  spellState.custom = new Set(S.customWords);
  if (!S.paletteId) {
    const split = palettes.splitColors(S, themes.BUILTIN);
    // paletteId zuletzt: Bricht das Speichern ab, läuft die Umstellung beim nächsten Start noch einmal
    for (const key of ['customPalettes', 'themeEdits', 'paletteId']) await setS(key, split[key]);
    await setS('colors', { light: null, dark: null });
  }
}
async function setS(key, value) {
  S[key] = value;
  await db.setSetting(key, value);
}

const countWords = (text) => (text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;
const countChars = (text) => text.replace(/\n/g, '').length;
const docLangs = (d) => (d?.langs?.length ? d.langs : S.spellLangs).filter((l) => LANGUAGES[l]);
const htmlLang = (code) => code.replace(/-(\w+)$/, (_, r) => '-' + r.toUpperCase());
const langLabel = (langs) => langs.map((l) => LANGUAGES[l]?.short || l).join(' + ');
const docFormat = (d) => ({ ...S.docDefaults, ...(d?.format || {}) });
const isNarrow = () => matchMedia('(max-width: 820px)').matches;

// ======================================================================
// Darstellung: Theme, Farben, Schrift, Zoom
// ======================================================================
const app = document.getElementById('app');

// Wer ein inzwischen entferntes Theme gewählt hatte, bekommt das Grundtheme
const currentTheme = () => themes.allThemes(S.customThemes, S.themeEdits).find((t) => t.id === S.themeId) || themes.allThemes([], S.themeEdits)[0];
const currentPalette = () => palettes.allPalettes(S.customPalettes).find((p) => p.id === S.paletteId) || palettes.PALETTES[0];
function applyLook() {
  const root = document.documentElement;
  const dark = S.theme === 'dark' || (S.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  themes.applyTheme(root, currentTheme(), currentPalette(), dark ? 'dark' : 'light');
  const { look } = root.dataset;
  const deco = app.querySelector('.deco');
  if (deco && deco.dataset.for !== look) {
    deco.dataset.for = look;
    deco.innerHTML = decoHTML(look);
    if (app.classList.contains('no-doc')) renderWelcome();
  }
  const ti = app.querySelector('.theme-ic');
  if (ti) ti.innerHTML = icon(dark ? 'sun' : 'moon', 18);
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
  document.querySelectorAll('meta[name=theme-color]').forEach((m) => m.setAttribute('content', bg));
  applyDocFormat();
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook);

function applyDocFormat() {
  const root = document.documentElement;
  const f = docFormat(state.current);
  const font = S.scribble ? FONTS.hand : FONTS[f.font] || FONTS.serif;
  root.style.setProperty('--editor-font', font.css);
  root.style.setProperty('--editor-size', `${f.size * (S.scribble && f.font !== 'hand' ? 1.25 : 1)}px`);
  root.style.setProperty('--editor-lh', f.lineHeight);
  root.style.setProperty('--zoom', S.zoom / 100);
  root.style.setProperty('--multi-zoom', (S.multiZoom || 0) / 100);
  app.classList.toggle('indent', !!f.indent);
  const mode = pageModeOf(f);
  app.classList.toggle('paged', mode !== 'pageless');
  app.classList.toggle('multi', mode === 'multi');
  showZoom(S.zoom);
  app.querySelector('[data-cmd=page]')?.classList.toggle('on', mode !== 'pageless');
  app.querySelector('[data-cmd=scribble]')?.classList.toggle('on', S.scribble);
  if (state.editor) layoutPages(state.editor.view.dom);
}

// Beim Drucken teilt der Browser selbst in Seiten auf
addEventListener('beforeprint', () => {
  app.classList.remove('paged', 'multi');
  if (state.editor) clearPages(state.editor.view.dom);
});
addEventListener('afterprint', () => applyDocFormat());

// Mehrere Seiten nebeneinander haben einen eigenen Zoom, der sich ohne Einstellung nach dem Fenster richtet
function showZoom(z) {
  state.zoom = z;
  const el = app.querySelector('[data-stat=zoom]');
  if (el) el.textContent = `${z} %`;
}


async function toggleTheme() {
  const dark = document.documentElement.dataset.theme === 'dark';
  await setS('theme', dark ? 'light' : 'dark');
  applyLook();
}

// ======================================================================
// Grundgerüst
// ======================================================================
function renderShell() {
  app.className = 'shell';
  app.innerHTML = `
  <div class="deco" data-for="" aria-hidden="true"></div>
  <header class="topbar">
    <button class="icon-btn" data-act="sidebar" title="Bibliothek ein/aus" aria-label="Bibliothek ein/aus">${icon('panel-left', 18)}</button>
    <a class="brand" href="#" title="Startseite"><img src="./icon.svg" alt="" width="24" height="24"><span>Schreibstube</span></a>
    <div class="search">
      <span class="search-ic">${icon('search', 15)}</span><input type="search" placeholder="Suchen …  (Strg+K)" aria-label="Dokumente durchsuchen" autocomplete="off" spellcheck="false">
      <div class="search-results" role="listbox" hidden></div>
    </div>
    <div class="spacer"></div>
    <button class="icon-btn sync-btn" data-act="sync" title="Synchronisierung"></button>
    <span class="net" title="Die App funktioniert auch offline"></span>
    ${pomodoroHTML()}
    <button class="icon-btn" data-act="themes" title="Theme und Farben" aria-label="Theme und Farben">${icon('palette', 18)}</button>
    <button class="icon-btn" data-act="theme" title="Hell/Dunkel" aria-label="Hell/Dunkel"><span class="theme-ic"></span></button>
    ${feedbackEnabled ? `<button class="icon-btn" data-act="feedback" title="Feedback geben" aria-label="Feedback geben">${icon('feedback', 18)}</button>` : ''}
    <button class="icon-btn" data-act="settings" title="Einstellungen" aria-label="Einstellungen">${icon('settings', 18)}</button>
  </header>

  <aside class="sidebar" aria-label="Bibliothek">
    <div class="lib-head">
      <button class="small" data-act="new-doc">${icon('file-plus')} Dokument</button>
      <button class="small" data-act="new-folder">${icon('folder-plus')} Ordner</button>
      <button class="icon-btn close-overlay" data-act="close-sidebar" title="Schließen">${icon('x', 18)}</button>
    </div>
    <div class="lib-tools">
      <div class="seg" role="group" aria-label="Ansicht">
        <button data-view="tree" title="Ordneransicht">${icon('tree')} Ordner</button>
        <button data-view="list" title="Listenansicht">${icon('list')} Liste</button>
      </div>
      <select class="sort" aria-label="Sortierung" title="Sortierung">
        ${Object.entries(SORTS).map(([k, s]) => `<option value="${k}">${s.label}</option>`).join('')}
      </select>
      <select class="status-filter" aria-label="Nach Status filtern" title="Nach Status filtern">
        <option value="">Alle Status</option>
        ${Object.entries(STATUSES).map(([k, s]) => `<option value="${k}">${s.label}</option>`).join('')}
      </select>
    </div>
    <nav class="library"></nav>
  </aside>

  <main class="writer">
    <div class="toolbar" role="toolbar" aria-label="Werkzeuge">
      <button data-cmd="bold" title="Fett (Strg+B)">${icon('bold')}</button>
      <button data-cmd="italic" title="Kursiv (Strg+I)">${icon('italic')}</button>
      <button data-cmd="underline" title="Unterstrichen (Strg+U)">${icon('underline')}</button>
      <button data-cmd="strike" title="Durchgestrichen">${icon('strike')}</button>
      <span class="sep"></span>
      <button data-cmd="chapter" title="Neues Kapitel einfügen">${icon('chapter')} Kapitel</button>
      <button data-cmd="h1" title="Überschrift 1 (Kapitel)">${icon('h1')}</button>
      <button data-cmd="h2" title="Überschrift 2">${icon('h2')}</button>
      <button data-cmd="h3" title="Überschrift 3">${icon('h3')}</button>
      <button data-cmd="quote" title="Zitat">${icon('quote')}</button>
      <button data-cmd="bullet" title="Liste">${icon('bullet')}</button>
      <button data-cmd="hr" title="Szenentrenner">${icon('separator')}</button>
      <button data-cmd="page-break" title="Seitenumbruch: auf neuer Seite weiterschreiben (Strg+Enter / Cmd+Return)">${icon('page-break')}</button>
      <span class="sep"></span>
      <button data-cmd="align" data-align="left" title="Linksbündig (Strg+Umschalt+L)">${icon('align-left')}</button>
      <button data-cmd="align" data-align="center" title="Zentriert (Strg+Umschalt+E)">${icon('align-center')}</button>
      <button data-cmd="align" data-align="right" title="Rechtsbündig (Strg+Umschalt+R)">${icon('align-right')}</button>
      <button data-cmd="align" data-align="justify" title="Blocksatz (Strg+Umschalt+J)">${icon('align-justify')}</button>
      <span class="sep"></span>
      <button data-cmd="undo" title="Rückgängig (Strg+Z)">${icon('undo')}</button>
      <button data-cmd="redo" title="Wiederholen (Strg+Umschalt+Z)">${icon('redo')}</button>
      <span class="sep"></span>
      <button data-cmd="find" title="Finden und Ersetzen (Strg+F)">${icon('replace')}</button>
      <button data-cmd="zoom-out" title="Verkleinern">${icon('zoom-out')}</button>
      <button data-stat="zoom" data-cmd="zoom-reset" title="Zoom zurücksetzen">100 %</button>
      <button data-cmd="zoom-in" title="Vergrößern">${icon('zoom-in')}</button>
      <span class="sep"></span>
      <button data-cmd="page" title="Ansicht: endlos, eine Seite oder mehrere Seiten" aria-haspopup="menu">${icon('pages')} Seiten</button>
      <button data-cmd="format" title="Format dieses Dokuments">${icon('type')} Format</button>
      <button data-cmd="scribble" title="Handschrift-Ansicht ein/aus">${icon('pen')}</button>
      <button data-cmd="outline" title="Gliederung">${icon('outline')} Gliederung</button>
      <button data-cmd="notes" title="Notizen zum Dokument">${icon('notes')} Notizen</button>
      <button data-cmd="export" title="Exportieren">${icon('download')} Export</button>
      <button data-cmd="focus" title="Fokus-Modus (Strg+Umschalt+F, Esc beendet)">${icon('focus')} Fokus</button>
    </div>
    <div class="findbar" hidden>
      <input class="find-input" placeholder="Finden" aria-label="Finden" spellcheck="false">
      <span class="find-count">0/0</span>
      <button class="icon-btn" data-find="prev" title="Vorheriger Treffer (Umschalt+Enter)">${icon('chevron-up')}</button>
      <button class="icon-btn" data-find="next" title="Nächster Treffer (Enter)">${icon('chevron-down')}</button>
      <label class="chk" title="Groß-/Kleinschreibung beachten"><input type="checkbox" data-find="case"> Aa</label>
      <label class="chk" title="Nur ganze Wörter"><input type="checkbox" data-find="word"> Ganzes Wort</label>
      <input class="replace-input" placeholder="Ersetzen durch" aria-label="Ersetzen durch" spellcheck="false">
      <button class="small" data-find="replace">Ersetzen</button>
      <button class="small" data-find="replace-all">Alle ersetzen</button>
      <button class="icon-btn" data-find="close" title="Schließen (Esc)">${icon('x')}</button>
    </div>
    <div class="doc-head">
      <span class="doc-ic">${icon('file', 15)}</span>
      <input class="doc-title" placeholder="Name des Dokuments" aria-label="Name des Dokuments" title="Name des Dokuments (erscheint nur in der Bibliothek, nicht im Text)" maxlength="200">
      <button type="button" class="small spell-btn" aria-label="Rechtschreibprüfung">${icon('spell', 16)}</button>
      <button type="button" class="small lang-btn" title="Sprache(n) der Rechtschreibprüfung für dieses Dokument"></button>
      <select class="doc-status" aria-label="Status">
        ${Object.entries(STATUSES).map(([k, s]) => `<option value="${k}">${s.label}</option>`).join('')}
      </select>
    </div>
    <div class="scroller">
      <div class="page">
        <div class="editor"></div>
      </div>
      <div class="welcome"></div>
    </div>
  </main>

  <aside class="panel" aria-label="Seitenleiste">
    <div class="panel-tabs">
      <button data-panel="outline">Gliederung</button>
      <button data-panel="notes">Notizen</button>
      <button class="icon-btn" data-panel="close" title="Schließen">${icon('x')}</button>
    </div>
    <div class="panel-body outline-body"></div>
    <div class="panel-body notes-body">
      <textarea class="notes" placeholder="Notizen, Recherche, Ideen zu diesem Dokument …" aria-label="Notizen"></textarea>
    </div>
  </aside>

  <footer class="statusbar">
    <span data-stat="count"></span>
    <span data-stat="pages"></span>
    <span data-stat="selection" class="sel"></span>
    <span data-stat="reading"></span>
    <span class="goal" title="Heute geschriebene Wörter (alle Dokumente)">
      <span data-stat="today">Heute 0</span> /
      <input type="number" class="goal-input" min="0" step="50" aria-label="Tagesziel"> Wörter
      <span class="bar"><span class="fill"></span></span>
    </span>
    <span class="spacer"></span>
    <span data-stat="save"></span>
  </footer>`;

  wireTopbar();
  wireLibraryChrome();
  wireToolbar();
  wireFindbar();
  wirePanel();
  wireDocHead();
  wireStatusbar();
  mountPomodoro(app.querySelector('.pomodoro'));
  const scroller = app.querySelector('.scroller');
  // Das Bild der Startseite (Mondlichtung) scrollt mit dem Inhalt mit
  scroller.addEventListener('scroll', () => {
    const scene = app.querySelector('.scene-home');
    if (scene) scene.style.transform = app.classList.contains('no-doc') ? `translateY(${-scroller.scrollTop}px)` : '';
  }, { passive: true });
  scroller.addEventListener('pages', ({ detail: { pages, zoom, exact } }) => {
    const el = app.querySelector('[data-stat=pages]');
    el.textContent = `${exact ? '' : '≈ '}${fmt(pages)} ${pages === 1 ? 'Seite' : 'Seiten'}`;
    el.title = exact ? 'A4-Seiten' : 'Geschätzte A4-Seiten. Genau wird es in der Seitenansicht.';
    showZoom(Math.round(zoom * 100));
  });
  scroller.addEventListener('wheel', (e) => wheelPages(scroller, e), { passive: false });
  // Auf dem Handy: Tippen in den Schreibbereich schließt die eingeblendeten Leisten
  app.querySelector('.writer').addEventListener('pointerdown', () => {
    if (!isNarrow()) return;
    app.classList.remove('sidebar-open');
    if (panelOpen()) setPanel(null, false);
  });
  updateNet();
  setPanel(isNarrow() ? null : S.panel, false);
}

// ======================================================================
// Bibliothek (Ordner & Dokumente)
// ======================================================================
const folderById = (id) => state.folders.find((f) => f.id === id);
const docById = (id) => state.docs.find((d) => d.id === id);
const subFolders = (parentId) => state.folders.filter((f) => (f.parentId ?? null) === (parentId ?? null));
const sortedFolders = (parentId) => subFolders(parentId).sort(SORTS[S.sort].fn);
const visibleDoc = (d) => !S.statusFilter || d.status === S.statusFilter;
const docsIn = (folderId) => state.docs.filter((d) => (d.folderId ?? null) === (folderId ?? null) && visibleDoc(d)).sort(SORTS[S.sort].fn);
function descendantFolderIds(id) {
  const out = [id];
  for (const f of subFolders(id)) out.push(...descendantFolderIds(f.id));
  return out;
}
const countDocs = (folderId) => {
  const ids = new Set(descendantFolderIds(folderId));
  return state.docs.filter((d) => ids.has(d.folderId) && visibleDoc(d)).length;
};
function folderPath(folderId) {
  const parts = [];
  let f = folderById(folderId);
  while (f) {
    parts.unshift(f.name);
    f = folderById(f.parentId);
  }
  return parts;
}
const expanded = () => new Set(S.expanded);
async function setExpanded(id, open) {
  const set = expanded();
  open ? set.add(id) : set.delete(id);
  await setS('expanded', [...set]);
}
async function expandTo(folderId) {
  const set = expanded();
  let f = folderById(folderId);
  while (f) {
    set.add(f.id);
    f = folderById(f.parentId);
  }
  await setS('expanded', [...set]);
}

function docRow(d, { showPath = false, depth = 0 } = {}) {
  const st = STATUSES[d.status] || STATUSES.active;
  const path = showPath ? folderPath(d.folderId).join(' / ') : '';
  return `<a class="row doc ${state.current?.id === d.id ? 'active' : ''}" href="#/d/${d.id}" data-kind="doc" data-id="${d.id}" draggable="true" style="--depth:${depth}">
    <span class="fic doc-ic" style="--st:${st.color}" title="${st.label}">${icon('file')}<span class="dot" style="background:${st.color}"></span></span>
    <span class="label"><span class="name">${esc(nameOf(d))}</span>${path ? `<span class="path">${esc(path)}</span>` : ''}</span>
    <span class="count" title="Wörter">${fmt(d.words)}</span>
    <button class="more" data-act="more" title="Aktionen" aria-label="Aktionen für ${esc(nameOf(d))}">${icon('more')}</button>
  </a>`;
}

function folderBlock(f, depth) {
  const open = expanded().has(f.id);
  const n = countDocs(f.id);
  return `<div class="folder-block">
    <div class="row folder" data-kind="folder" data-id="${f.id}" draggable="true" style="--depth:${depth}" tabindex="0" aria-expanded="${open}">
      <span class="caret">${icon(open ? 'chevron-down' : 'chevron-right', 14)}</span>
      <span class="fic">${icon(open ? 'folder-open' : 'folder')}</span><span class="label"><span class="name">${esc(f.name)}</span></span>
      <span class="count badge" title="${n} Dokument${n === 1 ? '' : 'e'}">${n}</span>
      <button class="more" data-act="more" title="Aktionen" aria-label="Aktionen für Ordner ${esc(f.name)}">${icon('more')}</button>
    </div>
    ${open ? `<div class="children">${sortedFolders(f.id).map((c) => folderBlock(c, depth + 1)).join('')}${docsIn(f.id).map((d) => docRow(d, { depth: depth + 1 })).join('')}</div>` : ''}
  </div>`;
}

function renderLibrary() {
  const lib = app.querySelector('.library');
  if (!lib) return;
  app.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === S.view));
  app.querySelector('.sort').value = S.sort;
  app.querySelector('.status-filter').value = S.statusFilter;
  let html;
  if (S.view === 'list') {
    html = state.docs.filter(visibleDoc).sort(SORTS[S.sort].fn).map((d) => docRow(d, { showPath: true })).join('');
  } else {
    html = sortedFolders(null).map((f) => folderBlock(f, 0)).join('') + docsIn(null).map((d) => docRow(d)).join('');
  }
  const total = state.docs.filter(visibleDoc).length;
  lib.innerHTML = (html || `<p class="empty">${state.docs.length ? 'Keine Dokumente mit diesem Status.' : 'Noch nichts da. Leg oben ein Dokument oder einen Ordner an.'}</p>`)
    + `<div class="root-drop" data-kind="root">${fmt(total)} Dokument${total === 1 ? '' : 'e'}${S.view === 'tree' && state.folders.length ? ' · hierher ziehen = oberste Ebene' : ''}</div>`;
}
const scheduleLibrary = () => {
  clearTimeout(state.libTimer);
  state.libTimer = setTimeout(renderLibrary, 250);
};

function wireLibraryChrome() {
  const side = app.querySelector('.sidebar');
  side.querySelector('[data-act=new-doc]').onclick = () => newDoc(null);
  side.querySelector('[data-act=new-folder]').onclick = () => newFolder(null);
  side.querySelector('[data-act=close-sidebar]').onclick = () => (isNarrow() ? app.classList.remove('sidebar-open') : app.classList.add('sidebar-hidden'));
  side.querySelectorAll('[data-view]').forEach((b) => (b.onclick = async () => { await setS('view', b.dataset.view); renderLibrary(); }));
  side.querySelector('.sort').onchange = async (e) => { await setS('sort', e.target.value); renderLibrary(); };
  side.querySelector('.status-filter').onchange = async (e) => { await setS('statusFilter', e.target.value); renderLibrary(); };

  const lib = side.querySelector('.library');
  lib.onclick = async (e) => {
    const row = e.target.closest('.row');
    if (!row) return;
    const { kind, id } = row.dataset;
    if (e.target.closest('[data-act=more]')) {
      e.preventDefault();
      e.stopPropagation();
      const btn = e.target.closest('button');
      return kind === 'doc' ? docMenu(docById(id), btn) : folderMenu(folderById(id), btn);
    }
    if (kind === 'folder') {
      await setExpanded(id, !expanded().has(id));
      renderLibrary();
    }
  };
  lib.onkeydown = async (e) => {
    const row = e.target.closest('.row.folder');
    if (row && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      await setExpanded(row.dataset.id, !expanded().has(row.dataset.id));
      renderLibrary();
      lib.querySelector(`.row[data-id="${row.dataset.id}"]`)?.focus();
    }
  };
  lib.oncontextmenu = (e) => {
    const row = e.target.closest('.row');
    if (!row) return;
    e.preventDefault();
    const pos = { x: e.clientX, y: e.clientY };
    row.dataset.kind === 'doc' ? docMenu(docById(row.dataset.id), null, pos) : folderMenu(folderById(row.dataset.id), null, pos);
  };

  // Drag-and-drop: Dokumente und Ordner in Ordner (oder auf die oberste Ebene) verschieben
  let dragged = null;
  const clear = () => lib.querySelectorAll('.drop-into').forEach((el) => el.classList.remove('drop-into'));
  const target = (e) => e.target.closest('.row.folder, .root-drop') || (e.target === lib ? lib.querySelector('.root-drop') : null);
  lib.ondragstart = (e) => {
    const row = e.target.closest('.row');
    if (!row) return;
    dragged = { kind: row.dataset.kind, id: row.dataset.id };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', row.dataset.id);
    row.classList.add('dragging');
  };
  lib.ondragend = () => {
    lib.querySelectorAll('.dragging').forEach((el) => el.classList.remove('dragging'));
    clear();
    dragged = null;
  };
  lib.ondragover = (e) => {
    const t = target(e);
    if (!dragged || !t) return;
    if (dragged.kind === 'folder' && t.dataset.id && descendantFolderIds(dragged.id).includes(t.dataset.id)) return;
    e.preventDefault();
    clear();
    t.classList.add('drop-into');
  };
  lib.ondrop = async (e) => {
    const t = target(e);
    clear();
    if (!dragged || !t) return;
    e.preventDefault();
    const dest = t.dataset.kind === 'root' ? null : t.dataset.id;
    if (dragged.kind === 'doc') await moveDocTo(docById(dragged.id), dest);
    else await moveFolderTo(folderById(dragged.id), dest);
  };
}

// ---------- Aktionen: Dokumente ----------
function initialContent() {
  if (!S.docDefaults.startWithChapter) return null;
  return { type: 'doc', content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Kapitel 1' }] }, { type: 'paragraph' }] };
}
async function newDoc(folderId) {
  const d = await db.createDoc('', folderId);
  d.content = initialContent();
  d.text = d.content ? 'Kapitel 1' : '';
  d.words = countWords(d.text);
  d.chars = countChars(d.text);
  await db.saveDoc(d);
  state.docs.push(d);
  if (folderId) await expandTo(folderId);
  state.focusTitle = d.id;
  location.hash = `#/d/${d.id}`;
}
async function duplicateDoc(d, folderId = d.folderId) {
  await flushSave();
  const copy = { ...structuredClone(d), id: db.uid(), folderId: folderId || null, createdAt: Date.now() };
  if ((folderId ?? null) === (d.folderId ?? null)) copy.title = `${nameOf(d)} (Kopie)`;
  await db.saveDoc(copy);
  state.docs.push(copy);
  renderLibrary();
  return copy;
}
async function moveDocTo(d, folderId) {
  if ((d.folderId ?? null) === (folderId ?? null)) return;
  d.folderId = folderId || null;
  await db.saveDoc(d, { touch: false });
  if (folderId) await expandTo(folderId);
  renderLibrary();
  toast(`„${nameOf(d)}“ verschoben nach ${folderId ? folderPath(folderId).join(' / ') : 'oberste Ebene'}.`);
}
async function deleteDoc(d) {
  if (!(await confirmDialog(`Dokument „${nameOf(d)}“ löschen? Das kann nicht rückgängig gemacht werden.`))) return;
  await db.deleteDocs([d.id]);
  state.docs = state.docs.filter((x) => x.id !== d.id);
  if (state.current?.id === d.id) {
    state.current = null;
    state.dirty = false;
    location.hash = '';
  }
  renderLibrary();
  updateStats();
}
async function setStatus(d, status) {
  d.status = status;
  await db.saveDoc(d, { touch: false });
  if (state.current?.id === d.id) app.querySelector('.doc-status').value = status;
  renderLibrary();
}

function docMenu(d, anchor, pos) {
  showMenu(anchor, [
    { icon: 'file', label: 'Öffnen', action: () => (location.hash = `#/d/${d.id}`) },
    { icon: 'pencil', label: 'Umbenennen …', action: async () => {
      const t = await promptDialog('Dokument umbenennen', d.title);
      if (t == null) return;
      d.title = t;
      await db.saveDoc(d);
      if (state.current?.id === d.id) app.querySelector('.doc-title').value = t;
      renderLibrary();
    } },
    { icon: 'duplicate', label: 'Duplizieren', action: () => duplicateDoc(d) },
    { icon: 'copy', label: 'Kopieren nach …', action: async () => {
      const dest = await pickFolder(`„${nameOf(d)}“ kopieren nach`, sortedFolders);
      if (dest === undefined) return;
      await duplicateDoc(d, dest || null);
      toast('Kopie angelegt.');
    } },
    { icon: 'move', label: 'Verschieben nach …', action: async () => {
      const dest = await pickFolder(`„${nameOf(d)}“ verschieben nach`, sortedFolders);
      if (dest !== undefined) await moveDocTo(d, dest || null);
    } },
    '-',
    { heading: 'Status' },
    ...Object.entries(STATUSES).map(([k, s]) => ({ label: s.label, dot: s.color, checked: d.status === k, action: () => setStatus(d, k) })),
    '-',
    { icon: 'download', label: 'Exportieren …', action: () => exportMenu(d, anchor, pos) },
    { icon: 'trash', label: 'Löschen …', danger: true, action: () => deleteDoc(d) },
  ], pos);
}

// ---------- Aktionen: Ordner ----------
async function newFolder(parentId) {
  const name = await promptDialog(parentId ? 'Neuer Unterordner' : 'Neuer Ordner', '', { okLabel: 'Anlegen', placeholder: 'Name des Ordners' });
  if (!name) return;
  const f = await db.createFolder(name, parentId);
  state.folders.push(f);
  if (parentId) await expandTo(parentId);
  await setExpanded(f.id, true);
  renderLibrary();
}
async function copyFolderTree(f, parentId, rename) {
  await flushSave();
  const now = Date.now();
  const children = subFolders(f.id);
  const docs = state.docs.filter((x) => x.folderId === f.id);
  const clone = { ...f, id: db.uid(), parentId: parentId || null, name: rename ? `${f.name} (Kopie)` : f.name, createdAt: now };
  await db.saveFolder(clone);
  state.folders.push(clone);
  for (const d of docs) {
    const c = { ...structuredClone(d), id: db.uid(), folderId: clone.id, createdAt: now };
    await db.saveDoc(c);
    state.docs.push(c);
  }
  for (const sub of children) await copyFolderTree(sub, clone.id, false);
  return clone;
}
async function moveFolderTo(f, parentId) {
  if ((f.parentId ?? null) === (parentId ?? null) || f.id === parentId) return;
  if (parentId && descendantFolderIds(f.id).includes(parentId)) return toast('Ein Ordner kann nicht in sich selbst verschoben werden.');
  f.parentId = parentId || null;
  await db.saveFolder(f);
  if (parentId) await expandTo(parentId);
  renderLibrary();
}
async function deleteFolder(f) {
  const ids = descendantFolderIds(f.id);
  const docs = state.docs.filter((d) => ids.includes(d.folderId));
  const extra = docs.length || ids.length > 1
    ? ` Darin werden ${docs.length} Dokument${docs.length === 1 ? '' : 'e'}${ids.length > 1 ? ` und ${ids.length - 1} Unterordner` : ''} mitgelöscht.` : '';
  if (!(await confirmDialog(`Ordner „${f.name}“ löschen?${extra} Das kann nicht rückgängig gemacht werden.`))) return;
  await db.deleteDocs(docs.map((d) => d.id));
  await db.deleteFolders(ids);
  state.docs = state.docs.filter((d) => !ids.includes(d.folderId));
  state.folders = state.folders.filter((x) => !ids.includes(x.id));
  if (state.current && ids.includes(state.current.folderId)) {
    state.current = null;
    state.dirty = false;
    location.hash = '';
  }
  renderLibrary();
  updateStats();
}
function folderEntries(folderId) {
  const ids = descendantFolderIds(folderId);
  const base = folderPath(folderId).length - 1;
  return state.docs.filter((d) => ids.includes(d.folderId))
    .map((d) => ({ path: folderPath(d.folderId).slice(base).map(exp.safeName).join('/'), doc: d }));
}

function folderMenu(f, anchor, pos) {
  showMenu(anchor, [
    { icon: 'file-plus', label: 'Neues Dokument hier', action: () => newDoc(f.id) },
    { icon: 'folder-plus', label: 'Neuer Unterordner …', action: () => newFolder(f.id) },
    '-',
    { icon: 'pencil', label: 'Umbenennen …', action: async () => {
      const n = await promptDialog('Ordner umbenennen', f.name);
      if (!n) return;
      f.name = n;
      await db.saveFolder(f);
      renderLibrary();
    } },
    { icon: 'duplicate', label: 'Duplizieren', action: async () => { await copyFolderTree(f, f.parentId, true); renderLibrary(); } },
    { icon: 'copy', label: 'Kopieren nach …', action: async () => {
      const dest = await pickFolder(`Ordner „${f.name}“ kopieren nach`, sortedFolders);
      if (dest === undefined) return;
      await copyFolderTree(f, dest || null, (dest || null) === (f.parentId ?? null));
      if (dest) await expandTo(dest);
      renderLibrary();
      toast('Kopie angelegt.');
    } },
    { icon: 'move', label: 'Verschieben nach …', action: async () => {
      const dest = await pickFolder(`Ordner „${f.name}“ verschieben nach`, sortedFolders, new Set(descendantFolderIds(f.id)));
      if (dest !== undefined) await moveFolderTo(f, dest || null);
    } },
    '-',
    { icon: 'download', label: 'Als ZIP exportieren', action: async () => {
      await flushSave();
      exp.download(`${exp.safeName(f.name)}.zip`, exp.zipDocs(folderEntries(f.id)));
    } },
    { icon: 'trash', label: 'Löschen …', danger: true, action: () => deleteFolder(f) },
  ], pos);
}

// ======================================================================
// Suche mit Vorschlägen
// ======================================================================
function searchResults(q) {
  const needle = q.toLocaleLowerCase('de');
  if (!needle) return [];
  const out = [];
  for (const d of state.docs) {
    const title = nameOf(d).toLocaleLowerCase('de');
    if (title.includes(needle)) {
      out.push({ kind: 'doc', d, score: title.startsWith(needle) ? 0 : 1 });
      continue;
    }
    const text = d.text || '';
    const i = text.toLocaleLowerCase('de').indexOf(needle);
    if (i >= 0) {
      const start = Math.max(0, i - 30);
      out.push({ kind: 'text', d, score: 2, snippet: (start ? '…' : '') + text.slice(start, i + needle.length + 50).replace(/\s+/g, ' ') });
    }
  }
  for (const f of state.folders) {
    const n = f.name.toLocaleLowerCase('de');
    if (n.includes(needle)) out.push({ kind: 'folder', f, score: n.startsWith(needle) ? 0.5 : 1.5 });
  }
  return out.sort((a, b) => a.score - b.score || (b.d?.updatedAt || 0) - (a.d?.updatedAt || 0)).slice(0, 10);
}

function highlight(text, q) {
  const i = text.toLocaleLowerCase('de').indexOf(q.toLocaleLowerCase('de'));
  if (i < 0 || !q) return esc(text);
  return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
}

function wireSearch() {
  const box = app.querySelector('.search input');
  const list = app.querySelector('.search-results');
  let results = [];
  let active = 0;
  const mark = () => list.querySelectorAll('[data-i]').forEach((b) => b.classList.toggle('active', +b.dataset.i === active));
  const render = () => {
    const q = box.value.trim();
    results = searchResults(q);
    active = 0;
    if (!q) {
      list.hidden = true;
      return;
    }
    list.hidden = false;
    list.innerHTML = results.length ? results.map((r, i) => {
      if (r.kind === 'folder') return `<button role="option" data-i="${i}"><span class="r-title">${icon('folder', 14)} ${highlight(r.f.name, q)}</span><span class="r-sub">Ordner · ${countDocs(r.f.id)} Dokumente</span></button>`;
      const path = folderPath(r.d.folderId).join(' / ');
      return `<button role="option" data-i="${i}"><span class="r-title">${icon('file', 14)} ${highlight(nameOf(r.d), q)}</span>
        <span class="r-sub">${r.kind === 'text' ? highlight(r.snippet, q) : esc(path || 'Oberste Ebene')}</span></button>`;
    }).join('') + '<p class="hint">↑↓ auswählen · Enter öffnen · Tab vervollständigen</p>' : '<p class="empty">Nichts gefunden.</p>';
    mark();
  };
  const choose = async (r) => {
    const q = box.value.trim();
    box.value = '';
    list.hidden = true;
    box.blur();
    if (r.kind === 'folder') {
      await expandTo(r.f.id);
      if (S.view !== 'tree') await setS('view', 'tree');
      renderLibrary();
      if (isNarrow()) app.classList.add('sidebar-open');
      else app.classList.remove('sidebar-hidden');
      const row = app.querySelector(`.library .row[data-id="${r.f.id}"]`);
      row?.scrollIntoView({ block: 'center' });
      row?.classList.add('flash');
      return;
    }
    if (state.current?.id === r.d.id) {
      if (r.kind === 'text') openFind(q);
      return;
    }
    location.hash = `#/d/${r.d.id}`;
    if (r.kind === 'text') setTimeout(() => openFind(q), 150);
  };
  box.oninput = render;
  box.onfocus = render;
  box.onkeydown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(results.length - 1, active + 1); mark(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); mark(); }
    if (e.key === 'Enter' && results[active]) { e.preventDefault(); choose(results[active]); }
    if (e.key === 'Tab' && results[active] && !e.shiftKey && box.value) {
      // Autovervollständigung: Namen des markierten Vorschlags übernehmen
      const r = results[active];
      const name = r.kind === 'folder' ? r.f.name : nameOf(r.d);
      if (name.toLocaleLowerCase('de') !== box.value.toLocaleLowerCase('de')) { e.preventDefault(); box.value = name; render(); }
    }
    if (e.key === 'Escape') { box.value = ''; list.hidden = true; box.blur(); }
  };
  list.onpointerdown = (e) => {
    const b = e.target.closest('[data-i]');
    if (b) { e.preventDefault(); choose(results[+b.dataset.i]); }
  };
  box.onblur = () => setTimeout(() => (list.hidden = true), 150);
}

// ======================================================================
// Kopfleiste
// ======================================================================
function wireTopbar() {
  app.querySelector('.topbar').addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'theme') toggleTheme();
    if (act === 'settings') openSettings();
    if (act === 'themes') openThemes();
    if (act === 'feedback') openFeedback();
    if (act === 'sync') (!sync.connected ? openSettings('sync') : sync.status === 'auth' ? cloudLogin() : sync.run());
    if (act === 'sidebar') app.classList.toggle(isNarrow() ? 'sidebar-open' : 'sidebar-hidden');
  });
  wireSearch();
}

function updateNet() {
  const el = app.querySelector('.net');
  if (!el) return;
  el.className = `net ${navigator.onLine ? 'online' : 'offline'}`;
  el.textContent = navigator.onLine ? 'Online' : 'Offline';
}
addEventListener('online', () => { updateNet(); sync.request(1000); flushFeedback(); });
addEventListener('offline', updateNet);

// ======================================================================
// Editor
// ======================================================================
function wireToolbar() {
  // Knöpfe nehmen dem Editor nicht den Fokus weg (Cursor bleibt, wo er war)
  app.querySelector('.toolbar').addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) e.preventDefault();
  });
  app.querySelector('.toolbar').onclick = async (e) => {
    const btn = e.target.closest('[data-cmd]');
    if (!btn) return;
    const cmd = btn.dataset.cmd;
    const ed = state.editor;
    const chain = () => ed.chain().focus();
    switch (cmd) {
      case 'bold': return ed && chain().toggleBold().run();
      case 'italic': return ed && chain().toggleItalic().run();
      case 'underline': return ed && chain().toggleUnderline().run();
      case 'strike': return ed && chain().toggleStrike().run();
      case 'h1': return ed && chain().toggleHeading({ level: 1 }).run();
      case 'h2': return ed && chain().toggleHeading({ level: 2 }).run();
      case 'h3': return ed && chain().toggleHeading({ level: 3 }).run();
      case 'quote': return ed && chain().toggleBlockquote().run();
      case 'bullet': return ed && chain().toggleBulletList().run();
      case 'hr': return ed && chain().setHorizontalRule().run();
      case 'page-break': return ed && chain().setPageBreak().run();
      case 'align': return ed && chain().setTextAlign(btn.dataset.align).run();
      case 'undo': return ed && chain().undo().run();
      case 'redo': return ed && chain().redo().run();
      case 'chapter': return insertChapter();
      case 'find': return openFind();
      case 'zoom-in': return zoomBy(10);
      case 'zoom-out': return zoomBy(-10);
      case 'zoom-reset': return multiView() ? setMultiZoom(null) : setZoom(100);
      case 'page': return state.current && showMenu(btn, Object.entries(PAGE_MODES).map(([pageMode, label]) => ({
        label, checked: pageModeOf(docFormat(state.current)) === pageMode, action: () => setDocFormat({ pageMode }),
      })));
      case 'format': return openFormat();
      case 'scribble': await setS('scribble', !S.scribble); return applyDocFormat();
      case 'outline': return setPanel(S.panel === 'outline' && panelOpen() ? null : 'outline');
      case 'notes': return setPanel(S.panel === 'notes' && panelOpen() ? null : 'notes');
      case 'export': return state.current && exportMenu(state.current, btn);
      case 'focus': return setFocusMode(true);
    }
  };
}

// Ausrichtung am Cursor in der Werkzeugleiste zeigen (auch, wenn sie vom Theme kommt)
function markAlign() {
  const ed = state.editor;
  if (!ed) return;
  const { $from } = ed.state.selection;
  const el = $from.parent.isTextblock ? ed.view.nodeDOM($from.before()) : null;
  const align = el ? getComputedStyle(el).textAlign.replace('start', 'left') : null;
  app.querySelectorAll('[data-align]').forEach((b) => {
    b.classList.toggle('on', b.dataset.align === align);
    b.setAttribute('aria-pressed', b.dataset.align === align);
  });
}

function insertChapter() {
  const ed = state.editor;
  if (!ed) return;
  let n = 0;
  ed.state.doc.forEach((node) => { if (node.type.name === 'heading' && node.attrs.level === 1) n++; });
  ed.chain().focus().insertContent([
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: `Kapitel ${n + 1}` }] },
    { type: 'paragraph' },
  ]).run();
}

const multiView = () => app.classList.contains('multi') && !isNarrow();
const zoomBy = (step) => (multiView() ? setMultiZoom(Math.max(25, Math.min(200, state.zoom + step))) : setZoom(state.zoom + step));
async function setMultiZoom(z) {
  await setS('multiZoom', z);
  applyDocFormat();
}
async function setZoom(z) {
  await setS('zoom', Math.max(50, Math.min(200, z)));
  applyDocFormat();
}

async function setDocFormat(patch) {
  const d = state.current;
  if (!d) return;
  d.format = { ...(d.format || {}), ...patch };
  await db.saveDoc(d, { touch: false });
  applyDocFormat();
}

const MIN_SIZE = 6; // px
function formatFields(f, prefix = '') {
  return `
    <label>Schrift <select name="${prefix}font">${Object.entries(FONTS).map(([k, x]) => `<option value="${k}" ${f.font === k ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label>
    <label>Schriftgröße <span><input type="number" name="${prefix}size" min="${MIN_SIZE}" max="40" value="${f.size}"> px</span></label>
    <label>Zeilenabstand <select name="${prefix}lineHeight">${[1, 1.1, 1.2, 1.3, 1.5, 1.7, 2].map((v) => `<option value="${v}" ${+f.lineHeight === v ? 'selected' : ''}>${v.toLocaleString('de-DE', { minimumFractionDigits: 1 })}</option>`).join('')}</select></label>
    <label>Ansicht <select name="${prefix}pageMode">${Object.entries(PAGE_MODES).map(([k, l]) => `<option value="${k}" ${pageModeOf(f) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="chk"><input type="checkbox" name="${prefix}indent" ${f.indent ? 'checked' : ''}> Erste Zeile im Absatz einrücken (Buchsatz)</label>`;
}
const readFormat = (form, prefix = '') => ({
  font: form[`${prefix}font`].value,
  size: Math.max(MIN_SIZE, Math.min(40, +form[`${prefix}size`].value || 20)),
  lineHeight: +form[`${prefix}lineHeight`].value,
  pageMode: form[`${prefix}pageMode`].value,
  indent: form[`${prefix}indent`].checked,
});

function openFormat() {
  const d = state.current;
  if (!d) return;
  customDialog(`
    <form method="dialog" class="format-form">
      <h2>Format: ${esc(nameOf(d))}</h2>
      <p class="muted">${d.format ? 'Dieses Dokument hat ein eigenes Format.' : 'Dieses Dokument nutzt den Standard.'}</p>
      ${formatFields(docFormat(d))}
      <div class="dlg-actions wrap">
        <button value="reset" title="Eigenes Format entfernen und den Standard nutzen">Standard verwenden</button>
        <button value="default" title="Dieses Format für alle Dokumente ohne eigenes Format übernehmen">Als Standard festlegen</button>
        <button value="ok" class="primary">Fertig</button>
      </div>
    </form>`, (dlg) => {
    const form = dlg.querySelector('form');
    form.onchange = () => setDocFormat(readFormat(form));
    dlg.addEventListener('close', async () => {
      if (dlg.returnValue === 'reset') {
        d.format = null;
        await db.saveDoc(d, { touch: false });
        applyDocFormat();
      }
      if (dlg.returnValue === 'default') {
        await setS('docDefaults', { ...S.docDefaults, ...readFormat(form) });
        d.format = null;
        await db.saveDoc(d, { touch: false });
        applyDocFormat();
        toast('Als Standard für Dokumente gespeichert.');
      }
    });
  });
}

function destroyEditor() {
  state.editor?.destroy();
  state.editor = null;
}

async function openDoc(id) {
  const d = docById(id);
  if (!d) {
    location.hash = '';
    return;
  }
  if (state.current?.id === id && state.editor) return;
  await flushSave();
  destroyEditor();
  state.current = d;
  app.classList.remove('no-doc');
  app.querySelector('.doc-title').value = d.title || '';
  app.querySelector('.doc-status').value = d.status || 'active';
  app.querySelector('.notes').value = d.notes || '';
  document.title = `${nameOf(d)} – Schreibstube`;
  applyDocFormat();
  spellState.langs = docLangs(d);
  updateLangButton();
  await expandTo(d.folderId);

  const ed = new Editor({
    element: app.querySelector('.editor'),
    extensions: [...baseExtensions(), Placeholder.configure({ placeholder: 'Es war einmal …' }), Search, Spellcheck, CleanClipboard],
    enableCoreExtensions: { clipboardTextSerializer: false }, // übernimmt CleanClipboard
    content: d.content || '',
    editorProps: { attributes: { spellcheck: 'false', lang: htmlLang(spellState.langs[0] || 'de'), 'aria-label': 'Text' } },
    onUpdate: ({ editor }) => {
      d.content = editor.getJSON();
      d.text = editor.getText({ blockSeparator: '\n' });
      const before = d.words || 0;
      d.words = countWords(d.text);
      d.chars = countChars(d.text);
      addWords(d.words - before);
      state.dirty = true;
      scheduleSave();
      updateStats();
      scheduleOutline();
    },
    onSelectionUpdate: ({ editor }) => {
      updateStats();
      markOutline();
      clearTimeout(state.posTimer);
      state.posTimer = setTimeout(() => {
        if (state.current !== d) return;
        d.lastPos = editor.state.selection.from;
        if (!state.dirty) db.saveDoc(d, { touch: false, rev: false }); // nur Cursorposition, gerätebezogen
      }, 800);
    },
  });
  state.editor = ed;
  ed.storage.search.onChange = updateFindCount;
  ed.on('transaction', markAlign);
  markAlign();
  if (d.text == null) {
    d.text = ed.getText({ blockSeparator: '\n' });
    d.chars = countChars(d.text);
  }

  // Zum letzten Bearbeitungspunkt springen
  const pos = S.resumePosition && d.lastPos ? Math.min(d.lastPos, ed.state.doc.content.size) : null;
  if (state.focusTitle === d.id) {
    state.focusTitle = null;
    app.querySelector('.doc-title').focus();
  }
  requestAnimationFrame(() => {
    if (ed.isDestroyed) return;
    if (document.activeElement?.classList.contains('doc-title')) return;
    if (pos) {
      ed.commands.focus(pos, { scrollIntoView: false });
      const { node } = ed.view.domAtPos(pos);
      (node.nodeType === 1 ? node : node.parentElement)?.scrollIntoView({ block: 'center' });
    } else {
      app.querySelector('.scroller').scrollTop = 0;
    }
  });

  const findbar = app.querySelector('.findbar');
  if (!findbar.hidden && findbar.querySelector('.find-input').value) applyFind();
  renderLibrary();
  renderOutline();
  updateStats();
  if (isNarrow()) app.classList.remove('sidebar-open');
}

function scheduleSave() {
  setSaveState('Speichert …');
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(flushSave, 600);
}
async function flushSave() {
  clearTimeout(state.saveTimer);
  state.saveTimer = null;
  const d = state.current;
  if (!d || !state.dirty) return;
  state.dirty = false;
  if (state.editor) d.lastPos = state.editor.state.selection.from;
  await db.saveDoc(d);
  setSaveState('Gespeichert');
  const row = app.querySelector(`.library .row[data-id="${d.id}"] .count`);
  if (row) row.textContent = fmt(d.words);
  if (S.sort === 'updated') scheduleLibrary();
}
function setSaveState(t) {
  const el = app.querySelector('[data-stat=save]');
  if (el) el.textContent = t;
}
addEventListener('pagehide', flushSave);
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flushSave());

function wireDocHead() {
  const title = app.querySelector('.doc-title');
  title.oninput = () => {
    if (!state.current) return;
    state.current.title = title.value;
    state.dirty = true;
    scheduleSave();
    const name = app.querySelector(`.library .row[data-id="${state.current.id}"] .name`);
    if (name) name.textContent = nameOf(state.current);
    document.title = `${nameOf(state.current)} – Schreibstube`;
  };
  title.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      state.editor?.commands.focus('start');
    }
  };
  app.querySelector('.doc-status').onchange = (e) => state.current && setStatus(state.current, e.target.value);
  const spellBtn = app.querySelector('.spell-btn');
  spellBtn.onmousedown = (e) => e.preventDefault(); // Cursor bleibt im Text
  spellBtn.onclick = () => setSpell(!S.spell);
  const langBtn = app.querySelector('.lang-btn');
  langBtn.onclick = () => {
    const d = state.current;
    if (!d) return;
    const cur = docLangs(d);
    showMenu(langBtn, [
      { heading: 'Sprachen dieses Dokuments' },
      ...Object.entries(LANGUAGES).map(([code, l]) => ({
        label: l.label, checked: cur.includes(code),
        action: () => setDocLangs(d, cur.includes(code) ? cur.filter((x) => x !== code) : [...cur, code].slice(-3)),
      })),
      '-',
      { label: `Standard verwenden (${langLabel(S.spellLangs)})`, checked: !d.langs?.length, action: () => setDocLangs(d, null) },
    ]);
  };
}

function updateLangButton() {
  const btn = app.querySelector('.lang-btn');
  if (!btn) return;
  const langs = docLangs(state.current);
  btn.innerHTML = `${icon('languages', 14)} ${esc(langLabel(langs) || '–')}`;
  btn.classList.toggle('off', !S.spell);
  const spell = app.querySelector('.spell-btn');
  spell.classList.toggle('on', S.spell);
  spell.setAttribute('aria-pressed', S.spell);
  spell.title = `Rechtschreibprüfung ist ${S.spell ? 'an – ausschalten' : 'aus – einschalten'}`;
}

async function setSpell(on) {
  await setS('spell', on);
  spellState.enabled = on;
  updateLangButton();
  state.editor?.commands.refreshSpellcheck();
}

async function setDocLangs(d, langs) {
  d.langs = langs && langs.length ? langs : null;
  await db.saveDoc(d, { touch: false });
  applySpellLangs();
}

function applySpellLangs() {
  spellState.langs = docLangs(state.current);
  updateLangButton();
  if (state.editor) {
    state.editor.view.dom.setAttribute('lang', htmlLang(spellState.langs[0] || 'de'));
    state.editor.commands.refreshSpellcheck();
  }
}

// ---------- Statistik ----------
const totalWords = () => state.docs.reduce((s, d) => s + (d.words || 0), 0);
function updateStats() {
  const set = (k, v) => { const el = app.querySelector(`[data-stat=${k}]`); if (el) el.textContent = v; };
  const d = state.current;
  if (d) {
    set('count', `${fmt(d.words)} ${d.words === 1 ? 'Wort' : 'Wörter'} · ${fmt(d.chars ?? countChars(d.text || ''))} Zeichen`);
    const sel = state.editor?.state.selection;
    if (sel && !sel.empty) {
      const t = state.editor.state.doc.textBetween(sel.from, sel.to, '\n', ' ');
      set('selection', `Auswahl: ${fmt(countWords(t))} Wörter · ${fmt(countChars(t))} Zeichen`);
    } else set('selection', '');
    const mins = Math.max(1, Math.round((d.words || 0) / 230));
    set('reading', S.showReadingTime && d.words ? `≈ ${mins} Min. Lesezeit` : '');
  } else {
    set('count', `${fmt(state.docs.length)} Dokumente`);
    set('pages', '');
    set('selection', '');
    set('reading', '');
  }
  const today = Math.max(0, totalWords() - state.baseline);
  set('today', `Heute ${fmt(today)}`);
  const goal = S.dailyGoal || 0;
  const fill = app.querySelector('.goal .fill');
  if (fill) {
    fill.style.width = `${goal ? Math.min(100, (today / goal) * 100) : 0}%`;
    fill.parentElement.classList.toggle('done', goal > 0 && today >= goal);
  }
}
function wireStatusbar() {
  const g = app.querySelector('.goal-input');
  g.value = S.dailyGoal;
  g.onchange = async () => {
    await setS('dailyGoal', Math.max(0, parseInt(g.value, 10) || 0));
    updateStats();
  };
}

// ---------- Gliederung (Outline) & Notizen ----------
const panelOpen = () => app.classList.contains('panel-open');
async function setPanel(which, persist = true) {
  app.classList.toggle('panel-open', !!which);
  app.querySelectorAll('[data-panel]').forEach((b) => b.classList.toggle('on', b.dataset.panel === which));
  app.querySelector('[data-cmd=outline]')?.classList.toggle('on', which === 'outline');
  app.querySelector('[data-cmd=notes]')?.classList.toggle('on', which === 'notes');
  app.dataset.panel = which || '';
  if (persist) await setS('panel', which);
  if (which === 'notes' && persist) app.querySelector('.notes').focus();
}
function wirePanel() {
  app.querySelector('.panel-tabs').onclick = (e) => {
    const p = e.target.closest('[data-panel]')?.dataset.panel;
    if (p) setPanel(p === 'close' ? null : p);
  };
  const notes = app.querySelector('.notes');
  notes.oninput = () => {
    if (!state.current) return;
    state.current.notes = notes.value;
    state.dirty = true;
    scheduleSave();
  };
  app.querySelector('.outline-body').onclick = (e) => {
    const item = e.target.closest('[data-pos]');
    if (!item || !state.editor) return;
    const pos = +item.dataset.pos;
    state.editor.chain().focus().setTextSelection(pos + 1).run();
    state.editor.view.nodeDOM(pos)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    if (isNarrow()) setPanel(null);
  };
}

function headings() {
  const ed = state.editor;
  if (!ed) return [];
  const list = [];
  let current = null;
  ed.state.doc.forEach((node, pos) => {
    if (node.type.name === 'heading') {
      current = { pos, level: node.attrs.level, text: node.textContent || 'Ohne Titel', words: 0 };
      list.push(current);
    } else if (current) {
      current.words += countWords(node.textContent);
    }
  });
  // Wörter eines Kapitels = eigener Text + alle Unterabschnitte
  list.forEach((h, i) => {
    h.total = h.words;
    for (let j = i + 1; j < list.length && list[j].level > h.level; j++) h.total += list[j].words;
  });
  return list;
}
function renderOutline() {
  const body = app.querySelector('.outline-body');
  if (!body) return;
  const hs = headings();
  body.innerHTML = hs.length
    ? `<ul class="outline">${hs.map((h) => `<li><button data-pos="${h.pos}" class="lv${h.level}"><span>${esc(h.text)}</span><span class="count">${fmt(h.total)}</span></button></li>`).join('')}</ul>`
    : '<p class="empty">Noch keine Überschriften. Mit „Kapitel“ oder H1–H3 legst du Kapitel und Abschnitte an, die hier erscheinen.</p>';
  markOutline();
}
function scheduleOutline() {
  clearTimeout(state.outlineTimer);
  state.outlineTimer = setTimeout(renderOutline, 300);
}
function markOutline() {
  const ed = state.editor;
  if (!ed) return;
  const from = ed.state.selection.from;
  let active = null;
  app.querySelectorAll('.outline [data-pos]').forEach((b) => {
    if (+b.dataset.pos < from) active = b;
    b.classList.remove('active');
  });
  active?.classList.add('active');
}

// ---------- Finden & Ersetzen ----------
function openFind(q) {
  const bar = app.querySelector('.findbar');
  const input = bar.querySelector('.find-input');
  bar.hidden = false;
  const sel = state.editor?.state.selection;
  if (q != null) input.value = q;
  else if (sel && !sel.empty) input.value = state.editor.state.doc.textBetween(sel.from, sel.to, ' ').slice(0, 100);
  input.focus();
  input.select();
  applyFind();
  if (q) state.editor?.commands.findNext();
}
function applyFind() {
  const bar = app.querySelector('.findbar');
  state.editor?.commands.setSearch({
    query: bar.querySelector('.find-input').value,
    caseSensitive: bar.querySelector('[data-find=case]').checked,
    wholeWord: bar.querySelector('[data-find=word]').checked,
  });
}
function updateFindCount(s) {
  const el = app.querySelector('.find-count');
  if (el) el.textContent = s.query ? `${s.matches.length ? s.current + 1 : 0}/${s.matches.length}` : '0/0';
}
function closeFind() {
  app.querySelector('.findbar').hidden = true;
  state.editor?.commands.clearSearch();
  state.editor?.commands.focus();
}
function wireFindbar() {
  const bar = app.querySelector('.findbar');
  const input = bar.querySelector('.find-input');
  const repl = bar.querySelector('.replace-input');
  input.oninput = applyFind;
  bar.querySelectorAll('input[type=checkbox]').forEach((c) => (c.onchange = applyFind));
  input.onkeydown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); e.shiftKey ? state.editor?.commands.findPrev() : state.editor?.commands.findNext(); }
    if (e.key === 'Escape') closeFind();
  };
  repl.onkeydown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); state.editor?.commands.replaceCurrent(repl.value); }
    if (e.key === 'Escape') closeFind();
  };
  bar.onclick = (e) => {
    const a = e.target.closest('button[data-find]')?.dataset.find;
    const ed = state.editor;
    if (!a || !ed) return;
    if (a === 'next') ed.commands.findNext();
    if (a === 'prev') ed.commands.findPrev();
    if (a === 'replace') ed.commands.replaceCurrent(repl.value);
    if (a === 'replace-all') {
      const n = (bar.querySelector('.find-count').textContent.split('/')[1]) || '0';
      if (ed.commands.replaceAll(repl.value)) toast(`${n} Treffer ersetzt.`);
    }
    if (a === 'close') closeFind();
  };
}

// ---------- Rechtschreibung: Kontextmenü ----------
document.addEventListener('contextmenu', async (e) => {
  const el = e.target.closest?.('.editor .misspelled');
  if (!el || !state.editor) return;
  e.preventDefault();
  const word = el.dataset.word || el.textContent;
  const view = state.editor.view;
  const from = view.posAtDOM(el, 0);
  const to = from + el.textContent.length;
  const pos = { x: e.clientX, y: e.clientY };
  const base = ['-', { label: `„${word}“ zum Wörterbuch hinzufügen`, action: () => addCustomWord(word), icon: 'notes' }];
  showMenu(null, [{ heading: 'Vorschläge werden geladen …' }, ...base], pos);
  let list = [];
  try { list = await suggest(word); } catch { /* ignorieren */ }
  showMenu(null, [
    ...(list.length ? list.map((s) => ({ label: s, action: () => state.editor.chain().focus().insertContentAt({ from, to }, s).run() })) : [{ heading: 'Keine Vorschläge' }]),
    ...base,
  ], pos);
});
async function addCustomWord(word) {
  if (!S.customWords.includes(word)) await setS('customWords', [...S.customWords, word].sort((a, b) => a.localeCompare(b, 'de')));
  spellState.custom = new Set(S.customWords);
  state.editor?.commands.refreshSpellcheck();
  toast(`„${word}“ steht jetzt in deinem Wörterbuch.`);
}

// ---------- Fokus-Modus ----------
function setFocusMode(on) {
  app.classList.toggle('focus', on);
  if (on) {
    document.documentElement.requestFullscreen?.().catch(() => {});
    state.editor?.commands.focus();
  } else if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
}
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) app.classList.remove('focus');
});

// ---------- Export ----------
function exportMenu(d, anchor, pos) {
  const go = async (kind) => {
    await flushSave();
    const f = docFormat(d);
    exp.exportDoc(d, kind, { fontCss: FONTS[f.font]?.css, size: Math.round(f.size * 6) / 10, lineHeight: f.lineHeight, indent: f.indent });
  };
  showMenu(anchor, [
    { heading: `„${nameOf(d)}“ exportieren` },
    { label: 'PDF (Drucken → Als PDF sichern)', action: () => go('pdf') },
    { label: 'HTML (.html)', action: () => go('html') },
    { label: 'Markdown (.md)', action: () => go('md') },
    { label: 'Nur Text (.txt)', action: () => go('txt') },
  ], pos);
}

async function fullDump() {
  await flushSave();
  const data = await db.dumpAll();
  const entries = state.docs.map((d) => ({ path: folderPath(d.folderId).map(exp.safeName).join('/'), doc: d }));
  const stamp = new Date().toLocaleDateString('sv');
  exp.download(`Schreibstube-Sicherung-${stamp}.zip`, exp.zipDocs(entries, {
    'sicherung.json': JSON.stringify(data),
    'LIESMICH.txt': 'Komplett-Sicherung der Schreibstube.\n\nZum Wiederherstellen: Einstellungen > Daten > Sicherung wiederherstellen, und diese ZIP-Datei wählen.\nIn den Ordnern Markdown, HTML und Text liegen alle Dokumente zusätzlich zum Lesen.\n',
  }));
}

// ======================================================================
// Einstellungen
// ======================================================================
function toHex(c) {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.fillStyle = c.trim();
  return ctx.fillStyle;
}
function openSettings(section) {
  customDialog(`
    <form method="dialog" class="settings">
      <h2>Einstellungen</h2>
      <fieldset><legend>Darstellung</legend>
        <label>Modus <select name="theme">
          <option value="auto" ${S.theme === 'auto' ? 'selected' : ''}>Automatisch (wie System)</option>
          <option value="light" ${S.theme === 'light' ? 'selected' : ''}>Hell</option>
          <option value="dark" ${S.theme === 'dark' ? 'selected' : ''}>Dunkel</option></select></label>
        <label>Theme <span class="row-btns"><strong data-s="theme-name">${esc(lookName())}</strong>
          <button type="button" class="small" data-s="themes">${icon('palette')} Ändern …</button></span></label>
      </fieldset>
      <fieldset><legend>Standard für Dokumente</legend>
        ${formatFields(S.docDefaults, 'd_')}
        <label class="chk"><input type="checkbox" name="startWithChapter" ${S.docDefaults.startWithChapter ? 'checked' : ''}> Neue Dokumente beginnen mit „Kapitel 1“</label>
      </fieldset>
      <fieldset><legend>Schreiben</legend>
        <label>Tagesziel <span><input type="number" name="dailyGoal" min="0" step="50" value="${S.dailyGoal}"> Wörter</span></label>
        <label class="chk"><input type="checkbox" name="showReadingTime" ${S.showReadingTime ? 'checked' : ''}> Lesezeit anzeigen</label>
        <label class="chk"><input type="checkbox" name="resumePosition" ${S.resumePosition ? 'checked' : ''}> Beim Öffnen zur letzten Stelle springen</label>
      </fieldset>
      <fieldset><legend>Rechtschreibprüfung</legend>
        <label class="chk"><input type="checkbox" name="spell" ${S.spell ? 'checked' : ''}> Rechtschreibprüfung an</label>
        <label>Standardsprache <select name="lang1">${Object.entries(LANGUAGES).map(([c, l]) => `<option value="${c}" ${S.spellLangs[0] === c ? 'selected' : ''}>${l.label}</option>`).join('')}</select></label>
        <label>Zusätzliche Sprache <select name="lang2"><option value="">keine</option>${Object.entries(LANGUAGES).map(([c, l]) => `<option value="${c}" ${S.spellLangs[1] === c ? 'selected' : ''}>${l.label}</option>`).join('')}</select></label>
        <p class="muted">Gilt für alle Dokumente ohne eigene Sprache. Pro Dokument stellst du die Sprachen über den Sprach-Knopf neben dem Titel ein. Ein Wörterbuch wird beim ersten Gebrauch geladen und steht danach offline bereit.</p>
        <label class="stack">Eigenes Wörterbuch (ein Wort pro Zeile)
          <textarea name="customWords" rows="5" spellcheck="false">${esc(S.customWords.join('\n'))}</textarea></label>
        <p class="muted">Tipp: Rechtsklick auf ein unterstrichenes Wort zeigt Vorschläge und „Zum Wörterbuch hinzufügen“.</p>
      </fieldset>
      <fieldset id="sync-settings"><legend>Synchronisierung</legend>
        <div class="sync-box"></div>
      </fieldset>
      <fieldset><legend>Daten</legend>
        <p class="muted">Alles liegt nur auf diesem Gerät. Mach ab und zu eine Sicherung. <span data-s="usage"></span></p>
        <div class="row-btns">
          <button type="button" class="small" data-s="dump">Komplett-Sicherung herunterladen (ZIP)</button>
          <label class="small file-btn">Sicherung wiederherstellen … <input type="file" accept=".zip,.json,application/zip,application/json" data-s="restore" hidden></label>
        </div>
        <p class="muted"><a href="datenschutz.html" target="_blank" rel="noopener">Datenschutzerklärung</a></p>
      </fieldset>
      <div class="dlg-actions"><button class="primary" value="ok">Fertig</button></div>
    </form>`, (dlg) => {
    const form = dlg.querySelector('form');
    renderSyncBox(dlg.querySelector('.sync-box'));
    if (section === 'sync') setTimeout(() => dlg.querySelector('#sync-settings')?.scrollIntoView({ block: 'start' }));
    navigator.storage?.estimate?.().then((e) => {
      const el = dlg.querySelector('[data-s=usage]');
      if (el && e.usage != null) el.textContent = `Belegt: ${(e.usage / 1048576).toFixed(1).replace('.', ',')} MB.`;
    });
    const onChange = async (e) => {
      const n = e.target.name;
      if (n === 'theme') { await setS('theme', form.theme.value); applyLook(); }
      if (n?.startsWith('d_') || n === 'startWithChapter') {
        await setS('docDefaults', { ...readFormat(form, 'd_'), startWithChapter: form.startWithChapter.checked });
        applyDocFormat();
      }
      if (n === 'dailyGoal') { await setS('dailyGoal', Math.max(0, +form.dailyGoal.value || 0)); app.querySelector('.goal-input').value = S.dailyGoal; updateStats(); }
      if (n === 'showReadingTime' || n === 'resumePosition') { await setS(n, form[n].checked); updateStats(); }
      if (n === 'spell') await setSpell(form.spell.checked);
      if (n === 'lang1' || n === 'lang2') {
        await setS('spellLangs', [...new Set([form.lang1.value, form.lang2.value].filter(Boolean))]);
        applySpellLangs();
      }
      if (n === 'customWords' && e.type === 'change') {
        await setS('customWords', [...new Set(form.customWords.value.split('\n').map((w) => w.trim()).filter(Boolean))]);
        spellState.custom = new Set(S.customWords);
        state.editor?.commands.refreshSpellcheck();
      }
    };
    form.addEventListener('input', onChange);
    form.addEventListener('change', onChange);
    dlg.querySelector('[data-s=themes]').onclick = () => openThemes(() => {
      dlg.querySelector('[data-s=theme-name]').textContent = lookName();
      form.theme.value = S.theme;
    });
    dlg.querySelector('[data-s=dump]').onclick = fullDump;
    dlg.querySelector('[data-s=restore]').addEventListener('change', async (e) => {
      e.stopPropagation();
      const file = e.target.files[0];
      if (!file) return;
      try {
        const data = await exp.readBackupFile(file);
        const replace = await confirmDialog(
          `Sicherung vom ${new Date(data.exportedAt).toLocaleString('de-DE')} mit ${data.docs.length} Dokumenten. Sollen die aktuellen Daten dabei ersetzt werden? „Abbrechen“ fügt die Sicherung stattdessen hinzu.`,
          'Ersetzen');
        await flushSave();
        await db.restoreAll(data, { replace });
        toast('Sicherung wiederhergestellt.');
        dlg.close();
        location.hash = '';
        await boot();
      } catch (err) {
        toast(`Wiederherstellen fehlgeschlagen: ${err.message}`, 6000);
      }
    });
  });
}

// ======================================================================
// Themes
// ======================================================================
const lookName = () => `${currentTheme().name}, ${currentPalette().name}`;

/** Vorschau eines Themes in den gewählten Farben */
function themePreview(t, p) {
  const half = (c) => `<div class="half" style="background:${c.bg};--pv-moon:${c.accent2};--pv-wood:${c.accent}66">
    <div class="sheet" style="background:${c.paper}">
      <div class="line" style="background:${c.accent};width:55%"></div>
      <div class="line" style="background:${c.text};width:90%"></div>
      <div class="line" style="background:${c.text};width:75%"></div>
      <div class="line" style="background:${c.accent2};width:30%"></div>
    </div></div>`;
  return `<div class="pv pv-${t.style?.look === 'stille' ? 'stille' : 'mond'}">${half(p.light)}${half(p.dark)}</div>`;
}

const cardName = (x, tag) => `<span class="name"><span>${esc(x.name)}</span>${tag && `<span class="tag">${tag}</span>`}</span>`;
const themeCard = (t, on) => `<button type="button" class="theme-card ${on ? 'sel' : ''}" data-id="${t.id}" aria-pressed="${on}" title="${esc(t.name)}">
  ${themePreview(t, currentPalette())}${cardName(t, t.builtin ? (t.edited ? 'Angepasst' : '') : 'Eigenes')}</button>`;

function paletteCard(p, on) {
  const half = (c) => `<span class="half" style="background:${c.bg}">${[c.text, c.accent, c.accent2].map((x) => `<i style="background:${x}"></i>`).join('')}</span>`;
  return `<button type="button" class="theme-card palette-card ${on ? 'sel' : ''}" data-id="${p.id}" aria-pressed="${on}" title="${esc(p.name)}">
    <span class="pv">${half(p.light)}${half(p.dark)}</span>${cardName(p, p.builtin ? '' : 'Eigene')}</button>`;
}

function openThemes(onDone) {
  customDialog(`<form method="dialog" class="themes">
      <h2>Aussehen</h2>
      <div class="seg" role="group" aria-label="Modus">
        <button type="button" data-mode="auto">Automatisch</button>
        <button type="button" data-mode="light">${icon('sun')} Hell</button>
        <button type="button" data-mode="dark">${icon('moon')} Dunkel</button>
      </div>
      <section class="pick-theme">
        <h3>Theme <span class="muted">Form und Bilder</span></h3>
        <div class="theme-grid"></div>
        <details><summary>Schriften, Ecken und Papier anpassen</summary><div class="theme-edit"></div>
          <div class="row-btns">
            <button type="button" class="small" data-t="copy">${icon('duplicate')} Als eigenes Theme speichern</button>
            <button type="button" class="small" data-t="reset">${icon('reset')} Zurücksetzen</button>
            <button type="button" class="small danger" data-t="delete">${icon('trash')} Löschen</button>
          </div></details>
      </section>
      <section class="pick-palette">
        <h3>Farben <span class="muted">passen zu jedem Theme</span></h3>
        <div class="theme-grid"></div>
        <details><summary>Farben anpassen</summary><div class="theme-edit"></div>
          <div class="row-btns">
            <button type="button" class="small" data-p="copy">${icon('duplicate')} Als eigene Farben speichern</button>
            <button type="button" class="small danger" data-p="delete">${icon('trash')} Löschen</button>
          </div></details>
      </section>
      <div class="dlg-actions"><button class="primary" value="ok">Fertig</button></div>
    </form>`, (dlg) => {
    const part = (cls) => {
      const root = dlg.querySelector(cls);
      return { root, grid: root.querySelector('.theme-grid'), edit: root.querySelector('.theme-edit') };
    };
    const theme = part('.pick-theme');
    const palette = part('.pick-palette');
    const nameField = (x) => `<label>Name <input name="name" value="${esc(x.name)}" maxlength="60"></label>`;

    const renderCards = () => {
      const t = currentTheme(), p = currentPalette();
      dlg.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === S.theme));
      theme.grid.innerHTML = themes.allThemes(S.customThemes, S.themeEdits).map((x) => themeCard(x, x.id === t.id)).join('');
      palette.grid.innerHTML = palettes.allPalettes(S.customPalettes).map((x) => paletteCard(x, x.id === p.id)).join('');
      dlg.querySelector('[data-t=reset]').hidden = !t.edited;
      dlg.querySelector('[data-t=delete]').hidden = t.builtin;
      dlg.querySelector('[data-p=delete]').hidden = p.builtin;
    };
    const renderThemeEdit = () => {
      const t = currentTheme();
      const sel = ([key, def]) => `<label>${def.label} <select data-style="${key}">${Object.entries(def.options)
        .map(([v, l]) => `<option value="${esc(v)}" ${String(t.style?.[key] ?? '') === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
      theme.edit.innerHTML = `${t.builtin ? '' : nameField(t)}
        <div class="styles">${Object.entries(themes.STYLE_OPTIONS).filter(([k]) => k !== 'look' || !t.builtin).map(sel).join('')}</div>`;
    };
    const renderPaletteEdit = () => {
      const p = currentPalette();
      const col = (mode, title) => `<div class="col"><h3>${title}</h3>${Object.entries(themes.COLOR_KEYS)
        .map(([k, l]) => `<label>${l} <input type="color" data-mode-color="${mode}" data-key="${k}" value="${p[mode][k]}"></label>`).join('')}</div>`;
      palette.edit.innerHTML = `${p.builtin ? '<p class="muted">Sobald du etwas änderst, werden daraus eigene Farben. Die Vorlage bleibt erhalten.</p>' : nameField(p)}
        <div class="cols">${col('light', 'Hell')}${col('dark', 'Dunkel')}</div>`;
    };
    const render = () => { applyLook(); renderCards(); renderThemeEdit(); renderPaletteEdit(); };

    dlg.querySelector('.seg').onclick = async (e) => {
      const m = e.target.closest('[data-mode]')?.dataset.mode;
      if (!m) return;
      await setS('theme', m);
      render();
    };
    const pick = (grid, key) => {
      grid.onclick = async (e) => {
        const id = e.target.closest('.theme-card')?.dataset.id;
        if (!id) return;
        await setS(key, id);
        render();
        grid.querySelector('.sel')?.focus();
      };
    };
    pick(theme.grid, 'themeId');
    pick(palette.grid, 'paletteId');

    dlg.querySelector('[data-t=copy]').onclick = async () => {
      const base = currentTheme();
      const t = themes.copyTheme(base, `${base.name} (eigene Version)`);
      await setS('customThemes', [...S.customThemes, t]);
      await setS('themeId', t.id);
      render();
      theme.edit.querySelector('[name=name]')?.select();
    };
    dlg.querySelector('[data-t=reset]').onclick = async () => {
      const cur = currentTheme();
      if (!cur.edited || !(await confirmDialog(`Alle Änderungen an „${cur.name}“ zurücksetzen?`))) return;
      const { [cur.id]: _, ...rest } = S.themeEdits;
      await setS('themeEdits', rest);
      render();
    };
    dlg.querySelector('[data-t=delete]').onclick = async () => {
      const cur = currentTheme();
      if (cur.builtin || !(await confirmDialog(`Theme „${cur.name}“ löschen?`))) return;
      await setS('themeId', themes.BUILTIN.some((b) => b.id === cur.basedOn) ? cur.basedOn : themes.DEFAULT_THEME);
      await setS('customThemes', S.customThemes.filter((t) => t.id !== cur.id));
      render();
    };
    theme.edit.oninput = async ({ target: el }) => {
      const cur = currentTheme();
      const { style } = el.dataset;
      const change = style && { [style]: style === 'radius' ? +el.value : el.value };
      if (cur.builtin) {
        if (!change) return;
        await setS('themeEdits', { ...S.themeEdits, [cur.id]: { style: { ...S.themeEdits[cur.id]?.style, ...change } } });
      } else {
        const next = { ...cur, name: el.name === 'name' ? el.value || 'Ohne Namen' : cur.name, style: { ...cur.style, ...change } };
        await setS('customThemes', S.customThemes.map((t) => (t.id === cur.id ? next : t)));
      }
      applyLook();
      renderCards();
    };

    const newPalette = (base) => {
      const p = palettes.copyPalette(base, `${base.name} (eigene Version)`);
      S.customPalettes = [...S.customPalettes, p];
      S.paletteId = p.id;
      return p;
    };
    const savePalettes = async () => {
      await setS('customPalettes', S.customPalettes);
      await setS('paletteId', S.paletteId);
    };
    dlg.querySelector('[data-p=copy]').onclick = async () => {
      newPalette(currentPalette());
      await savePalettes();
      render();
      palette.edit.querySelector('[name=name]')?.select();
    };
    dlg.querySelector('[data-p=delete]').onclick = async () => {
      const cur = currentPalette();
      if (cur.builtin || !(await confirmDialog(`Farben „${cur.name}“ löschen?`))) return;
      S.customPalettes = S.customPalettes.filter((p) => p.id !== cur.id);
      S.paletteId = palettes.DEFAULT_PALETTE;
      await savePalettes();
      render();
    };
    palette.edit.oninput = async ({ target: el }) => {
      const { modeColor, key } = el.dataset;
      if (modeColor && currentPalette()[modeColor][key] === el.value) return;
      // Die Farbfelder bleiben stehen, damit die Farbauswahl beim Ziehen offen bleibt
      let cur = currentPalette();
      if (cur.builtin) {
        cur = newPalette(cur);
        palette.edit.querySelector('p')?.replaceWith(document.createRange().createContextualFragment(nameField(cur)));
      }
      const next = modeColor ? { ...cur, [modeColor]: { ...cur[modeColor], [key]: el.value } } : { ...cur, name: el.value || 'Ohne Namen' };
      S.customPalettes = S.customPalettes.map((p) => (p.id === cur.id ? next : p));
      applyLook();
      renderCards();
      await savePalettes();
    };
    theme.edit.onchange = theme.edit.oninput;
    dlg.addEventListener('close', () => onDone?.());
    render();
  });
}

// ======================================================================
// Startseite, Router, Tastenkürzel
// ======================================================================
async function showWelcome() {
  await flushSave();
  destroyEditor();
  state.current = null;
  app.classList.add('no-doc');
  document.title = 'Schreibstube';
  applyDocFormat();
  renderWelcome();
  renderLibrary();
  updateStats();
}

function renderWelcome() {
  const recent = [...state.docs].sort(SORTS.updated.fn).slice(0, 6);
  const look = document.documentElement.dataset.look;
  app.querySelector('.welcome').innerHTML = welcomeHTML(look, recent.map((d) => ({
    id: d.id, name: nameOf(d), words: d.words || 0, text: d.text, status: STATUSES[d.status] || STATUSES.active,
    date: new Date(d.updatedAt).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }),
  })), { today: Math.max(0, totalWords() - state.baseline), goal: S.dailyGoal || 0 });
  app.querySelector('[data-w=doc]').onclick = () => newDoc(null);
  app.querySelector('[data-w=folder]').onclick = () => newFolder(null);
}

function route() {
  closeMenu();
  const m = location.hash.match(/^#\/d\/([^/]+)/);
  if (m) openDoc(m[1]);
  else showWelcome();
}
addEventListener('hashchange', route);

document.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (e.key === 'Escape' && app.classList.contains('focus')) setFocusMode(false);
  if (mod && e.shiftKey && k === 'f') { e.preventDefault(); setFocusMode(!app.classList.contains('focus')); return; }
  if (mod && k === 's') { e.preventDefault(); flushSave(); }
  if (mod && k === 'k') { e.preventDefault(); app.querySelector('.search input')?.focus(); }
  if (mod && !e.shiftKey && !e.altKey && (k === 'f' || k === 'h') && state.current) { e.preventDefault(); openFind(); }
  if (mod && e.altKey && (k === '=' || k === '+')) { e.preventDefault(); zoomBy(10); }
  if (mod && e.altKey && k === '-') { e.preventDefault(); zoomBy(-10); }
});

async function boot() {
  const login = cloud.takeCallback(); // vor route(), weil die Antwort in der Adresse steht
  await loadSettings();
  destroyEditor();
  state.current = null;
  state.dirty = false;
  state.folders = await db.allFolders();
  state.docs = await db.allDocs();
  for (const d of state.docs) {
    if (d.text == null) {
      d.text = exp.docToText(d.content);
      d.chars = countChars(d.text);
    }
  }
  state.baseline = await db.getDayBaseline(totalWords());
  renderShell();
  applyLook();
  route();
  flushFeedback();
  await sync.init();
  if (login) {
    try {
      const { provider, creds } = await cloud.finishLogin(login);
      const renewed = sync.connected && sync.cfg.provider === provider;
      await sync.connect(provider, creds);
      if (!renewed) toast(`Mit ${sync.provider.label} verbunden. Deine Texte werden jetzt abgeglichen.`);
    } catch (e) {
      // Eine automatische Anmeldung darf still scheitern; der Hinweis kommt gleich mit dem Abgleich
      if (!login.saved?.silent) toast(e.message, 6000);
    }
  } else if (await renewLoginSilently()) return;
  sync.request(500);
}

// ======================================================================
// Synchronisierung
// ======================================================================
const SYNC_LABEL = {
  off: ['cloud-off', 'Synchronisierung ist aus. Klicken zum Einrichten.'],
  idle: ['cloud-check', 'Synchronisiert'],
  pending: ['cloud', 'Änderungen werden gleich synchronisiert'],
  syncing: ['sync', 'Synchronisiert gerade …'],
  offline: ['cloud-off', 'Offline: wird synchronisiert, sobald wieder Internet da ist'],
  error: ['cloud-alert', 'Sync fehlgeschlagen'],
  auth: ['cloud-alert', 'Anmeldung abgelaufen. Klicken, um neu zu verbinden.'],
};
function updateSyncUI() {
  const btn = app.querySelector('.sync-btn');
  if (btn) {
    const [ic, label] = SYNC_LABEL[sync.status] || SYNC_LABEL.off;
    const when = sync.lastSync ? ` · zuletzt ${new Date(sync.lastSync).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : '';
    btn.innerHTML = icon(ic, 18);
    btn.title = (sync.error && sync.status !== 'auth' ? `${label}: ${sync.error}` : label) + (sync.connected ? when : '');
    btn.dataset.state = sync.status;
  }
  const box = document.querySelector('.sync-box');
  if (box) renderSyncBox(box);
}
const cloudId = (p) => S[p.setting] || p.clientId; // eine selbst eingetragene Kennung geht vor

// Zur Anmeldung beim Anbieter weiterleiten; ohne Angabe beim schon verbundenen
async function cloudLogin(id = sync.cfg.provider, { silent = false } = {}) {
  const p = cloud.PROVIDERS[id];
  const creds = sync.cfg?.provider === id ? sync.cfg.creds : null;
  await flushSave();
  await p.startLogin(cloudId(p) || creds?.clientId || creds?.appKey, { silent, hint: creds?.hint });
}

// Abgelaufene Anmeldung beim Start ohne Zutun erneuern (höchstens alle zehn Minuten ein Versuch).
// Liefert true, wenn die Seite gerade weiterleitet.
async function renewLoginSilently() {
  if (!sync.needsLogin || !navigator.onLine) return false;
  if (Date.now() - Number(sessionStorage.getItem('cloud-silent') || 0) < 600e3) return false;
  if (!await cloud.loginReachable(sync.cfg.provider)) return false;
  if (state.dirty || !sync.needsLogin) return false; // es wird schon geschrieben → nicht stören
  sessionStorage.setItem('cloud-silent', Date.now());
  await cloudLogin(undefined, { silent: true });
  return true;
}

function renderSyncBox(box) {
  const id = S.syncProvider in cloud.PROVIDERS ? S.syncProvider : 'dropbox';
  const p = sync.provider || cloud.PROVIDERS[id];
  if (sync.connected) {
    box.innerHTML = `
      <p>Verbunden mit ${p.label}. Deine Texte liegen zusätzlich ${p.place}.</p>
      <p class="muted">${sync.lastSync ? `Zuletzt abgeglichen: ${new Date(sync.lastSync).toLocaleString('de-DE')}` : 'Noch nicht abgeglichen.'}
        ${sync.error ? `<br><span class="danger">${esc(sync.error)}</span>` : ''}</p>
      <div class="row-btns">
        ${sync.status === 'auth' ? `<button type="button" class="small" data-sync="reconnect">${icon('cloud')} Neu verbinden</button>`
          : `<button type="button" class="small" data-sync="now">${icon('sync')} Jetzt synchronisieren</button>`}
        <button type="button" class="small" data-sync="disconnect">${icon('logout')} Trennen</button>
      </div>
      <p class="muted">Zum Wechseln des Anbieters erst trennen, dann neu verbinden. Nimm auf allen Geräten denselben.</p>`;
  } else {
    const idField = `<label>${p.idLabel} <input name="cloudId" value="${esc(S[p.setting])}" placeholder="${p.idExample}" spellcheck="false" autocomplete="off"></label>`;
    box.innerHTML = `
      <p class="muted">Gleicht deine Texte über deinen eigenen Cloud-Speicher zwischen allen Geräten ab. Es gibt keinen fremden Server dazwischen.</p>
      <label>Anbieter <select name="syncProvider">${Object.entries(cloud.PROVIDERS).map(([k, x]) => `<option value="${k}" ${k === id ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label>
      <p class="muted">${p.about}</p>
      ${p.invite ? `<p class="muted">${p.invite}</p>` : ''}
      <details class="sync-help"><summary>${p.clientId ? 'Ohne Einladung: eigene Kennung nutzen' : `So bekommst du deine ${p.idLabel}`}</summary>
        <ol>${p.steps.map((x) => `<li>${x}</li>`).join('')}</ol>
        <p class="muted">Das machst du nur einmal. Trag auf all deinen Geräten dieselbe Kennung ein. Ein „secret“ brauchst du nicht.</p>
        ${p.clientId ? idField : ''}</details>
      ${p.clientId ? '' : idField}
      <div class="row-btns"><button type="button" class="small" data-sync="connect" ${cloudId(p) ? '' : 'disabled'}>${icon('cloud')} Mit ${p.label} verbinden</button></div>`;
  }
  box.onclick = async (e) => {
    const a = e.target.closest('[data-sync]')?.dataset.sync;
    if (a === 'now') sync.run();
    if (a === 'connect') cloudLogin(id);
    if (a === 'reconnect') cloudLogin();
    if (a === 'disconnect' && await confirmDialog(`Synchronisierung mit ${p.label} beenden? Deine Texte bleiben auf diesem Gerät und in deinem Cloud-Speicher erhalten.`, 'Trennen')) {
      await sync.disconnect();
    }
  };
  const choice = box.querySelector('[name=syncProvider]');
  if (choice) choice.onchange = async () => {
    await setS('syncProvider', choice.value);
    renderSyncBox(box);
  };
  const idInput = box.querySelector('[name=cloudId]');
  if (idInput) idInput.oninput = async () => {
    await setS(p.setting, idInput.value.trim());
    box.querySelector('[data-sync=connect]').disabled = !cloudId(p);
  };
}

// Nach einem Abgleich: neue Daten übernehmen, ohne das offene Dokument zu stören
async function reloadAfterSync() {
  const cur = state.current;
  state.folders = await db.allFolders();
  state.docs = await db.allDocs();
  for (const d of state.docs) if (d.text == null) { d.text = exp.docToText(d.content); d.chars = countChars(d.text); }
  if (cur) {
    const idx = state.docs.findIndex((x) => x.id === cur.id);
    if (idx < 0) {
      state.current = null;
      state.dirty = false;
      toast('Das offene Dokument wurde auf einem anderen Gerät gelöscht.');
      location.hash = '';
      return;
    }
    const fresh = state.docs[idx];
    // Das offene Dokument bleibt dasselbe Objekt (der Editor schreibt hinein).
    // Ungespeicherte Eingaben gehen vor; sonst die Fassung vom anderen Gerät übernehmen.
    if (!state.dirty && (fresh.rev ?? 0) !== (cur.rev ?? 0)) {
      const contentChanged = JSON.stringify(fresh.content) !== JSON.stringify(cur.content);
      Object.assign(cur, fresh);
      if (state.editor && contentChanged) {
        const pos = state.editor.state.selection.from;
        const hadFocus = state.editor.isFocused;
        state.editor.commands.setContent(cur.content || '', { emitUpdate: false });
        state.editor.commands.setTextSelection(Math.min(pos, state.editor.state.doc.content.size));
        if (hadFocus) state.editor.commands.focus();
        renderOutline();
      }
      app.querySelector('.doc-title').value = cur.title || '';
      app.querySelector('.doc-status').value = cur.status || 'active';
      app.querySelector('.notes').value = cur.notes || '';
      applyDocFormat();
      applySpellLangs();
    }
    state.docs[idx] = cur;
    state.current = cur;
  }
  if (state.current) renderLibrary();
  else showWelcome();
  updateStats();
}

const sync = new Sync({
  beforeSync: () => flushSave(),
  afterApply: reloadAfterSync,
  onStatus: updateSyncUI,
});
sync.onConflict = (n) => toast(`${n} Dokument${n === 1 ? ' wurde' : 'e wurden'} auf zwei Geräten verschieden geändert. Die ältere Fassung liegt als „(Konflikt …)“-Kopie daneben.`, 8000);
sync.onAuth = () => toast(`Die Anmeldung bei ${sync.provider.label} ist abgelaufen. Ein Klick auf die rote Wolke oben verbindet wieder. Deine Texte sind auf diesem Gerät gespeichert.`, 8000);
db.hooks.onLocalChange = () => sync.request();
setInterval(() => sync.connected && navigator.onLine && sync.request(1000), 3 * 60 * 1000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') sync.request(500);
  else if (sync.status === 'pending') sync.run();
});

boot();
