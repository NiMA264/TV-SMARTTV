// Schreibt runtime/texte.json in runtime/kern.js: npm run texte
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const KERN = new URL('../runtime/kern.js', import.meta.url);
const QUELLE = new URL('../runtime/texte.json', import.meta.url);
const RECHT = new URL('../data/rechtliches.json', import.meta.url);
const BLOCK = /( {2}\/\* TEXTE:ANFANG[^\n]*\n)[\s\S]*?( {2}\/\* TEXTE:ENDE \*\/)/;

export function mitTexten(kern = readFileSync(KERN, 'utf8')) {
  const texte = JSON.parse(readFileSync(QUELLE, 'utf8'));
  const schluessel = Object.keys(texte.de).sort().join();
  for (const [sprache, worte] of Object.entries(texte)) {
    if (Object.keys(worte).sort().join() !== schluessel) throw new Error(`Texte unvollständig: ${sprache}`);
  }
  // Anbieterangabe: eine Quelle (data/rechtliches.json), in jeder Sprache gleich.
  const recht = JSON.parse(readFileSync(RECHT, 'utf8'));
  for (const worte of Object.values(texte)) worte.impressum_info = recht.zeile;
  // ASCII mit Escapes: alte TV-Engines raten sonst manchmal die Kodierung falsch.
  const j = (x) => JSON.stringify(x).replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  const zeilen = Object.entries(texte).map(([sprache, worte]) => `    ${j(sprache)}: ${j(worte)}`).join(',\n');
  const code = `  var TEXTE = {\n${zeilen}\n  };\n  var SPRACHEN = ${j(Object.keys(texte))};\n`;
  if (!BLOCK.test(kern)) throw new Error('Markierung in kern.js fehlt');
  return kern.replace(BLOCK, (_, anfang, ende) => `${anfang}${code}${ende}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(KERN, mitTexten());
  console.log('runtime/kern.js aktualisiert');
}
