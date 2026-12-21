// Pomodoro-Timer: Dauer wählen, Start/Pause, Zurücksetzen, am Ende
// (ohne Ton) eine Meldung mit den in dieser Zeit geschriebenen Wörtern.
import * as db from './db.js';
import { showMenu, toast, promptDialog, noticeCard, fmt } from './ui.js';
import { icon } from './icons.js';

const CHOICES = [5, 10, 15, 20, 25, 30, 45, 60];
const t = { minutes: 25, endAt: null, remaining: 25 * 60 * 1000, timer: null, el: null, words: 0 };
let notice = null;

const fmtMin = (m) => `${String(m).replace('.', ',')} Minuten`;

const mmss = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

function render() {
  if (!t.el) return;
  const running = !!t.endAt;
  const left = running ? t.endAt - Date.now() : t.remaining;
  t.el.querySelector('.pomo-time').textContent = mmss(left);
  const btn = t.el.querySelector('[data-pomo=toggle]');
  btn.innerHTML = icon(running ? 'pause' : 'play');
  btn.title = running ? 'Pause' : 'Start';
  t.el.classList.toggle('running', running);
  t.el.classList.toggle('touched', running || t.remaining !== t.minutes * 60000);
}

// Vom Editor gemeldet: um so viele Wörter ist der Text gerade gewachsen (oder geschrumpft).
export function addWords(n) {
  if (t.endAt && Date.now() < t.endAt) t.words += n;
}

function wordsText(n) {
  const count = `${fmt(Math.abs(n))} ${Math.abs(n) === 1 ? 'Wort' : 'Wörter'}`;
  if (n > 0) return `Du hast ${count} geschrieben.`;
  if (n < 0) return `Dein Text ist ${count} kürzer geworden.`;
  return 'Diesmal sind keine Wörter dazugekommen.';
}

function showResult() {
  notice?.close();
  notice = noticeCard({
    title: wordsText(t.words),
    text: `${fmtMin(t.minutes)} sind um. Zeit für eine Pause!`,
    iconName: 'timer',
    actions: [{ label: 'Schließen' }, { label: 'Neue Runde', primary: true, action: start }],
  });
}

function tick() {
  if (t.endAt && Date.now() >= t.endAt) {
    t.endAt = null;
    t.remaining = t.minutes * 60000;
    clearInterval(t.timer);
    showResult();
    t.words = 0;
    t.el?.classList.add('ring');
    setTimeout(() => t.el?.classList.remove('ring'), 4000);
  }
  render();
}

export function start() {
  if (t.endAt) return;
  t.endAt = Date.now() + t.remaining;
  clearInterval(t.timer);
  t.timer = setInterval(tick, 500);
  render();
}
export function pause() {
  if (!t.endAt) return;
  t.remaining = t.endAt - Date.now();
  t.endAt = null;
  clearInterval(t.timer);
  render();
}
export function reset() {
  t.endAt = null;
  clearInterval(t.timer);
  t.remaining = t.minutes * 60000;
  t.words = 0;
  render();
}

export function pomodoroHTML() {
  return `<div class="pomodoro" title="Pomodoro-Timer">
    <span class="pomo-ic">${icon('timer', 15)}</span>
    <button class="pomo-time" data-pomo="choose" title="Dauer wählen">25:00</button>
    <button class="icon-btn" data-pomo="toggle" title="Start">${icon('play')}</button>
    <button class="icon-btn" data-pomo="reset" title="Zurücksetzen">${icon('reset')}</button>
  </div>`;
}

export async function mountPomodoro(el) {
  t.el = el;
  if (!t.endAt && t.remaining === t.minutes * 60000) {
    t.minutes = await db.getSetting('pomodoro', 25);
    t.remaining = t.minutes * 60000;
  }
  el.onclick = (e) => {
    const act = e.target.closest('[data-pomo]')?.dataset.pomo;
    if (act === 'toggle') (t.endAt ? pause() : start());
    if (act === 'reset') reset();
    if (act === 'choose') {
      const setMinutes = async (m) => {
        t.minutes = m;
        await db.setSetting('pomodoro', m);
        reset();
      };
      const list = [...new Set([...CHOICES, t.minutes])].sort((a, b) => a - b);
      showMenu(e.target.closest('button'), [
        { heading: 'Dauer' },
        ...list.map((m) => ({ label: `${fmtMin(m)}`, checked: m === t.minutes, action: () => setMinutes(m) })),
        '-',
        { label: 'Eigene Dauer …', icon: 'pencil', action: async () => {
          const v = await promptDialog('Eigene Pomodoro-Dauer in Minuten', String(t.minutes), { okLabel: 'Übernehmen', placeholder: 'z. B. 40 oder 12,5' });
          if (v == null) return;
          const m = Math.round(parseFloat(v.replace(',', '.')) * 10) / 10;
          if (!(m >= 0.5 && m <= 600)) return toast('Bitte eine Zahl zwischen 0,5 und 600 Minuten eingeben.');
          setMinutes(m);
        } },
      ]);
    }
  };
  render();
}
