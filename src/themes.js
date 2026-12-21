// Themes: Farben für Hell und Dunkel plus Stil (Schriften, Ecken, Papier, Szenentrenner).
// Änderungen an den mitgelieferten Themes und eigene Themes werden in den Einstellungen gespeichert.

export const COLOR_KEYS = {
  bg: 'Hintergrund', paper: 'Papier', text: 'Schrift', accent: 'Akzent', accent2: 'Akzent 2',
};
export const STYLE_OPTIONS = {
  look: { label: 'Oberfläche', options: { mond: 'Mondlichtung', stille: 'Stille Seite' } },
  ui: { label: 'Schrift der Oberfläche', options: { system: 'System (klar)', figtree: 'Figtree (weich)', serif: 'Serif (Literata)', mono: 'Schreibmaschine' } },
  heading: { label: 'Schrift der Überschriften', options: { text: 'Wie der Text', cinzel: 'Cinzel (Fantasy)', serif: 'Literata', sans: 'Sans', mono: 'Schreibmaschine' } },
  radius: { label: 'Ecken', options: { 0: 'Eckig', 0.6: 'Leicht gerundet', 1: 'Gerundet', 1.6: 'Sehr rund' } },
  texture: { label: 'Papier', options: { none: 'Glatt', grain: 'Feine Körnung', parchment: 'Pergament' } },
  separator: { label: 'Szenentrenner', options: { '⁂': '⁂', '❦': '❦', '✦': '✦', '❀': '❀', '* * *': '* * *', '—': '—', '~': '~' } },
};

const T = (id, name, light, dark, style) => ({ id, name, builtin: true, light, dark, style });
const STYLE = { look: 'mond', ui: 'system', heading: 'text', radius: 1, texture: 'none', separator: '⁂' };

// Das erste Theme ist das Grundtheme, solange nichts anderes gewählt ist
export const BUILTIN = [
  T('mondlichtung', 'Mondlichtung',
    { bg: '#e9ece2', paper: '#fbf8ee', text: '#2b2a24', accent: '#2f5d50', accent2: '#b8893b' },
    { bg: '#121918', paper: '#19221f', text: '#e6e1cf', accent: '#8fc1a9', accent2: '#d4ae62' },
    { look: 'mond', ui: 'figtree', heading: 'cinzel', radius: 1, texture: 'none', separator: '❦' }),
  T('stille-seite', 'Stille Seite',
    { bg: '#e9ece2', paper: '#fbf8ee', text: '#2b2a24', accent: '#2f5d50', accent2: '#b8893b' },
    { bg: '#121918', paper: '#19221f', text: '#e6e1cf', accent: '#8fc1a9', accent2: '#d4ae62' },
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

/** Alle Themes. edits: Änderungen an den mitgelieferten Themes, je Theme-Id { light, dark, style } */
export function allThemes(custom = [], edits = {}) {
  return [...BUILTIN.map((t) => {
    const e = edits[t.id];
    return e ? { ...t, edited: true, light: { ...t.light, ...e.light }, dark: { ...t.dark, ...e.dark }, style: { ...t.style, ...e.style } } : t;
  }), ...custom];
}

export function copyTheme(t, name) {
  return {
    id: `eigen-${Date.now().toString(36)}`, name, builtin: false, basedOn: t.id,
    light: { ...t.light }, dark: { ...t.dark }, style: { ...STYLE, ...t.style },
  };
}

export function applyTheme(root, theme, mode) {
  const c = theme[mode] || theme.light;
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
