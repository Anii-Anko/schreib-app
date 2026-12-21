// Oberflächen-Stile „Mondlichtung“ und „Stille Seite“: Zeichnungen und Startseite.
// Alle Farben kommen aus den Theme-Variablen, deshalb passen die Bilder zu jedem Theme.
import { icon } from './icons.js';
import { esc, fmt } from './ui.js';

const n = (v) => v.toFixed(1);
const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Tanne mit der Spitze bei (0, -100) und dem Fuß bei (0, 0) */
function pine(seed) {
  const r = rng(seed), tiers = 6, half = 20 + r() * 5;
  const side = (dir) => Array.from({ length: tiers }, (_, i) => {
    const t = (i + 1) / tiers, up = 100 / tiers;
    return { x: dir * half * t ** 0.85 * (0.88 + r() * 0.24), y: -100 + 93 * t, up };
  });
  const left = side(-1).map(({ x, y, up }) =>
    `Q${n(x * 0.35)} ${n(y - up * 0.25)} ${n(x)} ${n(y + up * 0.12)}Q${n(x * 0.5)} ${n(y + up * 0.06)} ${n(x * 0.38)} ${n(y)}`).join('');
  const tiersRight = side(1).reverse();
  const right = tiersRight.map(({ x, y, up }, i) => {
    const next = tiersRight[i + 1];
    return `L${n(x * 0.38)} ${n(y)}Q${n(x * 0.5)} ${n(y + up * 0.06)} ${n(x)} ${n(y + up * 0.12)}Q${n(x * 0.35)} ${n(y - up * 0.25)} ${next ? `${n(next.x * 0.38)} ${n(next.y)}` : '0 -100'}`;
  }).join('');
  return `M0 -100${left}L-1.5 -6V3H1.5V-6${right}Z`;
}

const PINES = [11, 23, 37, 59].map(pine);

function forest(cls, W, H, layers, { grow }) {
  const r = rng(77);
  const symbols = PINES.map((d, i) => `<path id="${cls}-t${i}" d="${d}"/>`).join('');
  const body = layers.map(({ base, height, gap }, k) => {
    const y = H * base;
    let trees = '';
    for (let x = -10; x < W + 20; x += gap * (0.7 + r() * 0.9)) {
      // Links niedriger, damit Überschrift und Knöpfe frei stehen
      const near = grow ? 0.34 + 0.66 * Math.max(0, 1 - (W - x) / 900) : 1;
      const h = H * height * near * (0.55 + r() * 0.5);
      trees += `<use href="#${cls}-t${Math.floor(r() * PINES.length)}" transform="translate(${n(x)} ${n(y + 4)}) scale(${(h / 100).toFixed(2)})"/>`;
    }
    // Nebel vor den hinteren Baumreihen, damit der Boden weich ausläuft
    const mist = grow && k < layers.length - 1 ? `<rect y="${n(y - 90)}" width="${W}" height="${n(H * 0.3)}" fill="url(#${cls}-mist)"/>` : '';
    return `<g class="wood wood-${k + 1}"><path d="M0 ${n(y)}C${W * 0.3} ${n(y - 14)} ${W * 0.6} ${n(y + 12)} ${W} ${n(y - 12)}V${H}H0Z"/>${trees}</g>${mist}`;
  }).join('');
  return `<svg class="${cls}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><defs>${symbols}<linearGradient id="${cls}-mist" class="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-opacity="0"/><stop offset=".6" stop-opacity=".45"/><stop offset="1" stop-opacity="0"/></linearGradient></defs>${body}</svg>`;
}

function stars() {
  const r = rng(5);
  let s = '';
  for (let i = 0; i < 90; i++) s += `<circle cx="${n(r() * 2400)}" cy="${n(r() * 260)}" r="${n(0.5 + r())}" opacity="${n(0.25 + r() * 0.55)}"/>`;
  return `<svg class="stars" viewBox="0 0 2400 530" preserveAspectRatio="xMaxYMin slice" aria-hidden="true">${s}</svg>`;
}

/** Nachtwald: oben auf der Startseite, unten beim Schreiben */
const moonScene = () => `
  <div class="scene-home">${stars()}<div class="moon"></div>
    ${forest('wood-home', 2400, 530, [{ base: 0.74, height: 0.26, gap: 16 }, { base: 0.87, height: 0.36, gap: 25 }, { base: 0.98, height: 0.43, gap: 34 }], { grow: true })}</div>
  <div class="scene-doc">${forest('wood-doc', 2400, 430, [{ base: 0.55, height: 0.6, gap: 20 }, { base: 0.9, height: 0.85, gap: 30 }], { grow: false })}</div>`;

/** Zwei gezeichnete Zweige für die Stille Seite */
function twigs() {
  const W = 380, H = 500, leaves = 15;
  const twig = (cls, root, dir, bend, scale) => {
    const at = (t) => [root + dir * scale * (Math.sin(t * 1.5) * W * bend - t * 6), H - t * H * 0.92 * scale];
    let stem = `M${n(root)} ${H}`, out = '';
    for (let i = 1; i <= leaves; i++) {
      const t = i / leaves, [x, y] = at(t), [px, py] = at(t - 0.05);
      stem += `L${n(x)} ${n(y)}`;
      if (i < 3) continue;
      const len = 46 * scale * Math.sin(Math.PI * (1.08 - t * 0.96)) + 7, angle = Math.atan2(y - py, x - px);
      for (const q of [angle - 0.95, angle + 0.95]) {
        const ex = x + Math.cos(q) * len, ey = y + Math.sin(q) * len;
        const nx = -Math.sin(q) * len * 0.2, ny = Math.cos(q) * len * 0.2, mx = (x + ex) / 2, my = (y + ey) / 2;
        out += `M${n(x)} ${n(y)}Q${n(mx + nx)} ${n(my + ny)} ${n(ex)} ${n(ey)}Q${n(mx - nx)} ${n(my - ny)} ${n(x)} ${n(y)}Z`;
      }
    }
    return `<g class="${cls}"><path d="${out}"/><path class="stem" d="${stem}"/></g>`;
  };
  return `<svg class="twigs" viewBox="0 0 ${W} ${H}" aria-hidden="true">${twig('twig-1', W * 0.62, -1, 0.3, 1)}${twig('twig-2', W * 0.8, 1, 0.13, 0.7)}</svg>`;
}

