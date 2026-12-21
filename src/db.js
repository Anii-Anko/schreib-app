// Lokale Datenhaltung in IndexedDB (funktioniert komplett offline).
//
// Version 2: Ordner (beliebig verschachtelt) und Dokumente.
// Kapitel stehen als Überschrift 1 im Dokument selbst.
import { openDB } from 'idb';

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

export const STATUSES = {
  active: { label: 'Aktiv', color: '#4f8a5b' },
  draft: { label: 'Entwurf', color: '#8a8a8a' },
  revision: { label: 'Überarbeitung', color: '#3f7cc4' },
  paused: { label: 'Pausiert', color: '#e0a95b' },
  done: { label: 'Abgeschlossen', color: '#7a5bb4' },
};

const dbPromise = openDB('schreib-app', 2, {
  async upgrade(db, oldVersion, _newVersion, tx) {
    if (oldVersion < 1) {
      db.createObjectStore('stats', { keyPath: 'key' });
      db.createObjectStore('settings', { keyPath: 'key' });
    }
    const folders = db.createObjectStore('folders', { keyPath: 'id' });
    folders.createIndex('byParent', 'parentId');
    const docs = db.createObjectStore('docs', { keyPath: 'id' });
    docs.createIndex('byFolder', 'folderId');

    if (oldVersion === 1) {
      // Daten aus Prototyp 0.1 übernehmen: Projekt → Ordner, Kapitel → Unterordner, Szene → Dokument.
      const projects = await tx.objectStore('projects').getAll();
      const nodes = await tx.objectStore('nodes').getAll();
      for (const p of projects) {
        await tx.objectStore('folders').put({ id: p.id, name: p.title, parentId: null, createdAt: p.createdAt, updatedAt: p.updatedAt });
      }
      for (const n of nodes.filter((x) => x.type === 'chapter')) {
        await tx.objectStore('folders').put({ id: n.id, name: n.title, parentId: n.projectId, createdAt: n.updatedAt, updatedAt: n.updatedAt });
      }
      for (const n of nodes.filter((x) => x.type === 'scene')) {
        await tx.objectStore('docs').put({
          ...newDocShape(n.parentId, n.title),
          id: n.id, content: n.content, words: n.words || 0, createdAt: n.updatedAt, updatedAt: n.updatedAt,
        });
      }
      db.deleteObjectStore('projects');
      db.deleteObjectStore('nodes');
    }
  },
});

function newDocShape(folderId, title) {
  const now = Date.now();
  return {
    id: uid(), folderId: folderId ?? null, title, content: null, notes: '', status: 'active',
    words: 0, chars: 0, createdAt: now, updatedAt: now, lastPos: null, format: null,
  };
}

// ---------- Ordner ----------
export async function allFolders() {
  return (await dbPromise).getAll('folders');
}
export async function saveFolder(f) {
  f.updatedAt = Date.now();
  await (await dbPromise).put('folders', f);
  return f;
}
export async function createFolder(name, parentId = null) {
  const now = Date.now();
  return saveFolder({ id: uid(), name, parentId, createdAt: now, updatedAt: now });
}

// ---------- Dokumente ----------
export async function allDocs() {
  return (await dbPromise).getAll('docs');
}
export async function getDoc(id) {
  return (await dbPromise).get('docs', id);
}
export async function saveDoc(d, { touch = true } = {}) {
  if (touch) d.updatedAt = Date.now();
  await (await dbPromise).put('docs', d);
  return d;
}
export async function createDoc(title, folderId = null, defaults = {}) {
  const d = newDocShape(folderId, title);
  if (defaults.status) d.status = defaults.status;
  return saveDoc(d);
}
export async function deleteDocs(ids) {
  const tx = (await dbPromise).transaction('docs', 'readwrite');
  await Promise.all(ids.map((id) => tx.store.delete(id)));
  await tx.done;
}
export async function deleteFolders(ids) {
  const tx = (await dbPromise).transaction('folders', 'readwrite');
  await Promise.all(ids.map((id) => tx.store.delete(id)));
  await tx.done;
}

// ---------- Tagesziel ----------
const today = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD in lokaler Zeit
export async function getDayBaseline(currentTotal) {
  const db = await dbPromise;
  const key = `all:${today()}`;
  let entry = await db.get('stats', key);
  if (!entry) {
    entry = { key, baseline: currentTotal };
    await db.put('stats', entry);
  }
  return entry.baseline;
}

// ---------- Einstellungen ----------
export async function getSetting(key, fallback) {
  const s = await (await dbPromise).get('settings', key);
  return s ? s.value : fallback;
}
export async function setSetting(key, value) {
  await (await dbPromise).put('settings', { key, value });
}
export async function allSettings() {
  return (await dbPromise).getAll('settings');
}

// ---------- Komplett-Sicherung ----------
export async function dumpAll() {
  const db = await dbPromise;
  return {
    app: 'schreib-app', version: 2, exportedAt: new Date().toISOString(),
    folders: await db.getAll('folders'), docs: await db.getAll('docs'),
    settings: await db.getAll('settings'), stats: await db.getAll('stats'),
  };
}
export async function restoreAll(data, { replace }) {
  if (data?.app !== 'schreib-app' || !Array.isArray(data.docs)) throw new Error('Keine gültige Sicherung.');
  const db = await dbPromise;
  const tx = db.transaction(['folders', 'docs', 'settings', 'stats'], 'readwrite');
  if (replace) await Promise.all(['folders', 'docs', 'settings', 'stats'].map((s) => tx.objectStore(s).clear()));
  for (const f of data.folders || []) await tx.objectStore('folders').put(f);
  for (const d of data.docs) await tx.objectStore('docs').put(d);
  if (replace) {
    for (const s of data.settings || []) await tx.objectStore('settings').put(s);
    for (const s of data.stats || []) await tx.objectStore('stats').put(s);
  }
  await tx.done;
}
