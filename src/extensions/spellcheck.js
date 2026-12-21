// Rechtschreibprüfung als TipTap-Erweiterung: unterstreicht unbekannte Wörter.
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { textBlocks, rangeOf } from './textmap.js';

export const spellKey = new PluginKey('spellcheck');
const WORD = /\p{L}+(?:['’-]\p{L}+)*/gu;

// ---------- Worker-Anbindung (gemeinsam für alle Editoren) ----------
let worker = null;
let seq = 0;
const pending = new Map();
const cache = new Map(); // Sprachen + Wort → richtig?
const ck = (w) => `${spellState.langs.join('+')}|${w}`;
function call(msg) {
  if (!worker) {
    worker = new Worker(new URL('../spell-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const p = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) p?.reject(new Error(data.error));
      else p?.resolve(data.result);
    };
  }
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker.postMessage({ ...msg, id });
  });
}
export const suggest = (word) => call({ type: 'suggest', word, langs: spellState.langs });

export const spellState = { enabled: false, custom: new Set(), langs: ['de'] };
const known = (w) => spellState.custom.has(w) || spellState.custom.has(w.toLowerCase());

function decorate(doc) {
  if (!spellState.enabled) return DecorationSet.empty; // evtl. während der Prüfung ausgeschaltet
  const decos = [];
  for (const block of textBlocks(doc)) {
    for (const m of block.text.matchAll(WORD)) {
      const w = m[0];
      if (w.length < 2 || known(w) || cache.get(ck(w)) !== false) continue;
      const r = rangeOf(block, m.index, w.length);
      decos.push(Decoration.inline(r.from, r.to, { class: 'misspelled', 'data-word': w }));
    }
  }
  return DecorationSet.create(doc, decos);
}

function unknownWords(doc) {
  const words = new Set();
  doc.descendants((node) => {
    if (node.isText) for (const m of node.text.matchAll(WORD)) if (!cache.has(ck(m[0])) && !known(m[0])) words.add(m[0]);
  });
  return [...words];
}

export const Spellcheck = Extension.create({
  name: 'spellcheck',

  addProseMirrorPlugins() {
    let timer = null;
    const refresh = (view) => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        if (view.isDestroyed) return;
        if (!spellState.enabled) {
          if (spellKey.getState(view.state) !== DecorationSet.empty) view.dispatch(view.state.tr.setMeta(spellKey, DecorationSet.empty));
          return;
        }
        const words = unknownWords(view.state.doc);
        if (words.length) {
          try {
            const key = spellState.langs.join('+');
            const result = await call({ type: 'check', words, langs: spellState.langs });
            for (const [w, ok] of Object.entries(result)) cache.set(`${key}|${w}`, ok);
          } catch (e) {
            console.warn('Rechtschreibprüfung nicht verfügbar', e);
            return;
          }
        }
        if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(spellKey, decorate(view.state.doc)));
      }, 400);
    };

    return [
      new Plugin({
        key: spellKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, set) {
            const meta = tr.getMeta(spellKey);
            if (meta) return meta;
            return set.map(tr.mapping, tr.doc);
          },
        },
        props: { decorations: (state) => spellKey.getState(state) },
        view(view) {
          refresh(view);
          return {
            update(v, prev) {
              if (v.state.doc !== prev.doc) refresh(v);
            },
            destroy() { clearTimeout(timer); },
          };
        },
      }),
    ];
  },

  addCommands() {
    return {
      refreshSpellcheck: () => ({ view }) => {
        // Neu prüfen (z. B. nach An/Aus oder neuem Wörterbuch-Eintrag)
        view.dispatch(view.state.tr.setMeta(spellKey, spellState.enabled ? decorate(view.state.doc) : DecorationSet.empty));
        if (spellState.enabled) {
          const words = unknownWords(view.state.doc);
          if (words.length) {
            const key = spellState.langs.join('+');
            call({ type: 'check', words, langs: spellState.langs }).then((result) => {
              for (const [w, ok] of Object.entries(result)) cache.set(`${key}|${w}`, ok);
              if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(spellKey, decorate(view.state.doc)));
            }).catch(() => {});
          }
        }
        return true;
      },
    };
  },
});
