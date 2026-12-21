// Themes: Form und Bilder der Oberfläche, Schriften, Ecken, Papier und Szenentrenner.
// Die Farben sind davon getrennt, siehe palettes.js.
// Änderungen an den mitgelieferten Themes und eigene Themes werden in den Einstellungen gespeichert.

export const COLOR_KEYS = {
  bg: 'Hintergrund', paper: 'Papier', text: 'Schrift', accent: 'Akzent', accent2: 'Akzent 2',
};
export const STYLE_OPTIONS = {
  look: { label: 'Form und Bilder', options: { mond: 'Mondlichtung', stille: 'Stille Seite' } },
  ui: { label: 'Schrift der Oberfläche', options: { system: 'System (klar)', figtree: 'Figtree (weich)', serif: 'Serif (Literata)', mono: 'Schreibmaschine' } },
  heading: { label: 'Schrift der Überschriften', options: { text: 'Wie der Text', cinzel: 'Cinzel (Fantasy)', serif: 'Literata', sans: 'Sans', mono: 'Schreibmaschine' } },
  radius: { label: 'Ecken', options: { 0: 'Eckig', 0.6: 'Leicht gerundet', 1: 'Gerundet', 1.6: 'Sehr rund' } },
  texture: { label: 'Papier', options: { none: 'Glatt', grain: 'Feine Körnung', parchment: 'Pergament' } },
  separator: { label: 'Szenentrenner', options: { '⁂': '⁂', '❦': '❦', '✦': '✦', '❀': '❀', '* * *': '* * *', '—': '—', '~': '~' } },
};

const T = (id, name, style) => ({ id, name, builtin: true, style });
const STYLE = { look: 'mond', ui: 'system', heading: 'text', radius: 1, texture: 'none', separator: '⁂' };

// Das erste Theme ist das Grundtheme, solange nichts anderes gewählt ist
export const BUILTIN = [
  T('mondlichtung', 'Mondlichtung',
    { look: 'mond', ui: 'figtree', heading: 'cinzel', radius: 1, texture: 'none', separator: '❦' }),
  T('stille-seite', 'Stille Seite',
    { look: 'stille', ui: 'figtree', heading: 'serif', radius: 1, texture: 'none', separator: '✦' }),
];

export const DEFAULT_THEME = BUILTIN[0].id;

export const UI_FONTS = {
  system: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  figtree: "'Figtree', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  serif: "'Literata', Georgia, serif",
  mono: "'Courier Prime', 'Courier New', monospace",
};
export const HEADING_FONTS = {
  text: 'var(--editor-font)',
  cinzel: "'Cinzel', 'Trajan Pro', Georgia, serif",
  serif: "'Literata', Georgia, serif",
  sans: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  mono: "'Courier Prime', 'Courier New', monospace",
};

/** Alle Themes. edits: Änderungen an den mitgelieferten Themes, je Theme-Id { style } */
export function allThemes(custom = [], edits = {}) {
  return [...BUILTIN.map((t) => {
    const e = edits[t.id];
    return e ? { ...t, edited: true, style: { ...t.style, ...e.style } } : t;
  }), ...custom];
}

export function copyTheme(t, name) {
  return { id: `eigen-${Date.now().toString(36)}`, name, builtin: false, basedOn: t.id, style: { ...STYLE, ...t.style } };
}

export function applyTheme(root, theme, palette, mode) {
  const c = palette[mode] || palette.light;
  for (const k of Object.keys(COLOR_KEYS)) root.style.setProperty(`--${k === 'accent2' ? 'accent-2' : k}`, c[k]);
  const st = { ...STYLE, ...theme.style };
  root.style.setProperty('--ui-font', UI_FONTS[st.ui] || UI_FONTS.system);
  root.style.setProperty('--heading-font', HEADING_FONTS[st.heading] || HEADING_FONTS.text);
  root.style.setProperty('--rf', st.radius);
  root.style.setProperty('--sep', JSON.stringify(st.separator || '⁂'));
  root.dataset.texture = st.texture || 'none';
  // Eigene Themes aus der Zeit vor den neuen Oberflächen bekommen Mondlichtung
  root.dataset.look = st.look === 'stille' ? 'stille' : 'mond';
}
