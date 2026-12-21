import '@fontsource/literata/400.css';
import '@fontsource/literata/400-italic.css';
import '@fontsource/literata/600.css';
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';
import './style.css';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Placeholder } from '@tiptap/extension-placeholder';
import { CharacterCount } from '@tiptap/extension-character-count';
import { registerSW } from 'virtual:pwa-register';
import * as db from './db.js';
import { toMarkdown } from './markdown.js';

registerSW({ immediate: true });

const app = document.getElementById('app');
const state = { project: null, nodes: [], current: null, editor: null, baseline: 0, saveTimer: null };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const countWords = (text) => (text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;
const fmt = (n) => n.toLocaleString('de-DE');

// ---------------- Einstellungen: Theme & Schrift ----------------
const FONTS = {
  serif: { label: 'Serif (Literata)', css: "'Literata', 'Iowan Old Style', Georgia, serif" },
  sans: { label: 'Sans (System)', css: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
  mono: { label: 'Schreibmaschine', css: "'Courier Prime', 'Courier New', ui-monospace, monospace" },
};

async function applySettings() {
  const theme = await db.getSetting('theme', 'auto');
  const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const font = await db.getSetting('font', 'serif');
  document.documentElement.style.setProperty('--editor-font', (FONTS[font] || FONTS.serif).css);
  const size = await db.getSetting('fontSize', 20);
  document.documentElement.style.setProperty('--editor-size', `${size}px`);
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applySettings);

async function toggleTheme() {
  const isDark = document.documentElement.dataset.theme === 'dark';
  await db.setSetting('theme', isDark ? 'light' : 'dark');
  await applySettings();
}

const isNarrow = () => matchMedia('(max-width: 760px)').matches;

// ---------------- Router ----------------
function route() {
  const m = location.hash.match(/^#\/p\/([^/]+)(?:\/s\/([^/]+))?/);
  if (m) openProject(m[1], m[2]);
  else showProjects();
}
window.addEventListener('hashchange', route);

// ---------------- Projektübersicht ----------------
async function showProjects() {
  destroyEditor();
  state.project = null;
  document.title = 'Schreibstube';
  const projects = await db.listProjects();
  app.className = 'view-projects';
  app.innerHTML = `
    <header class="topbar">
      <div class="brand"><img src="./icon.svg" alt="" width="28" height="28"> Schreibstube</div>
      <div class="spacer"></div>
      ${netBadge()}
      <button class="icon-btn" data-act="theme" title="Hell/Dunkel">☾</button>
    </header>
    <main class="projects">
      <h1>Deine Projekte</h1>
      <form class="new-project">
        <input name="title" placeholder="Titel für ein neues Projekt" required maxlength="120">
        <button class="primary">Projekt anlegen</button>
      </form>
      <ul class="project-list">
        ${projects.length ? '' : '<li class="empty">Noch keine Projekte. Leg oben dein erstes an.</li>'}
        ${projects.map((p) => `
          <li>
            <a href="#/p/${p.id}">
              <strong>${esc(p.title)}</strong>
              <span>zuletzt bearbeitet ${new Date(p.updatedAt).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}</span>
            </a>
            <button class="icon-btn danger" data-del="${p.id}" title="Projekt löschen">🗑</button>
          </li>`).join('')}
      </ul>
      <p class="hint">Alles wird nur auf diesem Gerät gespeichert und funktioniert auch ohne Internet.</p>
    </main>`;

  app.querySelector('[data-act=theme]').onclick = toggleTheme;
  app.querySelector('.new-project').onsubmit = async (e) => {
    e.preventDefault();
    const title = e.target.title.value.trim();
    if (!title) return;
    const p = await db.createProject(title);
    location.hash = `#/p/${p.id}`;
  };
  app.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    const p = projects.find((x) => x.id === b.dataset.del);
    if (confirm(`„${p.title}“ wirklich löschen? Das kann nicht rückgängig gemacht werden.`)) {
      await db.deleteProject(p.id);
      showProjects();
    }
  }));
}

// ---------------- Projektansicht ----------------
async function openProject(projectId, sceneId) {
  if (state.project?.id !== projectId) {
    const project = await db.getProject(projectId);
    if (!project) return (location.hash = '');
    state.project = project;
    state.nodes = await db.listNodes(projectId);
    state.baseline = await db.getDayBaseline(projectId, totalWords());
    renderShell();
  }
  const scenes = orderedScenes();
  const target = scenes.find((s) => s.id === sceneId) || scenes[0];
  if (!target) {
    renderTree();
    showEmptyEditor();
    return;
  }
  if (target.id !== sceneId) {
    history.replaceState(null, '', `#/p/${projectId}/s/${target.id}`);
  }
  if (state.current?.id !== target.id) await openScene(target.id);
  app.classList.remove('sidebar-open');
  renderTree();
}

