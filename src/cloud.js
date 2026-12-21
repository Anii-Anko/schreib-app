// Alle Cloud-Anbieter für den Sync. Jeder Client kann download(), upload(data, rev) und revoke();
// needsLogin() gibt es nur bei Anbietern, deren Anmeldung regelmäßig abläuft.
import * as config from './config.js';
import * as dropbox from './dropbox.js';
import * as google from './google-drive.js';
import * as onedrive from './onedrive.js';
import { checkCallback, takeCallback } from './oauth.js';

export const PROVIDERS = {
  dropbox: {
    label: 'Dropbox', Client: dropbox.DropboxClient, ...dropbox,
    clientId: config.DROPBOX_APP_KEY, setting: 'dropboxKey', idLabel: 'Dropbox App-Key', idExample: 'z. B. abc123xyz',
    place: 'im Ordner <code>Apps/…</code> als <code>schreibstube-sync.json</code>',
    about: 'Die App bekommt nur Zugriff auf ihren eigenen Ordner in deiner Dropbox. Du bleibst dauerhaft verbunden.',
  },
  google: {
    label: 'Google Drive', Client: google.GoogleDriveClient, ...google,
    clientId: config.GOOGLE_CLIENT_ID, setting: 'googleClientId', idLabel: 'Google Client-ID', idExample: '….apps.googleusercontent.com',
    place: 'als <code>schreibstube-sync.json</code> in „Meine Ablage“',
    about: 'Die App sieht nur die Datei, die sie selbst anlegt. Google meldet Web-Apps nach etwa einer Stunde ab. Dann wird die Wolke oben rot, und ein Klick darauf verbindet wieder.',
  },
  onedrive: {
    label: 'OneDrive', Client: onedrive.OneDriveClient, ...onedrive,
    clientId: config.MICROSOFT_CLIENT_ID, setting: 'microsoftClientId', idLabel: 'Microsoft Client-ID', idExample: '00000000-0000-0000-…',
    place: 'im Ordner <code>Apps/…</code> als <code>schreibstube-sync.json</code>',
    about: 'Die App bekommt nur Zugriff auf ihren eigenen Ordner in deinem OneDrive. Microsoft verlangt alle 24 Stunden eine kurze neue Anmeldung, meist reicht ein Klick auf die Wolke oben.',
  },
};

export { takeCallback };

// Schließt eine Anmeldung ab. Liefert { provider, creds } oder wirft einen Fehler.
export async function finishLogin(callback) {
  checkCallback(callback);
  const provider = callback.saved.provider;
  return { provider, creds: await PROVIDERS[provider].finishLogin(callback) };
}

// Prüft vor einer automatischen Weiterleitung, ob wirklich Internet da ist. Sonst stünde man offline vor einer Fehlerseite.
export async function loginReachable(provider) {
  const host = { google: 'https://accounts.google.com/generate_204', onedrive: 'https://login.microsoftonline.com/common/v2.0/.well-known/openid-configuration' }[provider];
  try {
    await fetch(host, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(4000) });
    return true;
  } catch {
    return false;
  }
}
