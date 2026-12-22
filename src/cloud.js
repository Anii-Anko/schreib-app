// Alle Cloud-Anbieter für den Sync. Jeder Client kann download(), upload(data, rev) und revoke();
// needsLogin() gibt es nur bei Anbietern, deren Anmeldung regelmäßig abläuft.
import * as config from './config.js';
import * as dropbox from './dropbox.js';
import * as google from './google-drive.js';
import * as onedrive from './onedrive.js';
import { checkCallback, redirectUri, takeCallback } from './oauth.js';

const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
const address = `<code class="copyable">${redirectUri()}</code>`;

export const PROVIDERS = {
  dropbox: {
    label: 'Dropbox', Client: dropbox.DropboxClient, ...dropbox,
    clientId: config.DROPBOX_APP_KEY, setting: 'dropboxKey', idLabel: 'Dropbox App-Key', idExample: 'z. B. abc123xyz',
    place: 'im Ordner <code>Apps/…</code> als <code>schreibstube-sync.json</code>',
    about: 'Die App bekommt nur Zugriff auf ihren eigenen Ordner in deiner Dropbox. Du bleibst dauerhaft verbunden.',
    steps: [
      `${link('https://www.dropbox.com/developers/apps', 'dropbox.com/developers/apps')} öffnen → <b>Create app</b> → <b>Scoped access</b> → <b>App folder</b> → Namen vergeben.`,
      'Reiter <b>Permissions</b>: <code>files.content.read</code> und <code>files.content.write</code> anhaken → <b>Submit</b>.',
      `Reiter <b>Settings</b>: unter <b>Redirect URIs</b> diese Adresse hinzufügen: ${address} <b>Allow public clients</b> muss auf <b>Allow</b> stehen.`,
      'Den <b>App key</b> kopieren und unten einfügen.',
    ],
  },
  google: {
    label: 'Google Drive', Client: google.GoogleDriveClient, ...google,
    clientId: config.GOOGLE_CLIENT_ID, setting: 'googleClientId', idLabel: 'Google Client-ID', idExample: '….apps.googleusercontent.com',
    place: 'als <code>schreibstube-sync.json</code> in „Meine Ablage“',
    about: 'Die App sieht nur die Datei, die sie selbst anlegt. Google meldet Web-Apps nach etwa einer Stunde ab. Dann wird die Wolke oben rot, und ein Klick darauf verbindet wieder.',
    invite: 'Diese Verbindung ist noch im Test. Sie klappt nur mit Google-Adressen, die für den Test eingeladen sind.',
    steps: [
      `${link('https://console.cloud.google.com', 'console.cloud.google.com')} öffnen und ein neues Projekt anlegen.`,
      '<b>APIs &amp; Services → Library</b>: nach <b>Google Drive API</b> suchen → <b>Enable</b>.',
      '<b>Google Auth Platform → Get started</b>: App-Name und E-Mail eintragen, bei Audience <b>External</b> wählen.',
      '<b>Data Access → Add or remove scopes</b>: <code>.../auth/drive.file</code> anhaken und speichern.',
      '<b>Audience → Publish app</b> anklicken.',
      `<b>Clients → Create client → Web application</b>: unter <b>Authorized redirect URIs</b> diese Adresse eintragen: ${address}`,
      'Die <b>Client ID</b> kopieren und unten einfügen.',
    ],
  },
  onedrive: {
    label: 'OneDrive', Client: onedrive.OneDriveClient, ...onedrive,
    clientId: config.MICROSOFT_CLIENT_ID, setting: 'microsoftClientId', idLabel: 'Microsoft Client-ID', idExample: '00000000-0000-0000-…',
    place: 'im Ordner <code>Apps/…</code> als <code>schreibstube-sync.json</code>',
    about: 'Die App bekommt nur Zugriff auf ihren eigenen Ordner in deinem OneDrive. Microsoft verlangt alle 24 Stunden eine kurze neue Anmeldung, meist reicht ein Klick auf die Wolke oben.',
    steps: [
      `Ein Azure-Konto anlegen, falls du noch keins hast: ${link('https://azure.microsoft.com/free', 'azure.microsoft.com/free')}. Microsoft verlangt das für eigene Apps.`,
      `${link('https://entra.microsoft.com', 'entra.microsoft.com')} öffnen → <b>Entra ID → App registrations → New registration</b> → Namen vergeben.`,
      'Bei <b>Supported account types</b> die Option <b>Any Entra ID Tenant + Personal Microsoft accounts</b> wählen → <b>Register</b>.',
      `<b>Authentication → Add Redirect URI → Single-page application</b>: diese Adresse eintragen: ${address}`,
      'Auf <b>Overview</b> die <b>Application (client) ID</b> kopieren und unten einfügen.',
    ],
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
