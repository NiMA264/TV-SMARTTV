import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [inst, rel] = process.argv.slice(2);
const { liesPaket, pruefeAppPaket } = await import(pathToFileURL(`${inst}/src/installation/paket.js`).href);
const pem = readFileSync(`${rel}/apps/vertrauen/test-app.pem`, 'utf8');
const faelle = [
  ['androidtv', `${rel}/apps/androidtv/tv-smarttv-androidtv-0.9.0.apk`],
  ['webos', `${rel}/apps/webos/tvsmarttv.app_0.9.0_all.ipk`],
];
let fehler = 0;
for (const [plattform, datei] of faelle) {
  const p = liesPaket(datei);
  const t = pruefeAppPaket(p, { plattform, schluessel: [{ kanal: 'test', pem }], kanal: 'test' });
  const r = pruefeAppPaket(p, { plattform, schluessel: [{ kanal: 'release', pem }], kanal: 'release' });
  const f = pruefeAppPaket(p, { plattform: plattform === 'webos' ? 'androidtv' : 'webos', schluessel: [{ kanal: 'test', pem }], kanal: 'test' });
  const kaputt = { ...p, daten: Buffer.concat([p.daten, Buffer.from([0])]) };
  const k = pruefeAppPaket(kaputt, { plattform, schluessel: [{ kanal: 'test', pem }], kanal: 'test' });
  const ok = t.fehler === null && r.fehler && f.fehler && k.fehler;
  if (!ok) fehler++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${plattform}: Testkanal ${t.fehler ?? 'gueltig'} | als Release: ${r.fehler} | andere Plattform: ${f.fehler} | veraendert: ${k.fehler}`);
  console.log(`      Manifest ${JSON.stringify(t.manifest)}`);
  const intern = `${inst}/dist/${plattform === 'webos' ? 'webos' : 'androidtv'}/${datei.split('/').pop()}`;
  const gleich = readFileSync(intern).equals(p.daten);
  if (!gleich) fehler++;
  console.log(`${gleich ? 'PASS' : 'FAIL'}  ${plattform}: Paket im Installer bytegleich mit apps/`);
}
console.log(fehler ? `FEHLER ${fehler}` : 'alle Paketpruefungen bestanden');
process.exitCode = fehler ? 1 : 0;