// Rechtschreibprüfung im Hintergrund (Hunspell als WebAssembly, deutsches Wörterbuch igerman98).
// CommonJS-Build, weil der ESM-Build von hunspell-asm nanoid falsch importiert.
import { loadModule } from 'hunspell-asm/dist/cjs/index.js';
import affUrl from '../node_modules/dictionary-de/index.aff?url';
import dicUrl from '../node_modules/dictionary-de/index.dic?url';

let hunspell = null;
const ready = (async () => {
  const [factory, aff, dic] = await Promise.all([
    loadModule(),
    fetch(affUrl).then((r) => r.arrayBuffer()),
    fetch(dicUrl).then((r) => r.arrayBuffer()),
  ]);
  const affPath = factory.mountBuffer(new Uint8Array(aff), 'de.aff');
  const dicPath = factory.mountBuffer(new Uint8Array(dic), 'de.dic');
  hunspell = factory.create(affPath, dicPath);
})();

self.onmessage = async ({ data }) => {
  try {
    await ready;
    if (data.type === 'check') {
      const result = {};
      for (const w of data.words) result[w] = hunspell.spell(w);
      self.postMessage({ id: data.id, result });
    } else if (data.type === 'suggest') {
      self.postMessage({ id: data.id, result: hunspell.suggest(data.word).slice(0, 6) });
    }
  } catch (e) {
    self.postMessage({ id: data.id, error: String(e) });
  }
};
