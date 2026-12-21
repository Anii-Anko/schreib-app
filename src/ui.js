// Kleine Oberflächen-Bausteine: Menüs, Dialoge, Hinweise.
import { icon } from './icons.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const fmt = (n) => (n || 0).toLocaleString('de-DE');

// ---------- Popup-Menü ----------
let openMenu = null;
export function closeMenu() {
  openMenu?.remove();
  openMenu = null;
}
export function showMenu(anchor, items, { x, y } = {}) {
  closeMenu();
  const el = document.createElement('div');
  el.className = 'menu';
  el.setAttribute('role', 'menu');
  for (const it of items) {
    if (it === '-') {
      el.appendChild(Object.assign(document.createElement('hr'), {}));
      continue;
    }
    if (it.heading) {
      const h = document.createElement('div');
      h.className = 'menu-heading';
      h.textContent = it.heading;
      el.appendChild(h);
      continue;
    }
    const b = document.createElement('button');
    b.setAttribute('role', 'menuitem');
    b.className = (it.danger ? 'danger ' : '') + (it.checked ? 'checked' : '');
    b.innerHTML = `${it.icon ? icon(it.icon) : ''}${it.dot ? `<span class="dot" style="background:${it.dot}"></span>` : ''}<span>${esc(it.label)}</span>`;
    b.disabled = !!it.disabled;
    b.onclick = (e) => {
      e.stopPropagation();
      closeMenu();
      it.action?.();
    };
    el.appendChild(b);
  }
  document.body.appendChild(el);
  const r = anchor ? anchor.getBoundingClientRect() : { left: x, right: x, bottom: y, top: y };
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  let left = Math.min(r.left, innerWidth - w - 8);
  let top = r.bottom + 4;
  if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 4);
  el.style.left = `${Math.max(8, left)}px`;
  el.style.top = `${top}px`;
  openMenu = el;
  el.querySelector('button:not([disabled])')?.focus();
  el.onkeydown = (e) => {
    const btns = [...el.querySelectorAll('button:not([disabled])')];
    const i = btns.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length]?.focus(); }
    if (e.key === 'Escape') { closeMenu(); anchor?.focus?.(); }
  };
}
document.addEventListener('pointerdown', (e) => {
  if (openMenu && !openMenu.contains(e.target)) closeMenu();
});
addEventListener('resize', closeMenu);

// ---------- Dialoge ----------
function dialog(html, { onOpen } = {}) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'dlg';
    d.innerHTML = html;
    document.body.appendChild(d);
    d.addEventListener('close', () => {
      resolve(d.returnValue);
      d.remove();
    });
    onOpen?.(d, resolve);
    d.showModal();
  });
}

export async function promptDialog(title, value = '', { okLabel = 'OK', placeholder = '' } = {}) {
  let input;
  const r = await dialog(`
    <form method="dialog">
      <h2>${esc(title)}</h2>
      <input name="v" value="${esc(value)}" placeholder="${esc(placeholder)}" maxlength="200" required>
      <div class="dlg-actions"><button value="cancel" formnovalidate>Abbrechen</button><button class="primary" value="ok">${esc(okLabel)}</button></div>
    </form>`, {
    onOpen: (d) => {
      input = d.querySelector('input');
      setTimeout(() => { input.focus(); input.select(); });
    },
  });
  return r === 'ok' ? input.value.trim() : null;
}

export async function confirmDialog(text, okLabel = 'Löschen') {
  const r = await dialog(`
    <form method="dialog">
      <p>${esc(text)}</p>
      <div class="dlg-actions"><button value="cancel">Abbrechen</button><button class="primary danger-bg" value="ok">${esc(okLabel)}</button></div>
    </form>`);
  return r === 'ok';
}

// Ordner auswählen. Gibt die Ordner-ID zurück, '' für oberste Ebene, undefined bei Abbruch.
export async function pickFolder(title, folderTree, excluded = new Set()) {
  const rows = [`<label class="pick"><input type="radio" name="f" value="" checked> <span>📁 Oberste Ebene</span></label>`];
  const walk = (parentId, depth) => {
    for (const f of folderTree(parentId)) {
      if (excluded.has(f.id)) continue;
      rows.push(`<label class="pick" style="padding-left:${12 + depth * 18}px"><input type="radio" name="f" value="${f.id}"> <span>📁 ${esc(f.name)}</span></label>`);
      walk(f.id, depth + 1);
    }
  };
  walk(null, 1);
  let form;
  const r = await dialog(`
    <form method="dialog">
      <h2>${esc(title)}</h2>
      <div class="pick-list">${rows.join('')}</div>
      <div class="dlg-actions"><button value="cancel">Abbrechen</button><button class="primary" value="ok">Auswählen</button></div>
    </form>`, { onOpen: (d) => (form = d.querySelector('form')) });
  return r === 'ok' ? new FormData(form).get('f') : undefined;
}

export function customDialog(html, onOpen) {
  return dialog(html, { onOpen });
}

// ---------- Hinweis ----------
export function toast(text, ms = 3000) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.setAttribute('role', 'status');
  t.textContent = text;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}

// Meldung, die stehen bleibt, bis man sie schließt. Der Cursor bleibt dabei im Text.
export function noticeCard({ title, text, iconName, actions }) {
  const el = document.createElement('div');
  el.className = 'notice';
  el.setAttribute('role', 'status');
  el.innerHTML = `${icon(iconName, 22)}<div><strong>${esc(title)}</strong><p>${esc(text)}</p><div class="dlg-actions"></div></div>`;
  const close = () => el.remove();
  for (const a of actions) {
    const b = document.createElement('button');
    b.className = a.primary ? 'primary' : '';
    b.textContent = a.label;
    b.onmousedown = (e) => e.preventDefault();
    b.onclick = () => { close(); a.action?.(); };
    el.querySelector('.dlg-actions').appendChild(b);
  }
  document.body.appendChild(el);
  return { close };
}
