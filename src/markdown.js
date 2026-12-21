// Wandelt TipTap-JSON in Markdown um (für den Export).
function inline(nodes = []) {
  return nodes.map((n) => {
    if (n.type === 'hardBreak') return '  \n';
    if (n.type !== 'text') return '';
    let t = n.text.replace(/([\\*_`~\[\]])/g, '\\$1');
    for (const m of n.marks || []) {
      if (m.type === 'bold') t = `**${t}**`;
      if (m.type === 'italic') t = `*${t}*`;
      if (m.type === 'strike') t = `~~${t}~~`;
      if (m.type === 'underline') t = `<u>${t}</u>`;
    }
    return t;
  }).join('');
}

function block(node, indent = '') {
  switch (node.type) {
    case 'paragraph': return indent + inline(node.content);
    case 'heading': return `${'#'.repeat(Math.min(6, (node.attrs?.level || 1)))} ${inline(node.content)}`;
    case 'blockquote': return (node.content || []).map((c) => block(c)).join('\n\n').split('\n').map((l) => `> ${l}`).join('\n');
    case 'horizontalRule': return node.attrs?.pageBreak ? '<div style="page-break-after: always"></div>' : '* * *';
    case 'bulletList':
    case 'orderedList':
      return (node.content || []).map((li, i) => {
        const bullet = node.type === 'bulletList' ? '- ' : `${(node.attrs?.start ?? 1) + i}. `;
        const parts = (li.content || []).map((c) => block(c, indent + '   ').trimStart());
        return indent + bullet + parts.join('\n');
      }).join('\n');
    default: return node.content ? node.content.map((c) => block(c, indent)).join('\n\n') : '';
  }
}

export function toMarkdown(doc) {
  if (!doc?.content) return '';
  return doc.content.map((n) => block(n)).join('\n\n');
}
