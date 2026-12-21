// Entfernt unsichtbare Zeichen (z. B. aus Word oder von Webseiten), die beim Kopieren unbemerkt mitwandern.
// Zeichen mit Funktion bleiben: Verbinder in Emojis, Steuerzeichen in Persisch, Hindi usw.
// Geschützte und schmale Leerzeichen bleiben ebenfalls, weil sie sichtbar und oft gewollt sind („10 km“, « mot »).

const INVISIBLE = new RegExp('[' + [
  '\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F-\\u009F', // Steuerzeichen (ohne Tab und Zeilenumbruch)
  '\\u00AD', // weiches Trennzeichen
  '\\u034F\\u180E\\u3164\\uFFA0', // Verbinder und Füllzeichen ohne Breite oder Inhalt
  '\\u200B-\\u200F\\u2028-\\u202E\\u2060-\\u206F\\uFEFF', // nullbreite Zeichen, Schreibrichtung, BOM
  '\\uFE00-\\uFE0F\\u{E0100}-\\u{E01EF}', // Varianten-Auswahl
  '\\uFFF9-\\uFFFC', // Anmerkungen, Platzhalter für Objekte
  '\\u{E0000}-\\u{E007F}', // unsichtbare „Tag“-Zeichen
].join('') + ']', 'u');

const LINE_BREAK = /[\u000B\u000C\u0085\u2028\u2029]/;
const DIRECTION = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/;
const VARIATION = /[\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/u;
const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;
const HAN = /\p{Script=Han}/u;
const EMOJI = /\p{Extended_Pictographic}/u;
const EMOJI_END = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u{E007F}]/u;
// Flaggen wie England oder Schottland bestehen aus 🏴 und unsichtbaren Tag-Zeichen
const TAG_FLAG = /\u{1F3F4}[\u{E0020}-\u{E007E}]{3,6}\u{E007F}/gu;
const JOINING = new RegExp(`[${['Arabic', 'Syriac', 'Mongolian', 'Nko', 'Devanagari', 'Bengali', 'Gurmukhi', 'Gujarati', 'Oriya',
  'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Sinhala', 'Khmer', 'Myanmar', 'Tibetan']
  .map((s) => `\\p{Script_Extensions=${s}}`).join('')}]`, 'u');
const NO_WORD_SPACES = /[\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

function hasFunction(c, prev, next, rtl) {
  if (c === '\u200D' && EMOJI_END.test(prev) && EMOJI.test(next)) return true;
  if (c === '\u200C' || c === '\u200D') return JOINING.test(prev);
  if (c === '\u200B') return NO_WORD_SPACES.test(prev);
  if (DIRECTION.test(c)) return rtl;
  if (VARIATION.test(c)) {
    if (HAN.test(prev)) return true;
    if (c === '\uFE0F' && next === '\u20E3') return /[0-9#*]/.test(prev); // Tasten-Emojis wie 1️⃣
    return (c === '\uFE0E' || c === '\uFE0F') && EMOJI.test(prev);
  }
  return false;
}

export const hasRtl = (text) => RTL.test(text);

// lineBreak: Ersatz für exotische Zeilenumbrüche, damit Wörter nicht zusammenkleben
export function cleanText(text, { lineBreak = '\n', rtl = hasRtl(text) } = {}) {
  if (!INVISIBLE.test(text)) return text;
  const chars = [...text];
  const flags = new Set();
  if (text.includes('\u{E007F}')) {
    let unit = 0;
    const at = chars.map((c) => (unit += c.length) - c.length);
    for (const m of text.matchAll(TAG_FLAG)) {
      const start = at.indexOf(m.index);
      for (let i = 0; i < [...m[0]].length; i++) flags.add(start + i);
    }
  }
  return chars.map((c, i) => {
    if (!INVISIBLE.test(c) || flags.has(i)) return c;
    if (LINE_BREAK.test(c)) return lineBreak;
    return hasFunction(c, chars[i - 1] ?? '', chars[i + 1] ?? '', rtl) ? c : '';
  }).join('');
}
