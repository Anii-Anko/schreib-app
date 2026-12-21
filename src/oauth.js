// Gemeinsame Anmelde-Bausteine für alle Cloud-Anbieter (OAuth 2 per Weiterleitung, ohne eigenen Server).
const KEY = 'cloud-login';

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const randomString = (n = 64) => b64url(crypto.getRandomValues(new Uint8Array(n))).slice(0, n);
export const redirectUri = () => location.origin + location.pathname;

export async function pkce() {
  const verifier = randomString(64);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  return { verifier, params: { code_challenge: challenge, code_challenge_method: 'S256' } };
}

export const authError = (label) => Object.assign(new Error(`Die Anmeldung bei ${label} ist abgelaufen. Bitte neu verbinden.`), { auth: true });

// Merkt sich die laufende Anmeldung und leitet zum Anbieter weiter
export function redirectToLogin(url, params, saved) {
  const state = randomString(24);
  sessionStorage.setItem(KEY, JSON.stringify({ ...saved, state, hash: location.hash }));
  location.href = `${url}?${new URLSearchParams({ ...params, redirect_uri: redirectUri(), state })}`;
}

// Liest nach der Rückkehr die Antwort aus der Adresse und stellt die vorherige Adresse wieder her.
// Dropbox und Microsoft antworten in ?…, Google in #…. Liefert null, wenn keine Anmeldung läuft.
export function takeCallback() {
  const query = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.startsWith('#/') ? '' : location.hash.slice(1));
  const answer = [query, hash].find((p) => p.has('state') && (p.has('code') || p.has('access_token') || p.has('error')));
  if (!answer) return null;
  const saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
  sessionStorage.removeItem(KEY);
  history.replaceState(null, '', redirectUri() + (saved?.hash || ''));
  return { answer, saved };
}

export function checkCallback({ answer, saved }) {
  if (!saved || saved.state !== answer.get('state')) throw new Error('Anmeldung ungültig. Bitte noch einmal verbinden.');
  if (answer.has('error')) {
    const denied = answer.get('error') === 'access_denied';
    throw new Error(denied ? 'Anmeldung abgebrochen.' : `Anmeldung fehlgeschlagen: ${answer.get('error_description') || answer.get('error')}`);
  }
}

export const expiresAt = (seconds) => Date.now() + (Number(seconds) - 60) * 1000;
