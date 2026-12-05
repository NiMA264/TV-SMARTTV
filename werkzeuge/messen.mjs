// Ressourcen und Bedienbarkeit, soweit am PC messbar: node werkzeuge/messen.mjs
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { randomFillSync } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { analysiereFirmware } from '../src/firmware/analysator.js';
import { WURZEL, ladeKatalog } from '../src/kern/katalog.js';
import { baueSeite, projektversion } from '../src/runtime-bauen.js';

const lies = (...p) => readFileSync(join(WURZEL, ...p), 'utf8');
const version = projektversion();
const zeilen = [`Messung TV-SMARTTV ${version} am PC`, `Zeit: ${new Date().toISOString()}`, ''];
let fehler = 0;
const pruefe = (name, ok) => {
  if (!ok) fehler += 1;
  zeilen.push(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
};

const kanal = (x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const helligkeit = (hex) => [1, 3, 5].map((i) => kanal(parseInt(hex.slice(i, i + 2), 16) / 255))
  .reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
const kontrast = (a, b) => {
  const [h, d] = [helligkeit(a), helligkeit(b)].sort((x, y) => y - x);
  return (h + 0.05) / (d + 0.05);
};
for (const [name, vorne, hinten] of [
  ['Text auf Kachel', '#f2f5f7', '#132436'], ['Detail auf Kachel', '#b9c7d4', '#132436'],
  ['Text auf Fokus', '#07111c', '#f0b84b'], ['Fokus gegen Hintergrund', '#f0b84b', '#07111c'],
]) {
  const stil = lies('runtime', 'stil.css');
  const k = kontrast(vorne, hinten);
  pruefe(`Kontrast ${name} ${k.toFixed(1)}:1 (mindestens 4,5)`, k >= 4.5 && stil.includes(vorne) && stil.includes(hinten));
}

const kern = vm.runInNewContext(`${lies('runtime', 'kern.js')};TVS_KERN`);
for (const ziel of kern.bereiche) {
  // Kürzester Weg vom Start, gesucht mit echten Tasten.
  let offen = [[]];
  let weg = null;
  while (!weg && offen.length && offen[0].length < 6) {
    const naechste = [];
    for (const folge of offen) {
      for (const taste of ['links', 'rechts', 'hoch', 'runter', 'ok']) {
        const app = kern.erstelle({}, 'de');
        for (const t of [...folge, taste]) app.druecke(t);
        if (app.zustand.seite === ziel) weg ??= [...folge, taste];
        else if (app.zustand.seite === 'start') naechste.push([...folge, taste]);
      }
    }
    offen = naechste;
  }
  pruefe(`${ziel}: ${weg?.length} Tasten vom Start (höchstens 4)`, Boolean(weg) && weg.length <= 4);
}

const seite = Buffer.byteLength(baueSeite({ version, tasten: {}, skript: '' }));
zeilen.push(`INFO  Web-Runtime ${(seite / 1024).toFixed(1)} KiB unkomprimiert`);
for (const p of [`androidtv/tv-smarttv-androidtv-${version}.apk`, `webos/tvsmarttv.app_${version}_all.ipk`]) {
  zeilen.push(`INFO  ${p}: ${statSync(join(WURZEL, 'dist', p)).size} Bytes`);
}

const tmp = mkdtempSync(join(tmpdir(), 'tvsmart-messung-'));
try {
  const datei = join(tmp, 'zufall.bin');
  writeFileSync(datei, randomFillSync(Buffer.alloc(32 * 1024 ** 2)));
  const start = performance.now();
  await analysiereFirmware(datei, ladeKatalog());
  const ms = Math.round(performance.now() - start);
  const rss = Math.round(process.resourceUsage().maxRSS / 1024);
  zeilen.push(`INFO  Analysator: 32 MiB Zufallsdaten in ${ms} ms, Spitze ${rss} MB RSS (keine TV-Firmware)`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

const aus = join(WURZEL, 'docs', 'nachweise', version, 'pc');
mkdirSync(aus, { recursive: true });
writeFileSync(join(aus, 'messung.txt'), `${zeilen.join('\n')}\n`);
console.log(zeilen.join('\n'));
process.exitCode = fehler ? 1 : 0;
