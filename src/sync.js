// Sync über eine Datei in der Cloud des Nutzers (Dropbox, Google Drive oder OneDrive).
// Jedes Gerät lädt die Datei, gleicht sie mit seinen lokalen Daten ab und lädt das Ergebnis wieder hoch.
// Regeln: neuere Änderung gewinnt (pro Ordner/Dokument), Löschungen werden über „Grabsteine“ weitergegeben,
// und wurde ein Dokument seit dem letzten Abgleich auf zwei Geräten verschieden geändert,
// bleibt die ältere Fassung als Kopie „(Konflikt …)“ erhalten.
import * as db from './db.js';
import { PROVIDERS } from './cloud.js';

const revOf = (x) => x?.rev ?? x?.updatedAt ?? 0;
const sameDoc = (a, b) => a.title === b.title && JSON.stringify(a.content) === JSON.stringify(b.content) && (a.notes || '') === (b.notes || '');

export function merge(local, remote, lastSync) {
  const tomb = { ...(remote?.tombstones || {}) };
  for (const [id, t] of Object.entries(local.tombstones || {})) tomb[id] = Math.max(tomb[id] || 0, t);
  const conflicts = [];

  const mergeList = (lList, rList, isDoc) => {
    const L = new Map(lList.map((x) => [x.id, x]));
    const R = new Map((rList || []).map((x) => [x.id, x]));
    const out = [];
    for (const id of new Set([...L.keys(), ...R.keys()])) {
      const l = L.get(id);
      const r = R.get(id);
      let pick;
      if (!l) pick = r;
      else if (!r) pick = l;
      else if (revOf(l) === revOf(r)) pick = l;
      else {
        const [newer, older] = revOf(l) > revOf(r) ? [l, r] : [r, l];
        pick = newer;
        if (isDoc && lastSync && revOf(l) > lastSync && revOf(r) > lastSync && !sameDoc(l, r)) {
          const stamp = new Date(revOf(older)).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
          conflicts.push({ ...older, id: `${older.id}-k${revOf(older)}`, title: `${older.title || 'Ohne Titel'} (Konflikt ${stamp})` });
        }
      }
      if (tomb[id]) {
        if (revOf(pick) > tomb[id]) delete tomb[id]; // nach dem Löschen woanders noch bearbeitet → behalten
        else continue;
      }
      out.push(pick);
    }
    return out;
  };

  const folders = mergeList(local.folders, remote?.folders, false);
  let docs = mergeList(local.docs, remote?.docs, true);
  for (const c of conflicts) if (!docs.some((d) => d.id === c.id) && !tomb[c.id]) docs.push(c);
  // Dokumente in gelöschten Ordnern landen auf der obersten Ebene statt zu verschwinden
  const folderIds = new Set(folders.map((f) => f.id));
  docs = docs.map((d) => (d.folderId && !folderIds.has(d.folderId) ? { ...d, folderId: null, rev: Math.max(revOf(d), Date.now()) } : d));
  for (const f of folders) if (f.parentId && !folderIds.has(f.parentId)) f.parentId = null;
  // Grabsteine nach 180 Tagen vergessen
  const cutoff = Date.now() - 180 * 864e5;
  for (const [id, t] of Object.entries(tomb)) if (t < cutoff) delete tomb[id];
  return { folders, docs, tombstones: tomb, conflicts: conflicts.length };
}

const fingerprint = (set) => JSON.stringify([
  set.folders.map((x) => [x.id, revOf(x), x.parentId ?? null]).sort(),
  set.docs.map((x) => [x.id, revOf(x), x.folderId ?? null]).sort(),
  Object.keys(set.tombstones || {}).sort(),
]);

export class Sync {
  constructor({ beforeSync, afterApply, onStatus }) {
    Object.assign(this, { beforeSync, afterApply, onStatus });
    this.status = 'off';
    this.error = null;
    this.timer = null;
    this.running = null;
    this.cfg = null;
  }

