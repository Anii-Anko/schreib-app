// Finden & Ersetzen als TipTap-Erweiterung (hebt alle Treffer hervor).
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { textBlocks, rangeOf } from './textmap.js';

export const searchKey = new PluginKey('search');

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function findMatches(doc, query, { caseSensitive, wholeWord }) {
  if (!query) return [];
  let source = escapeRe(query);
  if (wholeWord) source = `(?<![\\p{L}\\p{N}])${source}(?![\\p{L}\\p{N}])`;
  const re = new RegExp(source, `gu${caseSensitive ? '' : 'i'}`);
  const out = [];
  for (const block of textBlocks(doc)) {
    for (const m of block.text.matchAll(re)) {
      if (!m[0].length) continue;
      out.push(rangeOf(block, m.index, m[0].length));
    }
  }
  return out;
}

function build(doc, s) {
  const matches = findMatches(doc, s.query, s);
  const current = matches.length ? Math.min(s.current, matches.length - 1) : -1;
  const decos = matches.map((m, i) =>
    Decoration.inline(m.from, m.to, { class: i === current ? 'search-hit current' : 'search-hit' }));
  return { ...s, matches, current, decos: DecorationSet.create(doc, decos) };
}

const empty = { query: '', caseSensitive: false, wholeWord: false, current: 0, matches: [], decos: DecorationSet.empty };

export const Search = Extension.create({
  name: 'search',

  addStorage() {
    return { onChange: null };
  },

  addProseMirrorPlugins() {
    const storage = this.storage;
    return [
      new Plugin({
        key: searchKey,
        state: {
          init: () => empty,
          apply(tr, s, _old, newState) {
            const meta = tr.getMeta(searchKey);
            if (meta) return build(newState.doc, { ...s, ...meta });
            if (tr.docChanged && s.query) return build(newState.doc, s);
            return s;
          },
        },
        props: { decorations: (state) => searchKey.getState(state).decos },
        view: () => ({
          update(view, prev) {
            const s = searchKey.getState(view.state);
            if (s !== searchKey.getState(prev)) storage.onChange?.(s);
          },
        }),
      }),
    ];
  },

  addCommands() {
    const go = (dir) => ({ state, dispatch, view }) => {
      const s = searchKey.getState(state);
      if (!s.matches.length) return false;
      const current = (s.current + dir + s.matches.length) % s.matches.length;
      if (dispatch) {
        const m = s.matches[current];
        const tr = state.tr.setMeta(searchKey, { current });
        tr.setSelection(state.selection.constructor.create(tr.doc, m.from, m.to));
        dispatch(tr.scrollIntoView());
        requestAnimationFrame(() => view.dom.querySelector('.search-hit.current')?.scrollIntoView({ block: 'center' }));
      }
      return true;
    };
    return {
      setSearch: (opts) => ({ state, dispatch }) => {
        dispatch?.(state.tr.setMeta(searchKey, { current: 0, ...opts }));
        return true;
      },
      clearSearch: () => ({ state, dispatch }) => {
        dispatch?.(state.tr.setMeta(searchKey, { query: '' }));
        return true;
      },
      findNext: () => go(1),
      findPrev: () => go(-1),
      replaceCurrent: (replacement) => ({ state, dispatch }) => {
        const s = searchKey.getState(state);
        const m = s.matches[s.current];
        if (!m) return false;
        if (dispatch) {
          const tr = state.tr;
          if (replacement) tr.insertText(replacement, m.from, m.to);
          else tr.delete(m.from, m.to);
          dispatch(tr);
        }
        return true;
      },
      replaceAll: (replacement) => ({ state, dispatch }) => {
        const s = searchKey.getState(state);
        if (!s.matches.length) return false;
        if (dispatch) {
          const tr = state.tr;
          for (const m of [...s.matches].reverse()) {
            if (replacement) tr.insertText(replacement, m.from, m.to);
            else tr.delete(m.from, m.to);
          }
          dispatch(tr);
        }
        return true;
      },
    };
  },
});