function chapters() {
  return state.nodes.filter((n) => n.type === 'chapter').sort((a, b) => a.order - b.order);
}
function scenesOf(chapterId) {
  return state.nodes.filter((n) => n.type === 'scene' && n.parentId === chapterId).sort((a, b) => a.order - b.order);
}
function orderedScenes() {
  return chapters().flatMap((c) => scenesOf(c.id));
}
function totalWords() {
  return state.nodes.reduce((sum, n) => sum + (n.words || 0), 0);
}

function renderShell() {
  const p = state.project;
  document.title = `${p.title} – Schreibstube`;
  app.className = 'view-project';
  app.innerHTML = `
    <header class="topbar">
      <button class="icon-btn" data-act="sidebar" title="Seitenleiste ein/aus">☰</button>
      <a class="back" href="#" title="Alle Projekte">‹ Projekte</a>
      <input class="project-title" value="${esc(p.title)}" aria-label="Projekttitel" maxlength="120">
      <div class="spacer"></div>
      ${netBadge()}
      <select class="font-select" title="Schrift" aria-label="Schrift">
        ${Object.entries(FONTS).map(([k, f]) => `<option value="${k}">${f.label}</option>`).join('')}
      </select>
      <button class="icon-btn" data-act="smaller" title="Schrift kleiner">A−</button>
      <button class="icon-btn" data-act="bigger" title="Schrift größer">A+</button>
      <button class="icon-btn" data-act="theme" title="Hell/Dunkel">☾</button>
      <button class="icon-btn" data-act="export" title="Als Markdown exportieren">⇩ .md</button>
      <button class="icon-btn" data-act="focus" title="Fokus-Modus (Esc zum Beenden)">⛶ Fokus</button>
    </header>
    <aside class="sidebar">
      <div class="sidebar-head">
        <span>Inhalt</span>
        <button class="small" data-act="add-chapter">+ Kapitel</button>
        <button class="icon-btn close-sidebar" data-act="close-sidebar" title="Schließen">×</button>
      </div>
      <nav class="tree"></nav>
    </aside>
    <main class="writer">
      <div class="toolbar" role="toolbar" aria-label="Formatierung">
        <button data-cmd="bold" title="Fett (Strg+B)"><b>B</b></button>
        <button data-cmd="italic" title="Kursiv (Strg+I)"><i>I</i></button>
        <button data-cmd="strike" title="Durchgestrichen"><s>S</s></button>
        <span class="sep"></span>
        <button data-cmd="h2" title="Überschrift">H</button>
        <button data-cmd="quote" title="Zitat">❝</button>
        <button data-cmd="bullet" title="Liste">•</button>
        <button data-cmd="hr" title="Szenentrenner">⁂</button>
        <span class="sep"></span>
        <button data-cmd="undo" title="Rückgängig (Strg+Z)">↶</button>
        <button data-cmd="redo" title="Wiederholen (Strg+Umschalt+Z)">↷</button>
      </div>
      <div class="page">
        <input class="scene-title" placeholder="Titel der Szene" aria-label="Titel der Szene" maxlength="200">
        <div class="editor"></div>
      </div>
      <p class="empty no-scene-msg">Leg links ein Kapitel an, um zu schreiben.</p>
    </main>
    <footer class="statusbar">
      <span class="stat" data-stat="scene">0 Wörter</span>
      <span class="stat" data-stat="total">Gesamt 0</span>
      <span class="goal">
        <span data-stat="today">Heute 0</span> /
        <input type="number" class="goal-input" min="0" step="50" value="${p.dailyGoal}" aria-label="Tagesziel"> Wörter
        <span class="bar"><span class="fill"></span></span>
      </span>
      <span class="spacer"></span>
      <span class="save-state" data-stat="save">Gespeichert</span>
    </footer>`;

  db.getSetting('font', 'serif').then((f) => (app.querySelector('.font-select').value = f));

  const titleInput = app.querySelector('.project-title');
  titleInput.onchange = async () => {
    state.project.title = titleInput.value.trim() || 'Ohne Titel';
    titleInput.value = state.project.title;
    await db.saveProject(state.project);
    document.title = `${state.project.title} – Schreibstube`;
  };

  app.querySelector('.goal-input').onchange = async (e) => {
    state.project.dailyGoal = Math.max(0, parseInt(e.target.value, 10) || 0);
    await db.saveProject(state.project);
    updateStats();
  };

  app.querySelector('.font-select').onchange = async (e) => {
    await db.setSetting('font', e.target.value);
    applySettings();
  };

  app.querySelector('.topbar').onclick = async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'theme') toggleTheme();
    if (act === 'focus') setFocusMode(true);
    if (act === 'sidebar') app.classList.toggle(isNarrow() ? 'sidebar-open' : 'sidebar-hidden');
    if (act === 'export') exportMarkdown();
    if (act === 'bigger' || act === 'smaller') {
      const size = await db.getSetting('fontSize', 20);
      await db.setSetting('fontSize', Math.min(32, Math.max(14, size + (act === 'bigger' ? 2 : -2))));
      applySettings();
    }
  };

  app.querySelector('[data-act=close-sidebar]').onclick = () => app.classList.remove('sidebar-open');
  app.querySelector('.writer').addEventListener('pointerdown', () => app.classList.remove('sidebar-open'));

  app.querySelector('[data-act=add-chapter]').onclick = async () => {
    const ch = await db.createNode(state.project.id, 'chapter', null, `Kapitel ${chapters().length + 1}`);
    state.nodes.push(ch);
    const sc = await db.createNode(state.project.id, 'scene', ch.id, 'Szene 1');
    state.nodes.push(sc);
    location.hash = `#/p/${state.project.id}/s/${sc.id}`;
  };

  app.querySelector('.toolbar').onclick = (e) => {
    const cmd = e.target.closest('[data-cmd]')?.dataset.cmd;
    const ed = state.editor;
    if (!cmd || !ed) return;
    const c = ed.chain().focus();
    ({
      bold: () => c.toggleBold(),
      italic: () => c.toggleItalic(),
      strike: () => c.toggleStrike(),
      h2: () => c.toggleHeading({ level: 2 }),
      quote: () => c.toggleBlockquote(),
      bullet: () => c.toggleBulletList(),
      hr: () => c.setHorizontalRule(),
      undo: () => c.undo(),
      redo: () => c.redo(),
    })[cmd]().run();
  };

  const sceneTitle = app.querySelector('.scene-title');
  sceneTitle.oninput = () => {
    if (!state.current) return;
    state.current.title = sceneTitle.value;
    scheduleSave();
    const el = app.querySelector(`.tree [data-id="${state.current.id}"] .label`);
    if (el) el.textContent = sceneTitle.value || 'Ohne Titel';
  };
  sceneTitle.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      state.editor?.commands.focus('start');
    }
  };
}

