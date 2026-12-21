// Themes: Farben für Hell und Dunkel plus Stil (Schriften, Ecken, Papier, Szenentrenner).
// Beispiel-Themes sind fest; eigene Themes werden in den Einstellungen gespeichert.

export const COLOR_KEYS = {
  bg: 'Hintergrund', paper: 'Papier', text: 'Schrift', accent: 'Akzent', accent2: 'Akzent 2',
};
export const STYLE_OPTIONS = {
  look: { label: 'Oberfläche', options: { klassisch: 'Klassisch', mond: 'Mondlichtung', stille: 'Stille Seite' } },
  ui: { label: 'Schrift der Oberfläche', options: { system: 'System (klar)', figtree: 'Figtree (weich)', serif: 'Serif (Literata)', mono: 'Schreibmaschine' } },
  heading: { label: 'Schrift der Überschriften', options: { text: 'Wie der Text', cinzel: 'Cinzel (Fantasy)', serif: 'Literata', sans: 'Sans', mono: 'Schreibmaschine' } },
  radius: { label: 'Ecken', options: { 0: 'Eckig', 0.6: 'Leicht gerundet', 1: 'Gerundet', 1.6: 'Sehr rund' } },
  texture: { label: 'Papier', options: { none: 'Glatt', grain: 'Feine Körnung', parchment: 'Pergament' } },
  separator: { label: 'Szenentrenner', options: { '⁂': '⁂', '❦': '❦', '✦': '✦', '❀': '❀', '* * *': '* * *', '—': '—', '~': '~' } },
};

const T = (id, name, light, dark, style) => ({ id, name, builtin: true, light, dark, style });
const STYLE = { look: 'klassisch', ui: 'system', heading: 'text', radius: 1, texture: 'none', separator: '⁂' };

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
  T('standard', 'Schreibstube',
    { bg: '#f7f4ee', paper: '#fffdf8', text: '#26231f', accent: '#2f3a56', accent2: '#d99a45' },
    { bg: '#1b1a18', paper: '#23211e', text: '#e9e4da', accent: '#9fb1dd', accent2: '#e0a95b' },
    { ...STYLE }),
  T('mondwald', 'Mondwald (Fantasy)',
    { bg: '#e9ece2', paper: '#fbf8ee', text: '#2b2a24', accent: '#2f5d50', accent2: '#b8893b' },
    { bg: '#121918', paper: '#19221f', text: '#e6e1cf', accent: '#8fc1a9', accent2: '#d4ae62' },
    { ui: 'system', heading: 'cinzel', radius: 1, texture: 'parchment', separator: '❦' }),
  T('sepia', 'Sepia',
    { bg: '#ece2d0', paper: '#f7efdf', text: '#3b2f22', accent: '#7a4a26', accent2: '#b5651d' },
    { bg: '#1c1712', paper: '#241d16', text: '#e8dcc6', accent: '#d9a46c', accent2: '#c9773a' },
    { ui: 'serif', heading: 'mono', radius: 0.6, texture: 'grain', separator: '* * *' }),
  T('nordlicht', 'Nordlicht',
    { bg: '#ecf2f5', paper: '#ffffff', text: '#1f2a33', accent: '#2a6f97', accent2: '#2fa595' },
    { bg: '#0e161e', paper: '#141f2a', text: '#dde7ee', accent: '#7cc4e8', accent2: '#5fd3bf' },
    { ui: 'system', heading: 'sans', radius: 1.6, texture: 'none', separator: '✦' }),
  T('rosengarten', 'Rosengarten',
    { bg: '#f6ecee', paper: '#fffafa', text: '#3a2630', accent: '#8c3b5e', accent2: '#cf7d96' },
    { bg: '#1c1317', paper: '#24191e', text: '#f0e1e6', accent: '#e59bb8', accent2: '#c97a92' },
    { ui: 'system', heading: 'serif', radius: 1.6, texture: 'none', separator: '❀' }),
  T('minimal', 'Minimal',
    { bg: '#ffffff', paper: '#ffffff', text: '#141414', accent: '#141414', accent2: '#8a8a8a' },
    { bg: '#0b0b0b', paper: '#0b0b0b', text: '#ececec', accent: '#ececec', accent2: '#7a7a7a' },
    { ui: 'system', heading: 'sans', radius: 0, texture: 'none', separator: '—' }),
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

export function allThemes(custom = []) {
  return [...BUILTIN, ...custom];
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
  if (st.look === 'mond' || st.look === 'stille') root.dataset.look = st.look;
  else delete root.dataset.look;
}
