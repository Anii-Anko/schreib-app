// Aufteilung in A4-Seiten für die Seitenansichten.
//
// Eine Seite („paged“): Neben dem Text liegen unsichtbare Abstandhalter (floats). Der Browser schiebt jede Zeile,
// die nicht mehr auf die Seite passt, von selbst über den Seitenrand hinweg auf die nächste Seite.
// Mehrere Seiten („paged multi“): Der Text läuft in Spalten, jede Spalte ist eine Seite. Wo der Browser es kann,
// stehen die Seiten in mehreren Reihen untereinander, sonst (Firefox) alle in einer Reihe.
//
// Maße in px bei 100 % Zoom, passend zu „.paged“ in style.css
export const PAGE = { width: 794, height: 1123, gap: 16, top: 96, bottom: 120, side: 96 };
const TEXT_W = PAGE.width - 2 * PAGE.side;
const TEXT_H = PAGE.height - PAGE.top - PAGE.bottom;
const STEP = PAGE.height + PAGE.gap;
const STEP_X = PAGE.width + PAGE.gap;

const canWrap = CSS.supports('column-wrap', 'wrap') && CSS.supports('column-height', '100px');
const breaksIn = (dom) => [...dom.querySelectorAll('hr[data-page-break]')];
const lastBottom = (dom) => {
  const rects = dom.lastElementChild?.getClientRects();
  return rects?.length ? rects[rects.length - 1] : dom.getBoundingClientRect();
};

function child(parent, name) {
  let el = parent.querySelector(`:scope > .${name}`);
  if (!el) {
    el = Object.assign(document.createElement('div'), { className: name });
    el.setAttribute('aria-hidden', 'true');
    parent.prepend(el);
  }
  return el;
}

function setCount(parent, n, make) {
  while (parent.childElementCount > n) parent.lastElementChild.remove();
  while (parent.childElementCount < n) parent.append(make());
}

function reset(page, dom) {
  for (const el of breaksIn(dom)) el.style.height = '';
  page.querySelector('.sheets')?.remove();
  dom.parentElement.querySelector('.page-gaps')?.remove();
  for (const p of ['min-height', 'zoom', '--cols', '--rows']) page.style.removeProperty(p);
}

const gap = () => {
  const pair = document.createElement('div');
  pair.append(document.createElement('i'), document.createElement('b'));
  return pair;
};

function layoutSingle(page, dom) {
  const gaps = child(dom.parentElement, 'page-gaps');
  const scale = page.getBoundingClientRect().width / PAGE.width; // Zoom
  const breaks = breaksIn(dom);
  let done = 0; // alle Umbrüche davor sitzen richtig
  let pages = 1;
  // Jeder Durchgang ergänzt fehlende Seiten oder richtet den ersten falsch sitzenden Umbruch aus.
  // Nach einer Änderung stimmen die übrigen meist noch, weil sich dahinter alles um ganze Seiten verschiebt.
  for (let i = 0; i < breaks.length + 60; i++) {
    const top = dom.getBoundingClientRect().top;
    pages = Math.max(1, Math.floor(((lastBottom(dom).bottom - top) / scale - 1) / STEP) + 1);
    if (gaps.childElementCount < pages) {
      setCount(gaps, pages + Math.ceil(pages / 4), gap);
      continue;
    }
    const at = (el) => {
      const r = el.getBoundingClientRect();
      const y = (r.top - top) / scale;
      return { offset: y - Math.floor((y + 0.5) / STEP) * STEP, height: r.height / scale };
    };
    while (done < breaks.length) {
      const { offset, height } = at(breaks[done]);
      if (Math.abs(offset + height - TEXT_H) > 1) break;
      done++;
    }
    if (done === breaks.length) break;
    const el = breaks[done++];
    el.style.height = '1px';
    el.style.height = `${Math.max(1, TEXT_H - at(el).offset - 0.25).toFixed(2)}px`;
  }
  setCount(gaps, pages, gap);
  page.style.minHeight = `${pages * STEP - PAGE.gap}px`;
  return pages;
}

