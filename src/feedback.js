// Feedback aus der App: wird zuerst auf dem Gerät gemerkt und gesendet, sobald Internet da ist.
// Die Datenbank nimmt mit dem öffentlichen Schlüssel nur neue Einträge an, lesen kann man damit nichts
// (siehe supabase/feedback.sql).
import { FEEDBACK_URL, FEEDBACK_KEY } from './config.js';
import { getSetting, setSetting, uid } from './db.js';
import { customDialog, toast } from './ui.js';
import { icon } from './icons.js';

const QUEUE = 'feedbackQueue'; // steht in db.js bei LOCAL_ONLY, landet also nicht in Sicherungen
const APP_ID = 'schreib-app'; // Kurzname in der gemeinsamen Feedback-Datenbank
const MAX_TEXT = 5000;
const MAX_IMAGE = 700000; // Zeichen in Base64, gleiche Grenze wie in der Datenbank
const KINDS = { fehler: 'Etwas geht nicht', idee: 'Idee oder Wunsch', lob: 'Das gefällt mir', sonstiges: 'Sonstiges' };

export const feedbackEnabled = !!(FEEDBACK_URL && FEEDBACK_KEY);

// Entwurf überlebt versehentliches Schließen des Fensters
const draft = { art: 'fehler', text: '', screenshot: null };

function deviceInfo() {
  return {
    browser: navigator.userAgent.slice(0, 400),
    fenster: `${innerWidth}x${innerHeight}`,
    installiert: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
    stand: __BUILD_DATE__,
  };
}

// Verkleinert ein Bild, bis es in die Datenbank passt. Gibt JPEG als Base64 zurück.
async function shrinkImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    for (const [side, quality] of [[2000, 0.85], [1600, 0.75], [1200, 0.6], [800, 0.5]]) {
      const f = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * f));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * f));
      ctx.fillStyle = '#fff'; // JPEG kennt keine Transparenz
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', quality).split(',')[1];
      if (data && data.length <= MAX_IMAGE) return data;
    }
    throw new Error('zu groß');
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function post(entry) {
  const res = await fetch(FEEDBACK_URL, {
    method: 'POST',
    headers: { apikey: FEEDBACK_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify(entry),
    signal: AbortSignal.timeout(30000),
  });
  // 409: kam schon beim letzten Versuch an, nur die Antwort ging verloren
  if (!res.ok && res.status !== 409) throw new Error(`Feedback nicht angenommen (${res.status})`);
}

let running = null;
// Sendet alles Gemerkte. Gibt zurück, wie viele Einträge noch warten.
export function flushFeedback() {
  if (!feedbackEnabled) return Promise.resolve(0);
  running ??= (async () => {
    for (const entry of await getSetting(QUEUE, [])) {
      try {
        await post(entry);
        await setSetting(QUEUE, (await getSetting(QUEUE, [])).filter((x) => x.id !== entry.id));
      } catch (e) {
        console.warn('Feedback wartet:', e.message);
      }
    }
    return (await getSetting(QUEUE, [])).length;
  })().finally(() => { running = null; });
  return running;
}

async function submit(entry) {
  await setSetting(QUEUE, [...(await getSetting(QUEUE, [])), entry]);
  await running; // ein laufender Durchgang kennt den neuen Eintrag noch nicht
  await flushFeedback();
  const waiting = (await getSetting(QUEUE, [])).some((x) => x.id === entry.id);
  toast(waiting
    ? 'Danke! Dein Feedback ist gespeichert und wird gesendet, sobald es geht.'
    : 'Danke! Dein Feedback ist angekommen.', 5000);
}

export async function openFeedback() {
  const name = await getSetting('feedbackName', '');
  customDialog(`
    <form method="dialog" class="settings feedback">
      <h2>Feedback geben</h2>
      <label>Worum geht es? <select name="art">${Object.entries(KINDS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
      <label class="stack">Dein Feedback
        <textarea name="text" rows="5" maxlength="${MAX_TEXT}" required placeholder="Was ist dir aufgefallen? Was hast du davor gemacht?"></textarea></label>
      <div class="shot">
        <label class="small file-btn">${icon('image')} <span data-f="shot-label">Screenshot hinzufügen</span> <input type="file" accept="image/*" data-f="shot"></label>
        <span data-f="preview" hidden><img alt="Vorschau des Screenshots"><button type="button" class="icon-btn" data-f="shot-remove" title="Screenshot entfernen" aria-label="Screenshot entfernen">${icon('x')}</button></span>
      </div>
      <label class="stack">Dein Name (freiwillig) <input type="text" name="name" maxlength="80" autocomplete="off"></label>
      <p class="muted">Mitgeschickt werden nur deine Angaben hier, Browser, Fenstergröße und App-Stand. Deine Dokumente werden nicht gesendet. Achte darauf, was auf dem Screenshot zu sehen ist.</p>
      <div class="dlg-actions"><button value="cancel" formnovalidate>Abbrechen</button><button class="primary" value="ok">${icon('send')} Senden</button></div>
    </form>`, (dlg) => {
    const form = dlg.querySelector('form');
    const field = form.elements;
    field.art.value = draft.art;
    field.text.value = draft.text;
    field.name.value = name;
    const $ = (n) => dlg.querySelector(`[data-f=${n}]`);
    const showShot = () => {
      $('preview').hidden = !draft.screenshot;
      if (draft.screenshot) $('preview').querySelector('img').src = `data:image/jpeg;base64,${draft.screenshot}`;
      $('shot-label').textContent = draft.screenshot ? 'Anderer Screenshot' : 'Screenshot hinzufügen';
    };
    const send = dlg.querySelector('button[value=ok]');
    const attach = async (file) => {
      send.disabled = true;
      try {
        draft.screenshot = await shrinkImage(file);
        showShot();
      } catch {
        $('shot-label').textContent = 'Bild nicht lesbar, bitte ein anderes wählen';
      } finally {
        send.disabled = false;
      }
    };
    showShot();
    $('shot').addEventListener('change', (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (file) attach(file);
    });
    $('shot-remove').onclick = () => { draft.screenshot = null; showShot(); };
    dlg.addEventListener('paste', (e) => {
      const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'));
      if (file) { e.preventDefault(); attach(file); }
    });
    form.addEventListener('input', () => { draft.art = field.art.value; draft.text = field.text.value; });
    form.addEventListener('submit', (e) => {
      if (e.submitter?.value === 'cancel') return;
      const text = field.text.value.trim();
      if (!text) {
        e.preventDefault();
        field.text.focus();
        return;
      }
      const who = field.name.value.trim();
      const { screenshot } = draft;
      Object.assign(draft, { art: 'fehler', text: '', screenshot: null });
      setSetting('feedbackName', who);
      submit({ id: uid(), anwendung: APP_ID, art: field.art.value, text, name: who || null, geraet: deviceInfo(), screenshot })
        .catch((err) => toast(`Feedback konnte nicht gespeichert werden: ${err.message}`, 6000));
    });
    setTimeout(() => field.text.focus());
  });
}
