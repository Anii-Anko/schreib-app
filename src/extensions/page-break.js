// Szenentrenner und Seitenumbruch (Strg+Enter bzw. Cmd+Return).
//
// Der Umbruch ist ein Szenentrenner mit dem Attribut pageBreak und kein eigener Knotentyp:
// Ältere App-Versionen auf anderen Geräten würden ein Dokument mit unbekanntem Knotentyp leer öffnen.
import { HorizontalRule } from '@tiptap/extension-horizontal-rule';
import { Plugin, PluginKey, Selection } from '@tiptap/pm/state';
import { canSplit } from '@tiptap/pm/transform';
import { clearPages, layoutPages } from './pages.js';

const isPageBreak = (node) => node?.type.name === 'horizontalRule' && node.attrs.pageBreak;

function insertPageBreak(tr, schema) {
  const pageBreak = schema.nodes.horizontalRule.create({ pageBreak: true });
  const paragraph = (attrs) => schema.nodes.paragraph.create(attrs);
  if (tr.selection.node) {
    // Ein Trenner ist markiert: dahinter einfügen statt ihn zu ersetzen
    const { $to } = tr.selection;
    const at = $to.depth ? $to.after(1) : $to.pos;
    tr.insert(at, [pageBreak, paragraph()]);
    return tr.setSelection(Selection.near(tr.doc.resolve(at + 1)));
  }
  tr.deleteSelection();
  const { $from } = tr.selection;

  // Am Ende eines Absatzes oder einer Überschrift geht es auf der neuen Seite mit einem leeren Absatz weiter
  const block = $from.parent;
  if (!$from.depth || ($from.depth === 1 && block.content.size && $from.parentOffset === block.content.size)) {
    const at = $from.depth ? $from.after(1) : $from.pos;
    tr.insert(at, [pageBreak, paragraph({ textAlign: block.attrs.textAlign })]);
    return tr.setSelection(Selection.near(tr.doc.resolve(at + 1)));
  }

  // Sonst alles ab dem Cursor auf die neue Seite. Steht er ganz vorn, vor dem Block trennen,
  // damit keine leere Überschrift oder leerer Listenpunkt zurückbleibt.
  let at = $from.pos;
  let depth = $from.depth;
  while (depth > 0 && at === $from.start(depth)) at = $from.before(depth--);
  if (depth && !canSplit(tr.doc, at, depth)) {
    at = $from.pos;
    depth = $from.depth;
  }
  if (depth) {
    const list = $from.node(1);
    const items = $from.index(1) + (at === $from.pos || depth > 1 ? 1 : 0);
    tr.split(at, depth);
    at += depth;
    if (list.type.name === 'orderedList') tr.setNodeAttribute(at, 'start', (list.attrs.start ?? 1) + items);
  }
  tr.insert(at, pageBreak);
  return tr.setSelection(Selection.near(tr.doc.resolve(at + 1)));
}

export const SeparatorAndPageBreak = HorizontalRule.extend({
  priority: 1000, // vor dem Zeilenumbruch, der sonst auch auf Strg+Enter liegt

  addAttributes() {
    return {
      pageBreak: {
        default: false,
        parseHTML: (el) => el.hasAttribute('data-page-break'),
        renderHTML: ({ pageBreak }) => (pageBreak ? { 'data-page-break': '' } : {}),
      },
    };
  },

  addCommands() {
    return {
      ...this.parent?.(),
      setPageBreak: () => ({ tr, state, dispatch }) => {
        if (dispatch) insertPageBreak(tr, state.schema).scrollIntoView();
        return true;
      },
    };
  },

  addKeyboardShortcuts() {
    // Umbruch direkt neben dem Cursor mit einem Tastendruck löschen
    const remove = (dir) => () => this.editor.commands.command(({ tr, dispatch }) => {
      const { empty, $from } = tr.selection;
      const edge = dir < 0 ? 0 : $from.parent.content.size;
      if (!empty || $from.depth !== 1 || $from.parentOffset !== edge) return false;
      const pos = dir < 0 ? $from.before() : $from.after();
      const $pos = tr.doc.resolve(pos);
      if (!isPageBreak(dir < 0 ? $pos.nodeBefore : $pos.nodeAfter)) return false;
      if (dispatch) tr.delete(dir < 0 ? pos - 1 : pos, dir < 0 ? pos : pos + 1);
      return true;
    });
    return {
      'Mod-Enter': () => this.editor.commands.setPageBreak(),
      Backspace: remove(-1),
      Delete: remove(1),
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('pageBreakLayout'),
        view(view) {
          const layout = () => { if (view.dom.isConnected) layoutPages(view.dom); };
          queueMicrotask(layout);
          // Auch bei geladener Schrift, anderer Schriftgröße oder Fensterbreite neu ausrichten
          const observer = new ResizeObserver(layout);
          observer.observe(view.dom);
          const scroller = view.dom.closest('.scroller');
          if (scroller) observer.observe(scroller);
          document.fonts?.addEventListener('loadingdone', layout);
          return {
            update(v, prev) {
              if (v.state.doc !== prev.doc) layout();
            },
            destroy() {
              observer.disconnect();
              document.fonts?.removeEventListener('loadingdone', layout);
              clearPages(view.dom);
            },
          };
        },
      }),
    ];
  },
});
