// Serie von webOS-Abnahmen nacheinander, jede isoliert und vollständig aufgehoben.
//   node werkzeuge/webos-serie.mjs --stand 0.7.0|0.6.0|0.5.0 --sim 6.0 --anzahl 5 --name NAME [--last 0]
// Der Stand 0.5.0 bzw. 0.6.0 läuft mit seinem eigenen, unveränderten Prüfskript aus einem Klon.
// --last K startet K Rechenschleifen als künstliche Systemlast. Während jedes Laufs schreibt der
// Systembeobachter je Sekunde CPU, Speicher, Vordergrundfenster, Audiodienst und Simulatorzustand.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as warte } from 'node:timers/promises';
import { Worker } from 'node:worker_threads';
import { parseArgs } from 'node:util';
import { WURZEL } from '../src/kern/katalog.js';
import { beobachte } from './systembeobachtung.mjs';

const { values } = parseArgs({ options: {
  stand: { type: 'string', default: '0.7.0' }, sim: { type: 'string', default: '6.0' },
  anzahl: { type: 'string', default: '3' }, name: { type: 'string' }, last: { type: 'string', default: '0' },
  'alte-namensbeendigung': { type: 'boolean', default: false },
} });
const STAENDE = {
  '0.7.0': { wurzel: WURZEL, eigenerOrdner: true },
  '0.6.0': { wurzel: join(WURZEL, '.toolchain', 'pruefung-0.6.0'), eigenerOrdner: false },
  '0.5.0': { wurzel: join(WURZEL, '.toolchain', 'pruefung-0.5.0'), eigenerOrdner: false },
};
const stand = STAENDE[values.stand];
// Die eingefrorenen Prüfskripte 0.5.0/0.6.0 beenden beim Aufräumen jeden Simulatorprozess mit passendem
// Namen. Sie bleiben unverändert (Vergleichbarkeit), laufen aber nur noch mit ausdrücklicher Angabe.
if (stand && !stand.eigenerOrdner && !values['alte-namensbeendigung']) {
  throw new Error(`Stand ${values.stand} beendet Simulatorprozesse nach Namen. Nur starten, wenn kein anderer webOS-Simulator `
    + 'benutzt wird, und dann mit --alte-namensbeendigung.');
}
if (!stand || !existsSync(join(stand.wurzel, 'werkzeuge', 'webos-abnahme.mjs'))) throw new Error(`Stand ${values.stand} nicht vorhanden`);
const name = values.name ?? `${values.stand}-sim${values.sim}${Number(values.last) ? `-last${values.last}` : ''}`;
const ziel = join(WURZEL, 'docs', 'nachweise', '0.7.0', 'webos-stabilitaet', name);
if (existsSync(ziel)) throw new Error(`Serie ${name} existiert schon und wird nicht überschrieben`);
mkdirSync(ziel, { recursive: true });

function last(k) {
  const code = 'const { parentPort } = require("node:worker_threads"); let x = 0; let an = true; parentPort.on("message", () => { an = false; }); (function s() { const e = Date.now() + 50; while (Date.now() < e) x = Math.sqrt(x + 1); if (an) setImmediate(s); })();';
  return Array.from({ length: k }, () => new Worker(code, { eval: true }));
}

const zusammenfassung = [];
for (let i = 1; i <= Number(values.anzahl); i++) {
  const ordner = join(ziel, `lauf-${String(i).padStart(2, '0')}`);
  mkdirSync(ordner);
  const beobachter = beobachte(join(ordner, 'system.jsonl'));
  const arbeiter = last(Number(values.last));
  const beginn = new Date();
  const env = { ...process.env };
  if (stand.eigenerOrdner) env.TVS_NACHWEIS = ordner;
  const ausgabe = await new Promise((fertig) => {
    const p = spawn(process.execPath, [join('werkzeuge', 'webos-abnahme.mjs'), values.sim], { cwd: stand.wurzel, env, windowsHide: true });
    let text = '';
    p.stdout.on('data', (d) => { text += d; });
    p.stderr.on('data', (d) => { text += d; });
    p.on('exit', (code) => fertig({ text, code }));
  });
  for (const a of arbeiter) { a.postMessage('aus'); await a.terminate(); }
  await beobachter.stoppe();
  writeFileSync(join(ordner, 'ausgabe.txt'), ausgabe.text);
  if (!stand.eigenerOrdner) {
    // Das alte Skript schreibt in seinen eigenen Versionsordner; dieser Lauf wird hierher kopiert.
    const alt = join(stand.wurzel, 'docs', 'nachweise', values.stand, `webos-${values.sim}`);
    if (existsSync(alt)) cpSync(alt, join(ordner, 'nachweis'), { recursive: true });
  }
  const ergebnis = /Ergebnis: (\d+) PASS, (\d+) FAIL/.exec(ausgabe.text);
  const fails = ausgabe.text.split(/\r?\n/).filter((z) => z.startsWith('FAIL')).map((z) => z.slice(6));
  const zeile = { lauf: i, beginn: beginn.toISOString(), ende: new Date().toISOString(), pass: Number(ergebnis?.[1] ?? 0), fail: Number(ergebnis?.[2] ?? -1), erster_fail: fails[0] ?? null };
  zusammenfassung.push(zeile);
  console.log(JSON.stringify(zeile));
  await warte(3000);
}
writeFileSync(join(ziel, 'serie.json'), `${JSON.stringify({ stand: values.stand, sim: values.sim, last: Number(values.last), laeufe: zusammenfassung }, null, 2)}\n`);
console.log(`${zusammenfassung.filter((z) => z.fail === 0).length} von ${zusammenfassung.length} Läufen ohne FAIL. ${ziel}`);
