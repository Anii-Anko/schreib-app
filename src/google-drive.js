// Google-Drive-Anbindung ohne eigenen Server. Google gibt reinen Browser-Apps keinen dauerhaften Zugang
// (der Code-Tausch verlangt ein „Client secret“), deshalb bekommt die App einen Zugang für etwa eine Stunde
// und meldet sich danach per Weiterleitung neu an. Die App sieht nur Dateien, die sie selbst angelegt hat.
import { authError, expiresAt, redirectToLogin } from './oauth.js';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FILE_NAME = 'schreibstube-sync.json';
const SMALL = 5 * 1000 * 1000; // bis 5 MB in einer Anfrage, darüber in zwei Schritten

export async function startLogin(clientId, { silent = false, hint } = {}) {
  redirectToLogin(AUTH_URL, {
    client_id: clientId, response_type: 'token', scope: SCOPE,
    ...(silent ? { prompt: 'none' } : {}), ...(hint ? { login_hint: hint } : {}),
  }, { provider: 'google', clientId, silent });
}

export async function finishLogin({ answer, saved }) {
  if (!(answer.get('scope') || '').split(' ').includes(SCOPE)) throw new Error('Der Zugriff auf Google Drive wurde nicht erlaubt. Bitte noch einmal verbinden und das Häkchen setzen.');
  const creds = { clientId: saved.clientId, accessToken: answer.get('access_token'), expiresAt: expiresAt(answer.get('expires_in')) };
  // Konto merken, damit die nächste Anmeldung ohne Kontoauswahl auskommt
  try {
    const res = await fetch(`${API}/about?fields=user(emailAddress,permissionId)`, { headers: { Authorization: `Bearer ${creds.accessToken}` } });
    const { user } = await res.json();
    creds.account = user?.permissionId;
    creds.hint = user?.emailAddress;
  } catch { /* nur Komfort */ }
  return creds;
}

export class GoogleDriveClient {
  constructor(creds) {
    this.creds = creds;
  }

  needsLogin() {
    return !this.creds.accessToken || Date.now() >= this.creds.expiresAt;
  }

  async request(url, options = {}) {
    if (this.needsLogin()) throw authError('Google Drive');
    const res = await fetch(url, { cache: 'no-store', ...options, headers: { ...options.headers, Authorization: `Bearer ${this.creds.accessToken}` } });
    if (res.status === 401) {
      this.creds.expiresAt = 0;
      throw authError('Google Drive');
    }
    if (res.status === 403) {
      const body = await res.text();
      if (/accessNotConfigured|SERVICE_DISABLED/.test(body)) throw new Error('Im Google-Projekt ist die „Google Drive API“ noch nicht aktiviert.');
      if (body.includes('storageQuotaExceeded')) throw new Error('Dein Google-Drive-Speicher ist voll.');
      throw new Error('Google Drive hat den Zugriff abgelehnt (403).');
    }
    return res;
  }

  async json(url, options) {
    const res = await this.request(url, options);
    if (!res.ok) throw new Error(`Google Drive antwortet nicht (${res.status}).`);
    return res.json();
  }

  // Die älteste Sync-Datei gilt, falls es durch gleichzeitiges Anlegen einmal zwei gibt
  async find() {
    const q = new URLSearchParams({
      q: `name = '${FILE_NAME}' and trashed = false`, orderBy: 'createdTime', spaces: 'drive', fields: 'files(id,headRevisionId)',
    });
    return (await this.json(`${API}/files?${q}`)).files[0] || null;
  }

  async download() {
    const file = await this.find();
    if (!file) return null;
    // Die Version stammt von vor dem Lesen: Ändert sich die Datei dazwischen, fällt das beim Schreiben auf
    return { data: await this.json(`${API}/files/${file.id}?alt=media`), rev: `${file.id}:${file.headRevisionId}` };
  }

  // Drive kennt kein „nur schreiben, wenn unverändert“. Darum wird die Version direkt vorher geprüft.
  // Kommt in dem kurzen Moment doch ein anderes Gerät dazwischen, holt dessen nächster Abgleich seine Änderungen zurück.
  async upload(data, rev) {
    const body = new Blob([JSON.stringify(data)], { type: 'application/json' });
    if (rev) {
      const [id, revision] = rev.split(':');
      const res = await this.request(`${API}/files/${id}?fields=headRevisionId,trashed`);
      if (res.status === 404) return { conflict: true };
      if (!res.ok) throw new Error(`Google Drive antwortet nicht (${res.status}).`);
      const now = await res.json();
      if (now.trashed || now.headRevisionId !== revision) return { conflict: true };
      const file = await this.write('PATCH', `/files/${id}`, {}, body);
      return { rev: `${file.id}:${file.headRevisionId}` };
    }
    if (await this.find()) return { conflict: true };
    const file = await this.write('POST', '/files', { name: FILE_NAME, mimeType: 'application/json' }, body);
    const first = await this.find();
    if (first && first.id !== file.id) {
      await this.request(`${API}/files/${file.id}`, { method: 'DELETE' });
      return { conflict: true };
    }
    return { rev: `${file.id}:${file.headRevisionId}` };
  }

  async write(method, path, meta, body) {
    const url = (type) => `${UPLOAD}${path}?uploadType=${type}&fields=id,headRevisionId`;
    if (body.size <= SMALL) {
      const boundary = `schreibstube-${crypto.randomUUID()}`;
      return this.json(url('multipart'), {
        method,
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: new Blob([
          `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`,
          `--${boundary}\r\nContent-Type: application/json\r\n\r\n`, body, `\r\n--${boundary}--`,
        ]),
      });
    }
    const start = await this.request(url('resumable'), {
      method,
      headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/json' },
      body: JSON.stringify(meta),
    });
    const target = start.headers.get('Location');
    if (!start.ok || !target) throw new Error(`Upload fehlgeschlagen (${start.status}).`);
    return this.json(target, { method: 'PUT', body });
  }

  // Kein Widerruf bei Google: Er würde auch alle anderen Geräte abmelden.
  async revoke() {}
}