function netBadge() {
  return `<span class="net ${navigator.onLine ? 'online' : 'offline'}" title="Die App funktioniert auch offline">${navigator.onLine ? 'Online' : 'Offline'}</span>`;
}
function updateNet() {
  document.querySelectorAll('.net').forEach((el) => {
    el.className = `net ${navigator.onLine ? 'online' : 'offline'}`;
    el.textContent = navigator.onLine ? 'Online' : 'Offline';
  });
}
window.addEventListener('online', updateNet);
window.addEventListener('offline', updateNet);

// ---------------- Kapitelbaum mit Drag-and-drop ----------------
function renderTree() {
  const tree = app.querySelector('.tree');
  if (!tree) return;
  tree.innerHTML = chapters().map((ch) => `
    <section class="chapter" data-id="${ch.id}">
      <div class="node chapter-row" draggable="true" data-id="${ch.id}" data-type="chapter">
        <span class="grip" aria-hidden="true">⋮⋮</span>
        <span class="label" title="Doppelklick zum Umbenennen">${esc(ch.title) || 'Ohne Titel'}</span>
        <span class="count">${fmt(scenesOf(ch.id).reduce((s, n) => s + (n.words || 0), 0))}</span>
        <button class="mini" data-act="add-scene" title="Szene hinzufügen">+</button>
        <button class="mini" data-act="delete" title="Kapitel löschen">×</button>
      </div>
      <ul class="scenes" data-chapter="${ch.id}">
        ${scenesOf(ch.id).map((sc) => `
          <li class="node scene-row ${state.current?.id === sc.id ? 'active' : ''}" draggable="true" data-id="${sc.id}" data-type="scene">
            <span class="grip" aria-hidden="true">⋮⋮</span>
            <a class="label" href="#/p/${state.project.id}/s/${sc.id}">${esc(sc.title) || 'Ohne Titel'}</a>
            <span class="count">${fmt(sc.words || 0)}</span>
            <button class="mini" data-act="delete" title="Szene löschen">×</button>
          </li>`).join('')}
      </ul>
    </section>`).join('') || '<p class="empty">Noch keine Kapitel.</p>';

  tree.onclick = async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const id = btn.closest('[data-id]').dataset.id;
    const node = state.nodes.find((n) => n.id === id);
    if (btn.dataset.act === 'add-scene') {
      const sc = await db.createNode(state.project.id, 'scene', id, `Szene ${scenesOf(id).length + 1}`);
      state.nodes.push(sc);
      location.hash = `#/p/${state.project.id}/s/${sc.id}`;
    }
    if (btn.dataset.act === 'delete') {
      const what = node.type === 'chapter' ? 'Kapitel samt allen Szenen' : 'Szene';
      if (!confirm(`${what} „${node.title}“ löschen?`)) return;
      await db.deleteNode(id);
      const removed = new Set([id, ...state.nodes.filter((n) => n.parentId === id).map((n) => n.id)]);
      state.nodes = state.nodes.filter((n) => !removed.has(n.id));
      if (state.current && removed.has(state.current.id)) {
        state.current = null;
        destroyEditor();
        location.hash = `#/p/${state.project.id}`;
      } else renderTree();
      updateStats();
    }
  };

  tree.ondblclick = (e) => {
    const label = e.target.closest('.chapter-row .label');
    if (!label) return;
    const node = state.nodes.find((n) => n.id === label.closest('[data-id]').dataset.id);
    const input = document.createElement('input');
    input.className = 'rename';
    input.value = node.title;
    label.replaceWith(input);
    input.focus();
    input.select();
    const done = async () => {
      node.title = input.value.trim() || node.title;
      await db.saveNode(node);
      renderTree();
    };
    input.onblur = done;
    input.onkeydown = (ev) => {
      if (ev.key === 'Enter') input.blur();
      if (ev.key === 'Escape') { input.value = node.title; input.blur(); }
    };
  };

  setupDragAndDrop(tree);
}

