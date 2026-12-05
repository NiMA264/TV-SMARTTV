// Baut je Plattform eine eigenständige HTML-Datei aus den gemeinsamen Bausteinen.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WURZEL, ladeKatalog } from './kern/katalog.js';

const VORSCHAU = { links: [37], hoch: [38], rechts: [39], runter: [40], ok: [13], zurueck: [8, 27], seite_vor: [34], seite_zurueck: [33] };
const einbetten = (s) => s.replace(/<\/script/gi, '<\\/script');
// Nichts nachladen und nichts per Skript abfragen. Nur Medienelemente dürfen Adressen öffnen.
const RICHTLINIE = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src * data:; media-src * data: blob:";

export function baueSeite({ tasten, skript, version = '', webMedien = true }) {
  const lies = (datei) => readFileSync(join(WURZEL, 'runtime', datei), 'utf8');
  const skripte = [
    `window.TVS_VERSION = ${JSON.stringify(version)};`,
    ...(webMedien ? [lies('web-medien.js')] : []),
    skript,
    `window.TVS_TASTEN = ${JSON.stringify(tasten)};`,
    lies('kern.js'),
    lies('ansicht.js'),
  ];
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${RICHTLINIE}">
<title>TV-SMARTTV</title>
<style>${lies('stil.css')}
${lies('glas.css')}</style></head>
<body><div id="rahmen">
<div id="kopf"><div id="marke">TV-SMARTTV</div><div id="status"><span id="netz" class="chip"></span><span id="uhr"></span></div></div>
<div id="titel" role="heading" aria-level="1"></div><div id="info"></div>
<div id="liste" role="listbox"></div><div id="meldung" role="status"></div><div id="blatt"></div>
</div><div id="ebene"></div>
${skripte.map((s) => `<script>${einbetten(s)}</script>`).join('\n')}
</body></html>
`;
}

export const projektversion = () => JSON.parse(readFileSync(join(WURZEL, 'package.json'), 'utf8')).version;

export function baueRuntime(katalog, ziel) {
  const ziele = [{ id: 'vorschau', tasten: VORSCHAU, skript: 'window.TVS_PLATTFORM = {};' }];
  for (const a of katalog.adapter.values()) {
    if (a.runtime.art === 'web') {
      ziele.push({ id: a.id, tasten: a.runtime.tasten, skript: readFileSync(join(a.ordner, 'runtime.js'), 'utf8') });
    }
  }
  const version = projektversion();
  return ziele.map(({ id, tasten, skript }) => {
    mkdirSync(join(ziel, id), { recursive: true });
    const datei = join(ziel, id, 'index.html');
    writeFileSync(datei, baueSeite({ tasten, skript, version }));
    return datei;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const datei of baueRuntime(ladeKatalog(), join(WURZEL, 'dist', 'runtime'))) console.log(datei);
}
