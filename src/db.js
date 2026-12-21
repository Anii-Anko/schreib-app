// Lokale Datenhaltung in IndexedDB (funktioniert komplett offline).
import { openDB } from 'idb';

const dbPromise = openDB('schreib-app', 1, {
  upgrade(db) {
    db.createObjectStore('projects', { keyPath: 'id' });
    const nodes = db.createObjectStore('nodes', { keyPath: 'id' });
    nodes.createIndex('byProject', 'projectId');
    db.createObjectStore('stats', { keyPath: 'key' }); // Tagesstart-Wortstand je Projekt
    db.createObjectStore('settings', { keyPath: 'key' });
  },
});

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

// ---------- Projekte ----------
export async function listProjects() {
  const all = await (await dbPromise).getAll('projects');
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function getProject(id) {
  return (await dbPromise).get('projects', id);
}
export async function saveProject(p) {
  p.updatedAt = Date.now();
  await (await dbPromise).put('projects', p);
  return p;
}
export async function createProject(title) {
  const now = Date.now();
  const project = { id: uid(), title, dailyGoal: 500, createdAt: now, updatedAt: now };
  await saveProject(project);
  const chapter = await createNode(project.id, 'chapter', null, 'Kapitel 1');
  await createNode(project.id, 'scene', chapter.id, 'Szene 1');
  return project;
}
export async function deleteProject(id) {
  const db = await dbPromise;
  const tx = db.transaction(['projects', 'nodes'], 'readwrite');
  const ids = await tx.objectStore('nodes').index('byProject').getAllKeys(id);
  await Promise.all([...ids.map((k) => tx.objectStore('nodes').delete(k)), tx.objectStore('projects').delete(id)]);
  await tx.done;
}

// ---------- Kapitel & Szenen ----------
// Ein Knoten ist entweder ein Kapitel (parentId = null) oder eine Szene (parentId = Kapitel-ID).
export async function listNodes(projectId) {
  const nodes = await (await dbPromise).getAllFromIndex('nodes', 'byProject', projectId);
  return nodes.sort((a, b) => a.order - b.order);
}
export async function getNode(id) {
  return (await dbPromise).get('nodes', id);
}
export async function saveNode(node) {
  node.updatedAt = Date.now();
  await (await dbPromise).put('nodes', node);
  return node;
}
export async function createNode(projectId, type, parentId, title) {
  const siblings = (await listNodes(projectId)).filter((n) => n.parentId === parentId);
  const order = siblings.length ? Math.max(...siblings.map((s) => s.order)) + 1 : 0;
  return saveNode({ id: uid(), projectId, type, parentId, title, order, content: null, words: 0 });
}
export async function deleteNode(id) {
  const db = await dbPromise;
  const node = await db.get('nodes', id);
  if (!node) return;
  const children = (await listNodes(node.projectId)).filter((n) => n.parentId === id);
  const tx = db.transaction('nodes', 'readwrite');
  await Promise.all([...children.map((c) => tx.store.delete(c.id)), tx.store.delete(id)]);
  await tx.done;
}
export async function reorder(nodes) {
  const tx = (await dbPromise).transaction('nodes', 'readwrite');
  await Promise.all(nodes.map((n) => tx.store.put(n)));
  await tx.done;
}

// ---------- Tagesziel ----------
const today = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD in lokaler Zeit
export async function getDayBaseline(projectId, currentTotal) {
  const db = await dbPromise;
  const key = `${projectId}:${today()}`;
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
