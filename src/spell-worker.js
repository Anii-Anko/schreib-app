// Rechtschreibprüfung im Hintergrund (Hunspell als WebAssembly).
// Wörterbücher werden erst geladen, wenn eine Sprache gebraucht wird, und danach offline zwischengespeichert.
// CommonJS-Build, weil der ESM-Build von hunspell-asm nanoid falsch importiert.
import { loadModule } from 'hunspell-asm/dist/cjs/index.js';
import aff0 from '../node_modules/dictionary-de/index.aff?url';
import dic0 from '../node_modules/dictionary-de/index.dic?url';
import aff1 from '../node_modules/dictionary-de-at/index.aff?url';
import dic1 from '../node_modules/dictionary-de-at/index.dic?url';
import aff2 from '../node_modules/dictionary-de-ch/index.aff?url';
import dic2 from '../node_modules/dictionary-de-ch/index.dic?url';
import aff3 from '../node_modules/dictionary-en/index.aff?url';
import dic3 from '../node_modules/dictionary-en/index.dic?url';
import aff4 from '../node_modules/dictionary-en-gb/index.aff?url';
import dic4 from '../node_modules/dictionary-en-gb/index.dic?url';
import aff5 from '../node_modules/dictionary-fr/index.aff?url';
import dic5 from '../node_modules/dictionary-fr/index.dic?url';
import aff6 from '../node_modules/dictionary-es/index.aff?url';
import dic6 from '../node_modules/dictionary-es/index.dic?url';
import aff7 from '../node_modules/dictionary-it/index.aff?url';
import dic7 from '../node_modules/dictionary-it/index.dic?url';
import aff8 from '../node_modules/dictionary-nl/index.aff?url';
import dic8 from '../node_modules/dictionary-nl/index.dic?url';
import aff9 from '../node_modules/dictionary-pt/index.aff?url';
import dic9 from '../node_modules/dictionary-pt/index.dic?url';
import aff10 from '../node_modules/dictionary-pt-pt/index.aff?url';
import dic10 from '../node_modules/dictionary-pt-pt/index.dic?url';
import aff11 from '../node_modules/dictionary-pl/index.aff?url';
import dic11 from '../node_modules/dictionary-pl/index.dic?url';
import aff12 from '../node_modules/dictionary-sv/index.aff?url';
import dic12 from '../node_modules/dictionary-sv/index.dic?url';
import aff13 from '../node_modules/dictionary-da/index.aff?url';
import dic13 from '../node_modules/dictionary-da/index.dic?url';
import aff14 from '../node_modules/dictionary-nb/index.aff?url';
import dic14 from '../node_modules/dictionary-nb/index.dic?url';
import aff15 from '../node_modules/dictionary-cs/index.aff?url';
import dic15 from '../node_modules/dictionary-cs/index.dic?url';
import aff16 from '../node_modules/dictionary-ru/index.aff?url';
import dic16 from '../node_modules/dictionary-ru/index.dic?url';
import aff17 from '../node_modules/dictionary-uk/index.aff?url';
import dic17 from '../node_modules/dictionary-uk/index.dic?url';
import aff18 from '../node_modules/dictionary-tr/index.aff?url';
import dic18 from '../node_modules/dictionary-tr/index.dic?url';

const FILES = {
  'de': [aff0, dic0],
  'de-at': [aff1, dic1],
  'de-ch': [aff2, dic2],
  'en': [aff3, dic3],
  'en-gb': [aff4, dic4],
  'fr': [aff5, dic5],
  'es': [aff6, dic6],
  'it': [aff7, dic7],
  'nl': [aff8, dic8],
  'pt-br': [aff9, dic9],
  'pt-pt': [aff10, dic10],
  'pl': [aff11, dic11],
  'sv': [aff12, dic12],
  'da': [aff13, dic13],
  'nb': [aff14, dic14],
  'cs': [aff15, dic15],
  'ru': [aff16, dic16],
  'uk': [aff17, dic17],
  'tr': [aff18, dic18],
};

const factory = loadModule();
const instances = new Map(); // Sprache → Promise<Hunspell>

function hunspellFor(lang) {
  if (!FILES[lang]) throw new Error(`Kein Wörterbuch für ${lang}`);
  if (!instances.has(lang)) {
    instances.set(lang, (async () => {
      const [f, aff, dic] = await Promise.all([
        factory,
        fetch(FILES[lang][0]).then((r) => r.arrayBuffer()),
        fetch(FILES[lang][1]).then((r) => r.arrayBuffer()),
      ]);
      const affPath = f.mountBuffer(new Uint8Array(aff), `${lang}.aff`);
      const dicPath = f.mountBuffer(new Uint8Array(dic), `${lang}.dic`);
      return f.create(affPath, dicPath);
    })().catch((e) => { instances.delete(lang); throw e; }));
  }
  return instances.get(lang);
}

self.onmessage = async ({ data }) => {
  try {
    const spellers = await Promise.all((data.langs || ['de']).map(hunspellFor));
    if (data.type === 'check') {
      const result = {};
      for (const w of data.words) result[w] = spellers.some((h) => h.spell(w));
      self.postMessage({ id: data.id, result });
    } else if (data.type === 'suggest') {
      const all = spellers.flatMap((h) => h.suggest(data.word).slice(0, 5));
      self.postMessage({ id: data.id, result: [...new Set(all)].slice(0, 8) });
    } else if (data.type === 'load') {
      self.postMessage({ id: data.id, result: true });
    }
  } catch (e) {
    self.postMessage({ id: data.id, error: String(e) });
  }
};
