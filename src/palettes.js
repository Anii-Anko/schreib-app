// Fertige Farbpaletten, je fünf Farben für Hell und Dunkel. Alle anderen Töne werden daraus abgeleitet.
const colors = (s) => Object.fromEntries(s.split(' ').map((c, i) => [['bg', 'paper', 'text', 'accent', 'accent2'][i], c]));
const P = (id, name, light, dark) => ({ id, name, builtin: true, light: colors(light), dark: colors(dark) });

// Die erste Palette gilt, solange nichts anderes gewählt ist
//                             Hintergrund Papier Schrift Akzent Akzent 2
export const PALETTES = [
  P('waldnacht', 'Waldnacht', '#e9ece2 #fbf8ee #2b2a24 #2f5d50 #b8893b', '#121918 #19221f #e6e1cf #8fc1a9 #d4ae62'),
  P('elfenhain', 'Elfenhain', '#e8f0dc #fafcf0 #26301c #4a6b1f #a8782a', '#121a0e #1a2414 #e4ecd2 #a9cf6b #e3c268'),
  P('nordlicht', 'Nordlicht', '#e6f1f2 #fbfefd #1b2c33 #1c6675 #7a5cb0', '#0c161e #13202b #dcebee #6fd6c4 #b59af0'),
  P('meerestiefe', 'Meerestiefe', '#e2ecf4 #f9fcff #1a2a3a #1f5a8c #c07a4a', '#0b1524 #122033 #dde8f3 #7db8ec #eeb086'),
  P('lavendel', 'Lavendel', '#eeeaf6 #fdfbff #2c2638 #6247a0 #b0607e', '#16121f #1f1a2c #e9e3f3 #bda6f2 #e9a3b6'),
  P('sternenstaub', 'Sternenstaub', '#eae9f3 #fbfaff #25253a #3f4691 #a8741f', '#10111f #181a2d #e5e5f2 #a3adf5 #f0cb74'),
  P('rosengarten', 'Rosengarten', '#f6e9ec #fffafa #3a2630 #8c3b5e #a06a35', '#1c1317 #271a20 #f0e1e6 #e59bb8 #dfb27c'),
  P('kirschbluete', 'Kirschblüte', '#fbeff0 #fffdfc #3b2a2e #a8445a #54785a', '#1d1517 #281d20 #f6e6e7 #f4a9b4 #a6cda6'),
  P('drachenglut', 'Drachenglut', '#f3e6e0 #fffaf5 #331f1a #98301f #a3701a', '#190f0e #241614 #f2e1d9 #f08d70 #efbd5a'),
  P('herbstlaub', 'Herbstlaub', '#f3e8d8 #fefaf1 #35271a #9a4a12 #66702a', '#1a130c #251c13 #f0e3cf #eda25c #b7bd6c'),
  P('sepia', 'Sepia', '#ece2d0 #f7efdf #3b2f22 #7a4a26 #9c5a1c', '#1c1712 #261f17 #e8dcc6 #d9a46c #d68a4c'),
  P('tinte', 'Tinte', '#f4f1ea #fffdf8 #26231f #2f3a56 #b3762a', '#1a1a1c #232326 #e9e4da #9fb1dd #e0a95b'),
  P('nebel', 'Nebel', '#e9ecee #fbfcfd #262c31 #48606e #8a6f4e', '#15191c #1d2327 #dfe5e8 #a5bdca #d1b48e'),
  P('schwarzweiss', 'Schwarzweiß', '#f1f1f1 #ffffff #141414 #2a2a2a #6b6b6b', '#080808 #121212 #ececec #dcdcdc #9d9d9d'),
];
export const DEFAULT_PALETTE = PALETTES[0].id;

export const allPalettes = (custom = []) => [...PALETTES, ...custom];

let count = 0;
export function copyPalette(p, name) {
  return { id: `farbe-${Date.now().toString(36)}-${count++}`, name, builtin: false, light: { ...p.light }, dark: { ...p.dark } };
}

const same = (a, b) => ['light', 'dark'].every((m) => Object.keys(a[m]).every((k) => a[m][k]?.toLowerCase() === b[m][k]?.toLowerCase()));

/**
 * Früher gehörten die Farben zum Theme. Trennt sie ab: Eigene Themes und geänderte Farben
 * werden zu eigenen Paletten, das gewählte Theme sieht danach genauso aus wie vorher.
 */
export function splitColors({ themeId, customThemes = [], themeEdits = {}, colors: old }, builtinThemes) {
  const base = PALETTES[0];
  const customPalettes = [];
  const take = (name, light, dark) => {
    const p = copyPalette({ light: { ...base.light, ...light }, dark: { ...base.dark, ...dark } }, name);
    const known = allPalettes(customPalettes).find((x) => same(x, p));
    if (!known) customPalettes.push(p);
    return (known || p).id;
  };
  let paletteId = DEFAULT_PALETTE;
  for (const t of customThemes) {
    const id = take(t.name, t.light, t.dark);
    if (t.id === themeId) paletteId = id;
  }
  const edits = {};
  for (const [id, e] of Object.entries(themeEdits)) {
    const theme = builtinThemes.find((t) => t.id === id);
    if (e.style) edits[id] = { style: e.style };
    if (!theme || !(e.light || e.dark)) continue;
    const pid = take(`Meine Farben (${theme.name})`, e.light, e.dark);
    // Ein entferntes oder fehlendes Theme zeigt das Grundtheme
    const active = [...builtinThemes, ...customThemes].some((t) => t.id === themeId) ? themeId : builtinThemes[0].id;
    if (id === active) paletteId = pid;
  }
  if (old?.light || old?.dark) paletteId = take('Meine Farben', old.light, old.dark); // Version 0.2
  return { paletteId, customPalettes, themeEdits: edits };
}
