// Dropbox-Anbindung ohne eigenen Server: Anmeldung per OAuth 2 mit PKCE,
// danach Lesen und Schreiben einer einzigen Datei im App-Ordner des Nutzers.
const AUTH_URL = 'https://www.dropbox.com/oauth2/authorize';
const TOKEN_URL = 'https://api.dropboxapi.com/oauth2/token';
const CONTENT = 'https://content.dropboxapi.com/2/files';
export const FILE_PATH = '/schreibstube-sync.json';

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomString = (n = 64) => b64url(crypto.getRandomValues(new Uint8Array(n))).slice(0, n);
export const redirectUri = () => location.origin + location.pathname;

// Schritt 1: zur Dropbox-Anmeldung weiterleiten
export async function startLogin(appKey) {
  const verifier = randomString(64);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = randomString(24);
  sessionStorage.setItem('dbx-pkce', JSON.stringify({ verifier, state, appKey, hash: location.hash }));
  const params = new URLSearchParams({
    client_id: appKey, response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256',
    redirect_uri: redirectUri(), token_access_type: 'offline', state,
  });
  location.href = `${AUTH_URL}?${params}`;
}

// Schritt 2: nach der Rückkehr den Code gegen Zugangsdaten tauschen
export async function finishLogin() {
  const q = new URLSearchParams(location.search);
  if (!q.has('code') && !q.has('error')) return null;
  const saved = JSON.parse(sessionStorage.getItem('dbx-pkce') || 'null');
  sessionStorage.removeItem('dbx-pkce');
  history.replaceState(null, '', redirectUri() + (saved?.hash || location.hash));
  if (q.has('error')) throw new Error(q.get('error_description') || 'Anmeldung abgebrochen.');
  if (!saved || saved.state !== q.get('state')) throw new Error('Anmeldung ungültig. Bitte noch einmal verbinden.');
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code', code: q.get('code'), client_id: saved.appKey,
      code_verifier: saved.verifier, redirect_uri: redirectUri(),
    }),
  });
  if (!res.ok) throw new Error(`Anmeldung fehlgeschlagen (${res.status}).`);
  const t = await res.json();
  return {
    appKey: saved.appKey, refreshToken: t.refresh_token, accessToken: t.access_token,
    expiresAt: Date.now() + (t.expires_in - 60) * 1000, account: t.account_id,
  };
}

export class DropboxClient {
  constructor(creds, onCreds) {
    this.creds = creds;
    this.onCreds = onCreds;
  }

  async token() {
    if (this.creds.accessToken && Date.now() < this.creds.expiresAt) return this.creds.accessToken;
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: this.creds.refreshToken, client_id: this.creds.appKey }),
    });
    if (res.status === 400 || res.status === 401) throw Object.assign(new Error('Die Verbindung zu Dropbox ist abgelaufen. Bitte neu verbinden.'), { auth: true });
    if (!res.ok) throw new Error(`Dropbox antwortet nicht (${res.status}).`);
    const t = await res.json();
    this.creds = { ...this.creds, accessToken: t.access_token, expiresAt: Date.now() + (t.expires_in - 60) * 1000 };
    await this.onCreds?.(this.creds);
    return this.creds.accessToken;
  }

  // Liefert { data, rev } oder null, wenn es die Datei noch nicht gibt
  async download() {
    const res = await fetch(`${CONTENT}/download`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await this.token()}`, 'Dropbox-API-Arg': JSON.stringify({ path: FILE_PATH }) },
    });
    if (res.status === 409) {
      const body = await res.text();
      if (body.includes('not_found')) return null;
      throw new Error('Dropbox-Datei konnte nicht gelesen werden.');
    }
    if (res.status === 401) throw Object.assign(new Error('Die Verbindung zu Dropbox ist abgelaufen. Bitte neu verbinden.'), { auth: true });
    if (!res.ok) throw new Error(`Download fehlgeschlagen (${res.status}).`);
    const meta = JSON.parse(res.headers.get('dropbox-api-result') || '{}');
    return { data: JSON.parse(await res.text()), rev: meta.rev };
  }

  // Schreibt nur, wenn die Datei seit dem Lesen unverändert ist (rev). Sonst { conflict: true }.
  async upload(data, rev) {
    const mode = rev ? { '.tag': 'update', update: rev } : { '.tag': 'add' };
    const res = await fetch(`${CONTENT}/upload`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${await this.token()}`,
        'Content-Type': 'application/octet-stream',
        'Dropbox-API-Arg': JSON.stringify({ path: FILE_PATH, mode, autorename: false, mute: true }),
      },
      body: JSON.stringify(data),
    });
    if (res.status === 409) return { conflict: true };
    if (res.status === 401) throw Object.assign(new Error('Die Verbindung zu Dropbox ist abgelaufen. Bitte neu verbinden.'), { auth: true });
    if (!res.ok) throw new Error(`Upload fehlgeschlagen (${res.status}).`);
    return { rev: (await res.json()).rev };
  }

  async revoke() {
    try {
      await fetch('https://api.dropboxapi.com/2/auth/token/revoke', { method: 'POST', headers: { Authorization: `Bearer ${await this.token()}` } });
    } catch { /* egal */ }
  }
}