function layoutMulti(page, dom, scroller, zoom) {
  // Ohne eigene Einstellung so groß, dass zwei Seiten nebeneinander passen
  const room = scroller.clientWidth - 32;
  const auto = Math.min(1, Math.floor((room / (2 * STEP_X - PAGE.gap)) * 100) / 100);
  const fit = Math.max(0.25, zoom || auto);
  page.style.zoom = fit;
  const cols = Math.max(1, Math.floor((room / fit + PAGE.gap) / STEP_X));
  if (canWrap) page.style.setProperty('--cols', cols);
  const origin = dom.getBoundingClientRect();
  if (!canWrap) {
    // Firefox kennt keinen erzwungenen Spaltenumbruch: Umbruch bis zum Seitenende strecken
    for (const el of breaksIn(dom)) {
      const offset = (r) => (r.top - origin.top) / fit;
      const r = el.getBoundingClientRect();
      if (Math.abs(offset(r) + r.height / fit - TEXT_H) <= 1) continue;
      el.style.height = '1px';
      el.style.height = `${Math.max(1, TEXT_H - offset(el.getBoundingClientRect()) - 0.25).toFixed(2)}px`;
    }
  }
  const end = lastBottom(dom);
  const col = Math.max(0, Math.floor(((end.left - origin.left) / fit + PAGE.gap) / STEP_X));
  const row = canWrap ? Math.max(0, Math.floor(((end.bottom - origin.top) / fit - 1) / STEP)) : 0;
  const pages = row * cols + col + 1;
  page.style.setProperty('--cols', canWrap ? Math.min(cols, pages) : pages);
  page.style.setProperty('--rows', row + 1);
  setCount(child(page, 'sheets'), pages, () => document.createElement('div'));
  return { pages, zoom: fit };
}

// Ohne Seitenansicht lässt sich die Seitenzahl nur schätzen: Text auf die Breite einer A4-Seite umrechnen
function estimate(dom) {
  const box = dom.getBoundingClientRect();
  const width = dom.clientWidth;
  if (!width) return 1;
  const scale = box.width / dom.offsetWidth;
  let from = box.top;
  let pages = 0;
  const add = (to) => { pages += Math.max(1, Math.ceil(((to - from) / scale) * (width / TEXT_W) / TEXT_H)); };
  for (const el of breaksIn(dom)) {
    const r = el.getBoundingClientRect();
    add(r.top);
    from = r.bottom;
  }
  add(lastBottom(dom).bottom);
  return pages;
}

// Richtet die Seiten neu aus und meldet Seitenzahl und Zoom als Ereignis „pages“.
export function layoutPages(dom) {
  const page = dom.closest('.page');
  const shell = dom.closest('.shell');
  if (!page || !shell || matchMedia('print').matches) return; // beim Drucken teilt der Browser selbst auf
  const rootStyle = getComputedStyle(document.documentElement);
  const zoom = parseFloat(rootStyle.getPropertyValue('--zoom')) || 1;
  const mode = !shell.classList.contains('paged') || matchMedia('(max-width: 820px)').matches ? ''
    : shell.classList.contains('multi') ? 'multi' : 'single';
  if (page.dataset.mode !== mode) {
    reset(page, dom);
    page.dataset.mode = mode;
    page.classList.toggle('wrap', mode === 'multi' && canWrap);
  }
  const result = mode === 'multi' ? layoutMulti(page, dom, page.closest('.scroller'), parseFloat(rootStyle.getPropertyValue('--multi-zoom')))
    : { pages: mode ? layoutSingle(page, dom) : estimate(dom), zoom };
  page.dispatchEvent(new CustomEvent('pages', { bubbles: true, detail: { ...result, exact: !!mode } }));
}

// Stehen alle Seiten in einer Reihe, blättert das Mausrad seitwärts. Passt eine Seite nicht ganz ins Fenster,
// geht es erst bis zu ihrem Ende und dann oben auf den nächsten Seiten weiter.
let lastFlip = 0;
export function wheelPages(scroller, e) {
  const page = scroller.querySelector('.page');
  if (canWrap || page?.dataset.mode !== 'multi' || e.ctrlKey || e.shiftKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  const maxY = scroller.scrollHeight - scroller.clientHeight;
  const maxX = scroller.scrollWidth - scroller.clientWidth;
  if (maxX < 1) return;
  if (maxY <= 1) {
    e.preventDefault();
    scroller.scrollLeft += e.deltaMode ? e.deltaY * 40 : e.deltaY;
    return;
  }
  const down = e.deltaY > 0;
  if (e.timeStamp - lastFlip < 350) return e.preventDefault(); // Nachlauf des Mausrads
  if (down ? scroller.scrollTop < maxY - 1 : scroller.scrollTop > 1) return;
  if (down ? scroller.scrollLeft >= maxX - 1 : scroller.scrollLeft <= 1) return;
  e.preventDefault();
  lastFlip = e.timeStamp;
  const step = STEP_X * parseFloat(page.style.zoom);
  const visible = Math.max(1, Math.floor(scroller.clientWidth / step));
  const current = Math.round(scroller.scrollLeft / step);
  scroller.scrollTo({ left: (current + (down ? visible : -visible)) * step, top: down ? 0 : maxY, behavior: 'instant' });
}

export function clearPages(dom) {
  const page = dom.closest('.page');
  if (!page) return;
  reset(page, dom);
  delete page.dataset.mode;
}