  async init() {
    this.cfg = await db.getSetting('sync', null);
    if (this.cfg?.dropbox) { // Format, als es nur Dropbox gab
      const { dropbox, ...rest } = this.cfg;
      this.cfg = { ...rest, provider: 'dropbox', creds: dropbox };
      await db.setSetting('sync', this.cfg);
    }
    this.client = this.cfg?.creds ? this.makeClient() : null;
    this.setStatus(this.client ? 'idle' : 'off');
  }
  get connected() { return !!this.client; }
  get provider() { return PROVIDERS[this.cfg?.provider] || null; }
  get needsLogin() { return !!this.client?.needsLogin?.(); }
  get lastSync() { return this.cfg?.lastSync || 0; }

  makeClient() {
    this.authReported = false;
    return new this.provider.Client(this.cfg.creds, (creds) => this.save({ creds }));
  }
  async save(patch) {
    this.cfg = { ...(this.cfg || {}), ...patch };
    await db.setSetting('sync', this.cfg);
  }
  setStatus(s, error = null) {
    this.status = s;
    this.error = error;
    this.onStatus?.(this);
  }

  async connect(provider, creds) {
    // Erneute Anmeldung beim selben Konto: letzten Abgleich behalten, damit Konflikte weiter erkannt werden
    const old = this.cfg;
    const same = old?.provider === provider && (!old.creds.account || !creds.account || old.creds.account === creds.account);
    await this.save({ provider, creds, ...(same ? {} : { lastSync: 0, rev: null }) });
    this.client = this.makeClient();
    this.setStatus('idle');
  }
  async disconnect() {
    await this.client?.revoke();
    this.client = null;
    await db.setSetting('sync', null);
    this.cfg = null;
    clearTimeout(this.timer);
    this.setStatus('off');
  }

  // Sync in `ms` Millisekunden anstoßen (mehrere Anstöße werden zusammengefasst)
  request(ms = 15000) {
    if (!this.client) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.run(), ms);
    if (this.status === 'idle') this.setStatus('pending');
  }

  run() {
    if (!this.client) return Promise.resolve();
    if (this.running) return this.running;
    this.running = this._run().finally(() => { this.running = null; });
    return this.running;
  }

  async _run() {
    clearTimeout(this.timer);
    if (!navigator.onLine) return this.setStatus('offline');
    if (this.needsLogin) return this.reportAuth(`Die Anmeldung bei ${this.provider.label} ist abgelaufen.`);
    this.setStatus('syncing');
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const hooks0 = db.hooks.onLocalChange;
        db.hooks.onLocalChange = null; // Speichern vor dem Abgleich soll keinen weiteren Sync auslösen
        try { await this.beforeSync?.(); } finally { db.hooks.onLocalChange = hooks0; }
        const local = { folders: await db.allFolders(), docs: await db.allDocs(), tombstones: await db.getTombstones() };
        const remote = await this.client.download();
        const merged = merge(local, remote?.data, this.lastSync);
        const localChanged = fingerprint(merged) !== fingerprint(local);
        if (localChanged) {
          const hooks = db.hooks.onLocalChange;
          db.hooks.onLocalChange = null; // kein neuer Sync durch das Übernehmen selbst
          try { await db.applySync(merged); } finally { db.hooks.onLocalChange = hooks; }
          await this.afterApply?.(merged);
        }
        const remoteChanged = !remote || fingerprint(merged) !== fingerprint(remote.data);
        let rev = remote?.rev || null;
        if (remoteChanged) {
          const res = await this.client.upload({ app: 'schreib-app', format: 1, savedAt: Date.now(), ...merged, conflicts: undefined }, rev);
          if (res.conflict) continue; // anderes Gerät war schneller → neu abgleichen
          rev = res.rev;
        }
        await this.save({ lastSync: Date.now(), rev });
        if (merged.conflicts) this.onConflict?.(merged.conflicts);
        return this.setStatus('idle');
      }
      throw new Error('Die Sync-Datei wurde ständig gleichzeitig geändert. Bitte gleich noch einmal versuchen.');
    } catch (e) {
      console.warn('Sync fehlgeschlagen', e);
      if (e.auth) this.reportAuth(e.message);
      else this.setStatus('error', e.message);
    }
  }

  // Abgelaufene Anmeldung anzeigen, aber nur einmal pro Anmeldung ausdrücklich darauf hinweisen
  reportAuth(message) {
    this.setStatus('auth', message);
    if (!this.authReported) this.onAuth?.();
    this.authReported = true;
  }
}
