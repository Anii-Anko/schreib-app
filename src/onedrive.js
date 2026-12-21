// OneDrive-Anbindung über Microsoft Graph ohne eigenen Server: Anmeldung per OAuth 2 mit PKCE.
// Die App bekommt nur ihren eigenen Ordner (Apps/<App-Name>). Microsoft lässt Browser-Apps
// höchstens 24 Stunden angemeldet; danach folgt eine kurze Weiterleitung zur Anmeldeseite.
import { authError, expiresAt, pkce, redirectToLogin, redirectUri } from './oauth.js';

const LOGIN = 'https://login.microsoftonline.com/common/oauth2/v2.0';
const FILE = 'https://graph.microsoft.com/v1.0/me/drive/special/approot:/schreibstube-sync.json';
const SCOPE = 'openid profile offline_access https://graph.microsoft.com/Files.ReadWrite.AppFolder';
const LOGIN_LIFETIME = 24 * 3600 * 1000;

export async function startLogin(clientId, { silent = false, hint } = {}) {
  const { verifier, params } = await pkce();
  redirectToLogin(`${LOGIN}/authorize`, {
    client_id: clientId, response_type: 'code', response_mode: 'query', scope: SCOPE, ...params,
    ...(silent ? { prompt: 'none' } : {}), ...(hint ? { login_hint: hint } : {}),
  }, { provider: 'onedrive', clientId, verifier, silent });
}

const readIdToken = (token) => {
  try {
    const bytes = Uint8Array.from(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return {};
  }
};

export async function finishLogin({ answer, saved }) {
  const res = await fetch(`${LOGIN}/token`, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code', code: answer.get('code'), client_id: saved.clientId,
      code_verifier: saved.verifier, redirect_uri: redirectUri(), scope: SCOPE,
    }),
  });
  const t = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Anmeldung fehlgeschlagen (${res.status}). ${t.error_description?.split('\n')[0] || ''}`.trim());
  const who = readIdToken(t.id_token);
  return {
    clientId: saved.clientId, refreshToken: t.refresh_token, accessToken: t.access_token,
    expiresAt: expiresAt(t.expires_in), loginAt: Date.now(), account: who.sub, hint: who.preferred_username,
  };
}

export class OneDriveClient {
  constructor(creds, onCreds) {
    this.creds = creds;
    this.onCreds = onCreds;
  }

  needsLogin() {
    if (this.creds.accessToken && Date.now() < this.creds.expiresAt) return false;
    return !this.creds.refreshToken || Date.now() > this.creds.loginAt + LOGIN_LIFETIME;
  }

  async token() {
    if (this.creds.accessToken && Date.now() < this.creds.expiresAt) return this.creds.accessToken;
    if (this.needsLogin()) throw authError('OneDrive');
    const res = await fetch(`${LOGIN}/token`, {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: this.creds.refreshToken, client_id: this.creds.clientId, scope: SCOPE }),
    });
    if (res.status === 400 || res.status === 401) {
      this.creds = { ...this.creds, refreshToken: null };
      await this.onCreds?.(this.creds);
      throw authError('OneDrive');
    }
    if (!res.ok) throw new Error(`OneDrive antwortet nicht (${res.status}).`);
    const t = await res.json();
    this.creds = { ...this.creds, accessToken: t.access_token, refreshToken: t.refresh_token || this.creds.refreshToken, expiresAt: expiresAt(t.expires_in) };
    await this.onCreds?.(this.creds);
    return this.creds.accessToken;
  }

  async request(url, options = {}) {
    const res = await fetch(url, { cache: 'no-store', ...options, headers: { ...options.headers, Authorization: `Bearer ${await this.token()}` } });
    if (res.status === 401) {
      this.creds = { ...this.creds, accessToken: null, refreshToken: null };
      await this.onCreds?.(this.creds);
      throw authError('OneDrive');
    }
    if (res.status === 507) throw new Error('Dein OneDrive-Speicher ist voll.');
    return res;
  }

  async download() {
    const res = await this.request(FILE);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Download fehlgeschlagen (${res.status}).`);
    const item = await res.json();
    // Der Inhalt liegt unter einer eigenen, kurzlebigen Adresse und wird ohne Zugangsdaten geladen
    const file = await fetch(item['@microsoft.graph.downloadUrl'], { cache: 'no-store' });
    if (!file.ok) throw new Error(`Download fehlgeschlagen (${file.status}).`);
    return { data: await file.json(), rev: item.eTag };
  }

  // Schreibt nur, wenn die Datei seit dem Lesen unverändert ist (rev). Sonst { conflict: true }.
  async upload(data, rev) {
    const res = await this.request(`${FILE}:/content${rev ? '' : '?@microsoft.graph.conflictBehavior=fail'}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...(rev ? { 'If-Match': rev } : {}) },
      body: JSON.stringify(data),
    });
    if (res.status === 409 || res.status === 412) return { conflict: true };
    if (!res.ok) throw new Error(`Upload fehlgeschlagen (${res.status}).`);
    return { rev: (await res.json()).eTag };
  }

  async revoke() {}
}
