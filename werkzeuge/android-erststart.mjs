// Untersucht den ersten App-Start auf einem frisch gestarteten Emulator, Lauf für Lauf.
//   node werkzeuge/android-erststart.mjs --api 34 --anzahl 3 --warten 0 --name NAME
// Je Lauf: eigenen Emulator starten, auf sys.boot_completed warten, optional --warten Sekunden ruhen,
// dann die vollständige Abnahme in einen eigenen Ordner. Beendet wird nur der selbst gestartete
// Emulator (über seine Seriennummer) und nur der eigene Systembeobachter.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as warte } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { adb } from '../plattformen/androidtv/adb.js';
import { WURZEL } from '../src/kern/katalog.js';
import { beobachte } from './systembeobachtung.mjs';

const { values } = parseArgs({ options: {
  api: { type: 'string', default: '34' }, anzahl: { type: 'string', default: '3' },
  warten: { type: 'string', default: '0' }, name: { type: 'string' }, version: { type: 'string', default: '0.9.0' },
} });
const PORTS = { 34: 5580, 23: 5582 };
const port = PORTS[values.api];
if (!port) throw new Error('--api 34 oder 23');
const serie = `${values.api}-${values.name ?? `warten${values.warten}`}`;
if (!/^\d+\.\d+\.\d+$/.test(values.version)) throw new Error('--version als 1.2.3');
const ziel = join(WURZEL, 'docs', 'nachweise', values.version, 'android-erststart', serie);
if (existsSync(ziel)) throw new Error(`Serie ${serie} existiert schon und wird nicht überschrieben`);
mkdirSync(ziel, { recursive: true });
const seriennummer = `emulator-${port}`;

async function laufend() {
  const r = await adb(['devices']).catch(() => ({ stdout: '' }));
  return r.stdout.includes(seriennummer);
}

async function bootFertig(grenzeMs) {
  const beginn = Date.now();
  while (Date.now() - beginn < grenzeMs) {
    const r = await adb(['-s', seriennummer, 'shell', 'getprop', 'sys.boot_completed']).catch(() => null);
    if (r?.stdout?.trim() === '1') return Date.now() - beginn;
    await warte(3000);
  }
  return null;
}

function fuehreAus(befehl, argumente, env, ausgabe) {
  return new Promise((fertig) => {
    const p = spawn(befehl, argumente, { cwd: WURZEL, env, windowsHide: true });
    let text = '';
    p.stdout.on('data', (d) => { text += d; });
    p.stderr.on('data', (d) => { text += d; });
    p.on('exit', (code) => { if (ausgabe) writeFileSync(ausgabe, text); fertig({ code, text }); });
  });
}

if (await laufend()) throw new Error(`${seriennummer} läuft schon; diese Serie startet nur eigene Emulatoren`);
const ergebnisse = [];
for (let i = 1; i <= Number(values.anzahl); i++) {
  const ordner = join(ziel, `lauf-${String(i).padStart(2, '0')}`);
  mkdirSync(ordner);
  const beobachter = beobachte(join(ordner, 'system.jsonl'));
  const beginn = new Date();
  const emulator = spawn(process.execPath, [join('werkzeuge', 'emulator.mjs'), values.api], { cwd: WURZEL, windowsHide: true, stdio: 'ignore' });
  const emulatorEnde = new Promise((f) => emulator.once('exit', f));
  const bootMs = await bootFertig(600000);
  let abnahme = { code: null, text: 'Emulator nicht gestartet' };
  if (bootMs !== null) {
    await warte(Number(values.warten) * 1000);
    abnahme = await fuehreAus(process.execPath, [join('werkzeuge', 'emulator-abnahme.mjs'), seriennummer],
      { ...process.env, TVS_NACHWEIS: ordner }, join(ordner, 'ausgabe.txt'));
  }
  await adb(['-s', seriennummer, 'emu', 'kill']).catch(() => null);
  await Promise.race([emulatorEnde, warte(60000)]);
  await beobachter.stoppe();
  const erg = /Ergebnis: (\d+) PASS, (\d+) FAIL/.exec(abnahme.text);
  const erststart = /INFO {2}Erststart: ([^\n]*)/.exec(abnahme.text)?.[1] ?? null;
  const zeile = { lauf: i, beginn: beginn.toISOString(), boot_ms: bootMs, warten_s: Number(values.warten),
    pass: Number(erg?.[1] ?? 0), fail: Number(erg?.[2] ?? -1), erststart,
    fails: abnahme.text.split(/\r?\n/).filter((z) => z.startsWith('FAIL')).map((z) => z.slice(6)) };
  ergebnisse.push(zeile);
  console.log(JSON.stringify(zeile));
  await warte(5000);
}
writeFileSync(join(ziel, 'serie.json'), `${JSON.stringify({ api: Number(values.api), warten_s: Number(values.warten), laeufe: ergebnisse }, null, 2)}\n`);