function setupDragAndDrop(tree) {
  let dragged = null;
  const clear = () => tree.querySelectorAll('.drop-before, .drop-after, .drop-into').forEach((el) => el.classList.remove('drop-before', 'drop-after', 'drop-into'));

  tree.ondragstart = (e) => {
    const row = e.target.closest('[draggable]');
    if (!row) return;
    dragged = { id: row.dataset.id, type: row.dataset.type };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', row.dataset.id);
    row.classList.add('dragging');
  };
  tree.ondragend = () => {
    tree.querySelectorAll('.dragging').forEach((el) => el.classList.remove('dragging'));
    clear();
    dragged = null;
  };

  const dropTarget = (e) => {
    if (!dragged) return null;
    if (dragged.type === 'scene') {
      const row = e.target.closest('.scene-row');
      if (row) {
        const r = row.getBoundingClientRect();
        return { el: row, mode: e.clientY < r.top + r.height / 2 ? 'before' : 'after' };
      }
      const chapterRow = e.target.closest('.chapter-row') || e.target.closest('.scenes');
      if (chapterRow) return { el: chapterRow.closest('.chapter').querySelector('.chapter-row'), mode: 'into' };
      return null;
    }
    const ch = e.target.closest('.chapter');
    if (!ch) return null;
    const r = ch.getBoundingClientRect();
    return { el: ch, mode: e.clientY < r.top + r.height / 2 ? 'before' : 'after' };
  };

  tree.ondragover = (e) => {
    const t = dropTarget(e);
    if (!t) return;
    e.preventDefault();
    clear();
    t.el.classList.add(`drop-${t.mode}`);
  };

  tree.ondrop = async (e) => {
    const t = dropTarget(e);
    clear();
    if (!t || !dragged) return;
    e.preventDefault();
    const node = state.nodes.find((n) => n.id === dragged.id);
    const targetId = t.el.dataset.id;
    if (targetId === node.id) return;

    let list;
    if (node.type === 'chapter') {
      list = chapters().filter((c) => c.id !== node.id);
      const idx = list.findIndex((c) => c.id === targetId);
      list.splice(t.mode === 'before' ? idx : idx + 1, 0, node);
    } else if (t.mode === 'into') {
      node.parentId = targetId;
      list = scenesOf(targetId).filter((s) => s.id !== node.id);
      list.push(node);
    } else {
      const target = state.nodes.find((n) => n.id === targetId);
      node.parentId = target.parentId;
      list = scenesOf(target.parentId).filter((s) => s.id !== node.id);
      const idx = list.findIndex((s) => s.id === targetId);
      list.splice(t.mode === 'before' ? idx : idx + 1, 0, node);
    }
    list.forEach((n, i) => (n.order = i));
    await db.reorder(list);
    renderTree();
  };
}

