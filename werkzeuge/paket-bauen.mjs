// Verteilbares Programmpaket aus einer Positivliste, mit Suche nach privatem Schlüsselmaterial.
//   node werkzeuge/paket-bauen.mjs
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WURZEL } from '../src/kern/katalog.js';
import { liesZip, schreibeZip } from './zip.mjs';

// Nur was hier steht, kommt hinein. Nicht dabei: .schluessel, .toolchain, sicherung, test, werkzeuge, docs/referenz.
const ORDNER = ['src', 'data', 'plattformen', 'formate', 'runtime', 'assistent', 'vertrauen'];
const DATEIEN = ['package.json', 'README.md', 'START.cmd', 'ASSISTENT.cmd'];
const VERBOTENE_NAMEN = /(^|\/)(\.schluessel|\.toolchain|\.git|sicherung)(\/|$)|\.(p12|pfx|jks|keystore|pass|key)$/i;

function alle(dir, praefix) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const name = `${praefix}/${e.name}`;
    if (e.isDirectory()) return alle(join(dir, e.name), name);
    return e.isFile() ? [name] : [];
  });
}

export function geheimnisse(wurzel = WURZEL) {
  const dir = join(wurzel, '.schluessel');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => {
    const b = readFileSync(join(dir, f));
    return f.endsWith('.pass') ? [Buffer.from(b.toString('utf8').trim())] : [b.subarray(0, 96), b.subarray(-96)];
  }).filter((b) => b.length >= 16);
}

export function pruefeInhalt(eintraege, geheim = []) {
  const probleme = [];
  const pem = Buffer.from(['-----BEGIN', 'PRIVATE KEY-----'].join(' '));
  const pemArt = /-----BEGIN (?:RSA |EC |ENCRYPTED |OPENSSH )PRIVATE KEY-----\r?\n/;
  for (const { name, daten } of eintraege) {
    if (VERBOTENE_NAMEN.test(name)) probleme.push(`verbotene Datei: ${name}`);
    if (daten.includes(pem) || pemArt.test(daten.toString('latin1'))) probleme.push(`privater Schlüssel: ${name}`);
    if (geheim.some((g) => daten.includes(g))) probleme.push(`lokales Schlüsselmaterial: ${name}`);
  }
  return probleme;
}

export function sammle(wurzel = WURZEL) {
  const namen = [...DATEIEN, ...ORDNER.flatMap((o) => alle(join(wurzel, o), o))];
  const eintraege = namen.map((name) => ({ name, daten: readFileSync(join(wurzel, name)), ungepackt: false }));
  const { version } = JSON.parse(readFileSync(join(wurzel, 'package.json'), 'utf8'));
  for (const name of [
    `dist/androidtv/tv-smarttv-androidtv-${version}.apk`,
    `dist/androidtv/tv-smarttv-androidtv-${version}.apk.manifest.json`,
    `dist/androidtv/tv-smarttv-androidtv-${version}.apk.manifest.sig`,
    `dist/webos/tvsmarttv.app_${version}_all.ipk`,
    `dist/webos/tvsmarttv.app_${version}_all.ipk.manifest.json`,
    `dist/webos/tvsmarttv.app_${version}_all.ipk.manifest.sig`,
  ]) {
    if (existsSync(join(wurzel, name))) eintraege.push({ name, daten: readFileSync(join(wurzel, name)), ungepackt: true });
  }
  const summen = [...eintraege]
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .map((e) => `${createHash('sha256').update(e.daten).digest('hex')}  ${e.name}\n`)
    .join('');
  eintraege.push({ name: 'SHA256SUMS.txt', daten: Buffer.from(summen), ungepackt: false });
  return { version, eintraege };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { version, eintraege } = sammle();
  const geheim = geheimnisse();
  const zip = schreibeZip(eintraege);
  // Auch das fertige Archiv prüfen, nicht nur die Quellen.
  const probleme = [...pruefeInhalt(eintraege, geheim), ...pruefeInhalt(liesZip(zip), geheim)];
  if (probleme.length) throw new Error(probleme.join('\n'));
  const dir = join(WURZEL, 'dist', 'programm');
  mkdirSync(dir, { recursive: true });
  const datei = join(dir, `TV-SMARTTV-${version}.zip`);
  const summe = createHash('sha256').update(zip).digest('hex');
  writeFileSync(datei, zip);
  writeFileSync(`${datei}.sha256`, `${summe}  TV-SMARTTV-${version}.zip\n`);
  console.log(`${datei}  ${zip.length} Bytes  SHA-256 ${summe}  ohne privates Schlüsselmaterial`);
}