/** Hintergrundbild zum Stil (leer beim klassischen Stil) */
export const decoHTML = (look) => ({ mond: moonScene, stille: twigs }[look]?.() ?? '');

// Kleine Bilder für die Liste „Zuletzt bearbeitet“; jedes Dokument behält seins
const MOTIFS = [
  '<path class="f" d="M15 4a9 9 0 1 0 5 13a8 8 0 0 1-5-13Z"/>',
  '<path class="f" d="M12 3l1.6 4.4L18 9l-4.400 1.600L12 15l-1.600-4.400L6 9l4.400-1.600Z"/><path d="M3 18q2.250-2.500 4.500 0t4.500 0 4.500 0 4.500 0"/>',
  '<path d="M9 6a3 3 0 0 1 6 0M7 9l2-3h6l2 3ZM7.500 9l-1 10h11l-1-10M6 19h12v2H6Z"/><path class="f" d="M12 11.500c2 2.500 1.500 4.500 0 5c-1.500-.5-2-2.500 0-5Z"/>',
  '<path d="M2 20L9 7l3 5 3-3.500L22 20Z"/><circle class="f" cx="18" cy="5" r="2"/>',
  '<path class="f" d="M19 4C11 5.500 7 11 8 17C15 16.500 20 12 19 4Z"/><path d="M5 21C7.500 15 11 11 15 8"/>',
];
const motif = (id) => {
  const sum = [...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return `<svg class="motif" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">${MOTIFS[sum % MOTIFS.length]}</svg>`;
};

/** Die letzten Zeilen des Textes, dort geht das Schreiben weiter */
export function lastLines(text, max = 190) {
  const t = (text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const tail = t.slice(-max);
  const sentence = tail.search(/[.!?…][“"»«]?\s+\S/);
  if (sentence > -1 && sentence < max * 0.55) return tail.slice(sentence).replace(/^[.!?…][“"»«]?\s+/, '');
  return `… ${tail.slice(tail.indexOf(' ') + 1)}`;
}

/** Startseite der neuen Stile. docs: neuestes zuerst, mit { id, name, path, words, date, status, text } */
export function welcomeHTML(look, docs, { today, goal }) {
  const [last, ...rest] = docs;
  const words = (d) => `${fmt(d.words)} ${d.words === 1 ? 'Wort' : 'Wörter'}`;
  const newDoc = (cls) => `<button class="${cls}" data-w="doc">${icon('file-plus', 18)} Neues Dokument</button>`;
  const newFolder = `<button class="small" data-w="folder">${icon('folder-plus', 18)} Neuer Ordner</button>`;
  if (!last) {
    return `<h1>Willkommen in deiner Schreibstube</h1>
      <p class="muted">Alles wird nur auf diesem Gerät gespeichert und funktioniert auch ohne Internet.</p>
      <div class="row-btns">${newDoc('primary')}${newFolder}</div>`;
  }
  const quote = lastLines(last.text);
  const excerpt = quote ? `<p class="excerpt">${esc(quote)}</p>` : '';
  if (look === 'mond') {
    const progress = goal > 0 ? `<span class="w-goal">Heute ${fmt(today)} / ${fmt(goal)} Wörter <span class="bar"><span class="fill" style="width:${Math.min(100, (today / goal) * 100)}%"></span></span></span>` : `<span>${words(last)}</span>`;
    return `<h1>Willkommen in deiner Schreibstube</h1>
      <div class="row-btns">${newDoc('primary')}${newFolder}</div>
      <div class="w-cols">
        <a class="w-last" href="#/d/${last.id}"><span class="w-kicker">Weiterschreiben</span><strong>${esc(last.name)}</strong>${excerpt}
          <span class="w-foot">${progress}<span class="w-go">${icon('pen', 19)}</span></span></a>
        ${rest.length ? `<section><h2>Zuletzt bearbeitet</h2><ul class="w-list">${rest.slice(0, 4).map((d) => `<li><a href="#/d/${d.id}"><span class="w-ic">${motif(d.id)}</span>
          <span class="w-txt"><strong>${esc(d.name)}</strong><span>${words(d)} · ${d.date}</span></span></a></li>`).join('')}</ul></section>` : ''}
      </div>`;
  }
  return `<p class="muted w-hello">Willkommen in deiner Schreibstube</p>
    <h1>${esc(last.name)}</h1>${excerpt}
    <div class="row-btns"><a class="primary" href="#/d/${last.id}">${icon('pen', 18)} Weiterschreiben</a>${newDoc('small')}${newFolder}</div>
    ${rest.length ? `<h2>Zuletzt bearbeitet</h2><ul class="w-list">${rest.slice(0, 5).map((d) => `<li><a href="#/d/${d.id}"><strong>${esc(d.name)}</strong>
      <span class="w-status"><span class="dot" style="background:${d.status.color}"></span>${esc(d.status.label)}</span><span class="w-words">${words(d)}</span></a></li>`).join('')}</ul>` : ''}`;
}
