// Szenentrenner und Seitenumbruch (Strg+Enter bzw. Cmd+Return).
//
// Der Umbruch ist ein Szenentrenner mit dem Attribut pageBreak und kein eigener Knotentyp:
// Ältere App-Versionen auf anderen Geräten würden ein Dokument mit unbekanntem Knotentyp leer öffnen.
import { HorizontalRule } from '@tiptap/extension-horizontal-rule';
import { Plugin, PluginKey, Selection } from '@tiptap/pm/state';
import { canSplit } from '@tiptap/pm/transform';

// Maße der Seitenansicht in px, passend zu „.paged .page“ in style.css
const PAGE = { width: 794, step: 1131, gap: 16, top: 96, bottom: 120 };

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

// Seitenansicht: jeden Umbruch so hoch machen, dass der Text danach oben auf der nächsten Seite beginnt.
function layoutPages(dom) {
  const page = dom.closest('.page');
  if (!page) return;
  const breaks = [...dom.querySelectorAll('hr[data-page-break]')];
  const paged = breaks.length && page.closest('.paged') && !matchMedia('(max-width: 820px)').matches;
  if (!paged) {
    for (const el of breaks) el.style.height = '';
    page.style.minHeight = '';
    return;
  }
  const box = page.getBoundingClientRect();
  const scale = box.width / PAGE.width; // Zoom
  const y = (v) => (v - box.top) / scale;
  const rects = breaks.map((el) => el.getBoundingClientRect());
  const end = y(dom.lastElementChild.getBoundingClientRect().bottom);
  let shift = 0;
  breaks.forEach((el, i) => {
    const top = y(rects[i].top) + shift;
    const height = (Math.floor(top / PAGE.step) + 1) * PAGE.step + PAGE.top - top;
    shift += height - rects[i].height / scale;
    if (Math.abs(height - rects[i].height / scale) > 0.5) el.style.height = `${height.toFixed(2)}px`;
  });
  const pages = Math.ceil((end + shift + PAGE.bottom + PAGE.gap) / PAGE.step);
  page.style.minHeight = `${pages * PAGE.step - PAGE.gap}px`;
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
          const layout = () => layoutPages(view.dom);
          // Auch bei geladener Schrift, anderer Schriftgröße oder Fensterbreite neu ausrichten
          const observer = new ResizeObserver(layout);
          observer.observe(view.dom);
          return {
            update(v, prev) {
              if (v.state.doc !== prev.doc) layout();
            },
            destroy() {
              observer.disconnect();
              view.dom.closest('.page')?.style.removeProperty('min-height');
            },
          };
        },
      }),
    ];
  },
});
