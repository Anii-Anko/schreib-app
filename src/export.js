// Export: HTML, Markdown, Text, PDF (über den Druckdialog) und ZIP-Archive.
import { generateHTML } from '@tiptap/core';
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { toMarkdown } from './markdown.js';
import { baseExtensions } from './editor-extensions.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const safeName = (s) => (s || 'Ohne Titel').replace(/[\\/:*?"<>|\n\r\t]+/g, '_').trim().slice(0, 100) || 'Ohne Titel';

export function docToText(doc) {
  const walk = (n) => {
    if (n.type === 'text') return n.text;
    if (n.type === 'hardBreak') return '\n';
    if (n.type === 'horizontalRule') return n.attrs?.pageBreak ? '' : '* * *';
    const inner = (n.content || []).map(walk);
    if (['doc', 'blockquote', 'bulletList', 'orderedList'].includes(n.type)) return inner.join('\n\n');
    if (n.type === 'listItem') return '– ' + inner.join('\n');
    return inner.join('');
  };
  return doc?.content ? walk(doc) : '';
}

export function docBodyHTML(doc) {
  if (!doc?.content) return '';
  return generateHTML(doc, baseExtensions());
}

export function docToMarkdown(d) {
  return `${toMarkdown(d.content)}\n`;
}

export function standaloneHTML(title, bodies, format = {}) {
  const font = format.fontCss || "Georgia, 'Times New Roman', serif";
  return `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  body { font-family: ${font}; font-size: ${format.size || 12}pt; line-height: ${format.lineHeight || 1.6};
    max-width: 42em; margin: 3em auto; padding: 0 1.5em; color: #222; }
  p { margin: 0 0 ${format.indent ? '0' : '.8em'}; ${format.indent ? 'text-indent: 1.5em;' : ''} }
  blockquote { border-left: 3px solid #ccc; margin-left: 0; padding-left: 1em; color: #555; }
  hr { border: 0; text-align: center; margin: 2em 0; } hr::after { content: '⁂'; }
  p[style*="center"], p[style*="right"] { text-indent: 0; }
  hr[data-page-break] { border-top: 1px dashed #bbb; } hr[data-page-break]::after { content: none; }
  section.doc + section.doc { break-before: page; }
  h1 { break-before: auto; }
  @page { size: A4; margin: 2.5cm; }
  @media print { body { margin: 0; max-width: none; padding: 0; }
    hr[data-page-break] { border: 0; margin: 0; height: 0; break-after: page; } hr[data-page-break] + * { margin-top: 0; } }
</style></head><body>
${bodies.map((b) => `<section class="doc">\n${b.html}</section>`).join('\n')}
</body></html>`;
}

export function download(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// PDF: Druckdialog des Systems öffnen („Als PDF sichern“)
export function printHTML(html) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  frame.srcdoc = html;
  frame.onload = () => {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 60_000);
  };
}

export function exportDoc(d, kind, format) {
  const name = safeName(d.title);
  if (kind === 'md') return download(`${name}.md`, docToMarkdown(d), 'text/markdown;charset=utf-8');
  if (kind === 'txt') return download(`${name}.txt`, `${docToText(d.content)}\n`, 'text/plain;charset=utf-8');
  const html = standaloneHTML(d.title, [{ title: d.title, html: docBodyHTML(d.content) }], format);
  if (kind === 'html') return download(`${name}.html`, html, 'text/html;charset=utf-8');
  if (kind === 'pdf') return printHTML(html);
}

// Mehrere Dokumente (Ordner oder alles) als ZIP mit Unterordnern
export function zipDocs(entries, extra = {}) {
  // entries: [{ path: 'Ordner/Unterordner', doc }]
  const files = {};
  const used = new Set();
  for (const { path, doc } of entries) {
    let base = (path ? path + '/' : '') + safeName(doc.title);
    let n = 2;
    while (used.has(base)) base = (path ? path + '/' : '') + `${safeName(doc.title)} (${n++})`;
    used.add(base);
    files[`Markdown/${base}.md`] = strToU8(docToMarkdown(doc));
    files[`Text/${base}.txt`] = strToU8(`${docToText(doc.content)}\n`);
    files[`HTML/${base}.html`] = strToU8(standaloneHTML(doc.title, [{ title: doc.title, html: docBodyHTML(doc.content) }]));
    if (doc.notes) files[`Notizen/${base}.txt`] = strToU8(doc.notes);
  }
  for (const [k, v] of Object.entries(extra)) files[k] = strToU8(v);
  return new Blob([zipSync(files, { level: 6 })], { type: 'application/zip' });
}

export async function readBackupFile(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf[0] === 0x50 && buf[1] === 0x4b) {
    const files = unzipSync(buf, { filter: (f) => f.name === 'sicherung.json' });
    if (!files['sicherung.json']) throw new Error('In der ZIP-Datei fehlt sicherung.json.');
    return JSON.parse(strFromU8(files['sicherung.json']));
  }
  return JSON.parse(strFromU8(buf));
}