// ---------------- Editor ----------------
function destroyEditor() {
  flushSave();
  state.editor?.destroy();
  state.editor = null;
}

function showEmptyEditor() {
  destroyEditor();
  state.current = null;
  app.classList.add('no-scene');
  updateStats();
}

async function openScene(id) {
  destroyEditor();
  const node = state.nodes.find((n) => n.id === id);
  state.current = node;
  app.classList.remove('no-scene');
  const sceneTitle = app.querySelector('.scene-title');
  sceneTitle.value = node.title || '';

  state.editor = new Editor({
    element: app.querySelector('.editor'),
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: false, code: false, codeBlock: false }),
      Placeholder.configure({ placeholder: 'Es war einmal …' }),
      CharacterCount,
    ],
    content: node.content || '',
    autofocus: 'end',
    editorProps: { attributes: { spellcheck: 'true', lang: 'de' } },
    onUpdate: ({ editor }) => {
      node.content = editor.getJSON();
      node.words = countWords(editor.getText({ blockSeparator: '\n' }));
      scheduleSave();
      updateStats();
    },
  });
  updateStats();
}

function scheduleSave() {
  setSaveState('Speichert …');
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(flushSave, 600);
}
async function flushSave() {
  if (!state.saveTimer) return;
  clearTimeout(state.saveTimer);
  state.saveTimer = null;
  if (!state.current) return;
  await db.saveNode(state.current);
  if (state.project) await db.saveProject(state.project);
  setSaveState('Gespeichert');
  const count = app.querySelector(`.tree [data-id="${state.current.id}"] .count`);
  if (count) count.textContent = fmt(state.current.words || 0);
}
function setSaveState(text) {
  const el = app.querySelector('[data-stat=save]');
  if (el) el.textContent = text;
}
window.addEventListener('pagehide', flushSave);
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flushSave());

function updateStats() {
  if (!state.project) return;
  const total = totalWords();
  const today = Math.max(0, total - state.baseline);
  const goal = state.project.dailyGoal || 0;
  const set = (k, v) => { const el = app.querySelector(`[data-stat=${k}]`); if (el) el.textContent = v; };
  const w = state.current?.words || 0;
  set('scene', `${fmt(w)} ${w === 1 ? 'Wort' : 'Wörter'}`);
  set('total', `Gesamt ${fmt(total)}`);
  set('today', `Heute ${fmt(today)}`);
  const fill = app.querySelector('.goal .fill');
  if (fill) {
    const pct = goal ? Math.min(100, (today / goal) * 100) : 0;
    fill.style.width = `${pct}%`;
    fill.parentElement.classList.toggle('done', goal > 0 && today >= goal);
  }
}

// ---------------- Fokus-Modus ----------------
function setFocusMode(on) {
  app.classList.toggle('focus', on);
  if (on) {
    document.documentElement.requestFullscreen?.().catch(() => {});
    state.editor?.commands.focus();
  } else if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && app.classList.contains('focus')) setFocusMode(false);
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    setFocusMode(!app.classList.contains('focus'));
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    flushSave();
  }
});
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) app.classList.remove('focus');
});

// ---------------- Export ----------------
async function exportMarkdown() {
  await flushSave();
  let md = `# ${state.project.title}\n\n`;
  for (const ch of chapters()) {
    md += `## ${ch.title}\n\n`;
    for (const sc of scenesOf(ch.id)) {
      md += `### ${sc.title}\n\n${toMarkdown(sc.content)}\n\n`;
    }
  }
  const blob = new Blob([md.trim() + '\n'], { type: 'text/markdown;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${state.project.title.replace(/[\\/:*?"<>|]+/g, '_')}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------------- Start ----------------
applySettings().then(route);
navigator.storage?.persist?.(); // Browser bitten, die Daten nicht automatisch zu löschen
