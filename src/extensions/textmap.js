// Hilfsfunktion: liefert für jeden Textblock den Text und die Dokumentposition jedes Zeichens.
export function textBlocks(doc) {
  const blocks = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    let text = '';
    const positions = [];
    node.forEach((child, offset) => {
      const start = pos + 1 + offset;
      if (child.isText) {
        for (let i = 0; i < child.text.length; i++) positions.push(start + i);
        text += child.text;
      } else {
        positions.push(start);
        text += '\n';
      }
    });
    blocks.push({ text, positions, end: pos + node.nodeSize - 1 });
    return false;
  });
  return blocks;
}

// Bereich [from, to) im Textblock → Dokumentpositionen
export function rangeOf(block, index, length) {
  const from = block.positions[index];
  const last = block.positions[index + length - 1];
  return { from, to: last + 1 };
}
