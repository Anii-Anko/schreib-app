// Entfernt unsichtbare Zeichen beim Einfügen, Kopieren, Ausschneiden und Ziehen.
import { Extension, getTextBetween, getTextSerializersFromSchema } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Fragment, Slice } from '@tiptap/pm/model';
import { cleanText, hasRtl } from '../clean-text.js';

function cleanFragment(fragment, opts) {
  const nodes = [];
  fragment.forEach((node) => {
    if (!node.isText) {
      nodes.push(node.copy(cleanFragment(node.content, opts)));
      return;
    }
    const text = cleanText(node.text, opts);
    if (text === node.text) nodes.push(node);
    else if (text) nodes.push(node.type.schema.text(text, node.marks)); // leere Textknoten sind nicht erlaubt
  });
  return Fragment.fromArray(nodes);
}

function cleanSlice(slice) {
  const rtl = hasRtl(slice.content.textBetween(0, slice.content.size, ' '));
  const content = cleanFragment(slice.content, { lineBreak: ' ', rtl });
  return content.size ? new Slice(content, slice.openStart, slice.openEnd) : Slice.empty;
}

// Ersetzt TipTaps clipboardTextSerializer: der liest den Text direkt aus dem Dokument und umgeht transformCopied.
function selectedText({ doc, selection, schema }) {
  const textSerializers = getTextSerializersFromSchema(schema);
  const text = [...selection.ranges]
    .sort((a, b) => a.$from.pos - b.$from.pos)
    .map(({ $from, $to }) => getTextBetween(doc, { from: $from.pos, to: $to.pos }, { textSerializers }))
    .join('\n\n');
  return cleanText(text);
}

// Im Editor muss dazu enableCoreExtensions: { clipboardTextSerializer: false } gesetzt sein.
export const CleanClipboard = Extension.create({
  name: 'cleanClipboard',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('cleanClipboard'),
        props: {
          transformPastedText: (text) => cleanText(text), // hier werden Umbrüche noch zu Absätzen
          transformPasted: cleanSlice,
          transformCopied: cleanSlice,
          clipboardTextSerializer: (_slice, view) => selectedText(view.state),
        },
      }),
    ];
  },
});

// Dasselbe für einfache Textfelder (Titel, Notizen, Dialoge). Greift nur ein, wenn es etwas zu entfernen gibt.
export function cleanTextFields(root = document) {
  const isField = (el) => el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type === 'text');

  const onCopy = (e) => {
    const el = e.target;
    if (!isField(el) || !e.clipboardData) return;
    const text = el.value.slice(el.selectionStart, el.selectionEnd);
    const clean = cleanText(text);
    if (clean === text) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', clean);
    if (e.type === 'cut') document.execCommand('delete');
  };
  root.addEventListener('copy', onCopy);
  root.addEventListener('cut', onCopy);

  root.addEventListener('paste', (e) => {
    if (!isField(e.target) || !e.clipboardData) return;
    const text = e.clipboardData.getData('text/plain');
    const clean = cleanText(text);
    if (clean === text) return;
    e.preventDefault();
    if (clean) document.execCommand('insertText', false, clean); // behält „Rückgängig“ des Browsers
  });
}
