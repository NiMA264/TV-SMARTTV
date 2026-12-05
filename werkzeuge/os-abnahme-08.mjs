// Abnahme des eigenen TV-Systems 0.8.0 im Emulatorprofil qemu-x86_64.
//   node werkzeuge/os-abnahme-08.mjs [--lauf NAME] [--ram 512] [--nur teil1,teil2]
// Teile: start, einstellungen, medien, update, fehler, sicherheit, wache, last, haenger. Ohne --nur laufen alle nacheinander.
//   --minuten N: Dauer des Langzeitteils (Vorgabe 10).
// Bedienung nur über simulierte Fernbedienungstasten (QMP send-key); Auswertung der Ereigniszeilen "TVS:..." der
// seriellen Konsole, Bildschirmfotos und der Tonaufnahme am Audioausgang des Emulators.
// Ein Erfolg hier ist ein Emulatorerfolg, kein Nachweis für einen Fernseher.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as warte } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { WURZEL } from '../src/kern/katalog.js';
import { Lauf, Maschine, analysiereWav, datenOffset, kaltstart, wsl, wslSkript } from './os-abnahme.mjs';
import { bildinhalt, unterschied } from './png.mjs';
import { rechnerlast } from './rechnerlast.mjs';

const VERSION = '0.8.0';
const DIST = join(WURZEL, 'dist', 'os', VERSION);
const ABBILD = join(DIST, 'disk.img');
const ROOTFS = join(DIST, 'rootfs.ext2');
// Ziel der Abnahme: qemu-x86_64 (GRUB) oder qemu-aarch64 (U-Boot, os-abnahme-arm64.mjs). Gemeinsame Teile lesen nur diese Angaben.
// kernelVersatz: Lage des Kernels in der Systempartition. GRUB liest bzImage aus dem Dateisystem (Beschädigung am
// Anfang trifft den Superblock); U-Boot (ab 0.9.0) liest das FIT roh hinter Dateisystem und Hash-Baum.
export const ZIEL = { version: VERSION, kernelVersatz: 0, profil: 'qemu-x86_64', abbild: ABBILD, rootfs: ROOTFS, marke: 'TVS-GRUB', bootlader: 'GRUB', update: 'ab-grub', steuerung: 'grubenv' };
export function setzeZiel(z) { Object.assign(ZIEL, z); }
// Startzeile des Bootladers; Leerraum beliebig (GRUB bricht nach 80 Zeichen um), ein Leerzeichen am Ende verlangt Leerraum.
export const startzeile = (s, flags = '') => new RegExp(`${ZIEL.marke}\\s+${s.trim().split(/\s+/).join('\\s+')}${s.endsWith(' ') ? '\\s' : ''}`, flags);
const sha = (b) => createHash('sha256').update(b).digest('hex');
const GRENZE_MS = 100;

// ---------- Auswertung ----------
export function p95(werte) {
  if (!werte.length) return null;
  const s = [...werte].sort((a, b) => a - b);
  return s[Math.max(0, Math.ceil(s.length * 0.95) - 1)];
}

// Tonfolge: je Fenster die stärkste von mehreren Frequenzen (Goertzel), nur Fenster mit hörbarem Pegel.
export function toene(daten, frequenzen, fensterS = 0.5) {
  const w = analysiereWav(daten);
  if (!w.gueltig) return { gueltig: false, fenster: [] };
  let pos = 12, start = 0, laenge = 0;
  while (pos + 8 <= daten.length) {
    const id = daten.toString('latin1', pos, pos + 4), n = daten.readUInt32LE(pos + 4);
    if (id === 'data') { start = pos + 8; laenge = Math.min(n, daten.length - start); break; }
    pos += 8 + n + (n & 1);
  }
  const k = w.kanaele, rate = w.rate, proRahmen = 2 * k;
  const rahmen = Math.floor(laenge / proRahmen), fenster = Math.floor(rate * fensterS);
  const ergebnis = [];
  for (let f0 = 0; f0 + fenster <= rahmen; f0 += fenster) {
    let summe = 0;
    const leistung = frequenzen.map((f) => {
      const c = 2 * Math.cos((2 * Math.PI * f) / rate);
      let s1 = 0, s2 = 0;
      for (let i = 0; i < fenster; i++) {
        const v = daten.readInt16LE(start + (f0 + i) * proRahmen);
        const s0 = v + c * s1 - s2;
        s2 = s1;
        s1 = s0;
      }
      return s1 * s1 + s2 * s2 - c * s1 * s2;
    });
    for (let i = 0; i < fenster; i++) { const v = daten.readInt16LE(start + (f0 + i) * proRahmen); summe += v * v; }
    const rms = Math.sqrt(summe / fenster);
    const gesamt = leistung.reduce((a, b) => a + b, 0) || 1;
    const best = leistung.indexOf(Math.max(...leistung));
    ergebnis.push({ t: f0 / rate, rms: Math.round(rms), ton: rms > 300 && leistung[best] / gesamt > 0.6 ? frequenzen[best] : null });
  }
  return { gueltig: true, fenster: ergebnis };
}

export function tonFolge(fenster) {
  const folge = [];
  for (const f of fenster) {
    if (!f.ton) continue;
    const letzte = folge[folge.length - 1];
    if (letzte && letzte.ton === f.ton) letzte.fenster++;
    else folge.push({ ton: f.ton, fenster: 1 });
  }
  return folge;
}

// ---------- Hilfen für die Bedienung ----------
async function tasten(m, folge) {
  for (const [q, f] of folge) await m.taste(q, f);
}

export async function startWarten(lauf, m, bezeichnung) {
  const k = await kaltstart(lauf, m, bezeichnung);
  // Bei fester oder gespeicherter Stufe kommt das Ereignis vor "bereit", bei der Messung danach.
  const ab = m.ereignisse().map((e) => e.name).lastIndexOf('start');
  const passt = (x) => ['messung', 'gespeichert', 'fest'].includes(x.quelle);
  const schon = m.ereignisse().slice(ab).filter((e) => e.name === 'darstellung' && e.daten && passt(e.daten)).pop()?.daten;
  const d = schon ?? await m.warteAuf('darstellung', passt, 300000);
  return { ...k, darstellung: d };
}

// Startseite: die Starttaste fuehrt immer dorthin; eine offene Ersteinrichtung (ab 0.10) gilt damit als verschoben.
export async function zurStartseite(m) {
  await m.taste('home', 'start');
  await m.warteAuf('ansicht', (d) => d.name === 'start');
}

// Kacheln der Startseite ab 0.10 (app/ansichten.c, START_EINTRAEGE), Raster mit 4 Spalten.
export const START_KACHELN = ['fernsehen', 'sender_favoriten', 'programmfuehrer', 'radio', 'smart_apps', 'medien', 'einstellungen',
  'netzwerk', 'system', 'neustart', 'ausschalten'];
const START_SPALTEN = 4;

// Fokus der Startseite auf eine Kachel nach Namen bringen (erst waagrecht in die Zielspalte, dann senkrecht;
// geht senkrecht nichts, weil die letzte Reihe kuerzer ist, zuerst waagrecht).
export async function startKachel(m, name) {
  const ziel = START_KACHELN.indexOf(name);
  if (ziel < 0) throw new Error(`Kachel ${name} unbekannt`);
  const n = START_KACHELN.length;
  const alle = m.ereignisse();
  let ab = -1;
  alle.forEach((e, k) => { if (e.name === 'ansicht' && e.daten?.name === 'start') ab = k; });
  let f = alle.slice(ab + 1).filter((e) => e.name === 'fokus' && e.daten?.ansicht === 'start').pop()?.daten;
  if (!f) f = await m.warteAuf('fokus', (d) => d.ansicht === 'start', 20000);
  let i = f.index;
  for (let k = 0; k < 12 && i !== ziel; k++) {
    const zr = Math.floor(ziel / START_SPALTEN), ir = Math.floor(i / START_SPALTEN);
    const zs = ziel % START_SPALTEN, is = i % START_SPALTEN;
    let q, f2, neu;
    if (is < zs && i + 1 < n) [q, f2, neu] = ['right', 'rechts', i + 1];
    else if (is > zs) [q, f2, neu] = ['left', 'links', i - 1];
    else if (zr > ir && i + START_SPALTEN < n) [q, f2, neu] = ['down', 'runter', i + START_SPALTEN];
    else if (ir > 0 && (zr < ir || is < zs)) [q, f2, neu] = ['up', 'hoch', i - START_SPALTEN];   // letzte Reihe ist kuerzer
    else throw new Error(`Kachel ${name} von ${i} aus nicht erreichbar`);
    await m.taste(q, f2);
    f = await m.warteAuf('fokus', (d) => d.ansicht === 'start' && d.index === neu, 20000);
    i = f.index;
  }
  if (i !== ziel) throw new Error(`Kachel ${name} nicht erreicht (Fokus ${i})`);
}

export async function oeffneEinstellungen(m) {
  await m.taste('m', 'menue');
  await m.warteAuf('ansicht', (d) => d.name === 'einstellungen');
  await m.warteAuf('fokus', (d) => d.ansicht === 'einstellungen', 20000);
}

// Fokus in einer Liste auf Index i bringen. Gezählt wird nur am jeweils nächsten Fokusereignis dieser Ansicht.
export async function listeAuf(m, ansicht, i) {
  // Nur Fokusereignisse nach dem letzten Aufbau dieser Ansicht (das Protokoll läuft über Neustarts hinweg weiter).
  const alle = m.ereignisse();
  let ab = -1;
  alle.forEach((e, k) => { if (e.name === 'ansicht' && e.daten?.name === ansicht) ab = k; });
  let f = alle.slice(ab + 1).filter((e) => e.name === 'fokus' && e.daten?.ansicht === ansicht).pop()?.daten;
  if (!f) f = await m.warteAuf('fokus', (d) => d.ansicht === ansicht, 20000);
  for (let k = 0; k < 16 && f.index !== i; k++) {
    const runter = f.index < i, ziel = f.index + (runter ? 1 : -1);
    await m.taste(runter ? 'down' : 'up', runter ? 'runter' : 'hoch');
    f = await m.warteAuf('fokus', (d) => d.ansicht === ansicht && d.index === ziel, 20000);
  }
  if (f.index !== i) throw new Error(`Fokus ${ansicht}/${i} nicht erreicht`);
}

// Ereignis ab einer Stelle im Protokoll, auch wenn es vor dem zuletzt abgewarteten Ereignis kam.
export async function warteSeit(m, ab, name, pruefe = () => true, ms = 30000) {
  const bis = Date.now() + ms;
  for (;;) {
    const e = m.ereignisse().slice(ab).find((x) => x.name === name && x.daten && pruefe(x.daten));
    if (e) return e.daten;
    if (Date.now() > bis) throw new Error(`Zeitüberschreitung beim Warten auf TVS:${name}`);
    if (m.code !== undefined) throw new Error(`QEMU beendet beim Warten auf TVS:${name}`);
    await warte(200);
  }
}

// Taste, die eine Ansicht öffnet: auf deren Aufbau und ersten Fokus warten, gezählt ab dem Tastendruck.
// Ereignisse, die die Ansicht beim Aufbau meldet (netz, mediathek, update_lage), kommen vor "ansicht".
export async function oeffneMit(m, q, f, ansicht) {
  const ab = m.ereignisse().length;
  await m.taste(q, f);
  await warteSeit(m, ab, 'ansicht', (d) => d.name === ansicht, 30000);
  await warteSeit(m, ab, 'fokus', (d) => d.ansicht === ansicht, 30000);
  return ab;
}

// Eine Taste, dann auf das gezeichnete Bild warten: Zeit von Taste bis Bild, ohne gestaute Tasten.
export async function latenzTaste(m, q, f) {
  await m.taste(q, f);
  return m.warteAuf('latenz', () => true, 20000);
}

// Taste mit Ansichtswechsel: das Ereignis ansicht kommt vor dem fertigen Bild.
export async function wechselTaste(m, q, f, ansicht) {
  await m.taste(q, f);
  await m.warteAuf('ansicht', (x) => x.name === ansicht, 20000);
  return m.warteAuf('latenz', () => true, 20000);
}

export function letztes(m, name, pruefe = () => true) {
  return m.ereignisse().filter((e) => e.name === name && e.daten && pruefe(e.daten)).pop()?.daten ?? null;
}

// ---------- Teil 1: Start, Fähigkeiten, Darstellungsstufen, Navigation ----------
export async function teilStart(lauf, ram) {
  const m = new Maschine(lauf, 'a-start', { ram, schicht: lauf.schicht('start') });
  await lauf.schritt('A Start', async () => {
    const k = await startWarten(lauf, m, 'A Kaltstart');
    const module = k.start.module ?? {};
    const nicht = Object.entries(module).filter(([, v]) => /nicht bereit/.test(v));
    lauf.pruefe('A alle zehn Schnittstellen bereit (ab 0.10 mit Empfang, simulierte Anlage), Aktualisierung A/B aktiv', Object.keys(module).length === 10 && !nicht.length && module.update === ZIEL.update && module.empfang === 'simuliert', JSON.stringify(module));
    const text = m.text();
    lauf.pruefe(`A ${ZIEL.bootlader} startet System A ohne Probestart`, startzeile('ziel=A probe= ').test(text));
    const u = letztes(m, 'update', (d) => d.ereignis === 'start');
    lauf.pruefe(`A Bootsteuerung gelesen: Partition A, Version ${ZIEL.version}`, u?.slot === 'A' && u?.version === ZIEL.version, JSON.stringify(u));
    lauf.pruefe('A Datenpartition (Partition 4) eingehängt', /TVS:daten \{"geraet":"\/dev\/vda4"/.test(text));
    lauf.pruefe('A Kernel ohne Panik und ohne Speicherzugriffsfehler', !/Kernel panic|segfault|Oops/.test(text));
    const f = letztes(m, 'darstellung_faehigkeit');
    lauf.messungen.faehigkeit = f;
    lauf.pruefe('A Fähigkeiten der Grafik-Engine per Probezeichnung bestimmt', f && [f.deckkraft, f.unschaerfe, f.schatten, f.transformation].every((x) => x === 0 || x === 1),
      JSON.stringify(f));
    const mess = m.ereignisse().filter((e) => e.name === 'darstellung_mess').map((e) => e.daten);
    lauf.messungen.startmessung = mess;
    const gewaehlt = k.darstellung.stufe;
    // Gewählt ist die höchste gemessene Stufe unter der Grenze; alle höheren gemessenen lagen darüber.
    const stimmig = mess.length > 0 && mess.every((x) => (x.stufe > gewaehlt ? !x.ok : true)) &&
      (mess.find((x) => x.stufe === gewaehlt)?.ok === 1 || gewaehlt === 0) && gewaehlt <= f.hoechste;
    lauf.pruefe('A Darstellungsstufe nach Messung gewählt', stimmig,
      `gewählt ${gewaehlt} (${k.darstellung.name}), höchste mögliche ${f?.hoechste}; ${mess.map((x) => `${x.name} p95 ${x.p95_ms} ms`).join(', ')}`);
    await warte(1000);
    const bild = await m.foto('a01-start');
    const inhalt = bildinhalt(bild);
    lauf.pruefe('A Startbildschirm sichtbar, 1280x720', bild.breite === 1280 && bild.hoehe === 720 && inhalt.anteil > 0.1, `${(inhalt.anteil * 100).toFixed(1)} % Inhalt`);
  });

  // Automatische Wahl im Betrieb: einzeln gemessene Tasten mit Ansichtswechseln; Rückfall nur nach gemessener Überschreitung.
  await lauf.schritt('B0 automatische Stufe im Betrieb', async () => {
    await zurStartseite(m);
    await startKachel(m, 'medien');
    const vorher = m.ereignisse().length;
    for (let r = 0; r < 5; r++) {
      await latenzTaste(m, 'right', 'rechts');
      await latenzTaste(m, 'left', 'links');
      await wechselTaste(m, 'ret', 'ok', 'medien');
      await wechselTaste(m, 'esc', 'zurueck', 'start');
    }
    await warte(1500);
    const neu = m.ereignisse().slice(vorher);
    const rueck = neu.filter((e) => e.name === 'darstellung' && e.daten?.quelle === 'rueckfall').map((e) => e.daten);
    lauf.messungen.betrieb_auto = { rueckfaelle: rueck, latenz: neu.filter((e) => e.name === 'latenz').map((e) => e.daten) };
    const endstufe = m.ereignisse().filter((e) => e.name === 'darstellung').pop()?.daten;
    const text = rueck.map((r) => `auf ${r.name} nach p95 ${r.p95_ms} ms`).join(', ') || 'keiner';
    lauf.pruefe('B0 Rückfall nur bei gemessenem p95 ab 100 ms', rueck.every((r) => r.p95_ms >= GRENZE_MS), `${rueck.length} Rückfälle (${text}), Endstufe ${endstufe?.name}`);
    const gemerkt = neu.filter((e) => e.name === 'einstellung' && e.daten?.schluessel === 'darstellung.gemessen');
    lauf.pruefe('B0 jeder Rückfall wird beständig gespeichert', gemerkt.length === rueck.length && gemerkt.every((g) => g.daten.bestaendig === 1), `${gemerkt.length} gespeichert`);
  });

  // Jede Stufe einmal fest einstellen, Foto, Latenz und Speicher messen.
  await lauf.schritt('B Stufen', async () => {
    const hoechste = lauf.messungen.faehigkeit?.hoechste ?? 0;
    lauf.messungen.stufen = [];
    await oeffneEinstellungen(m);
    await listeAuf(m, 'einstellungen', 3);
    for (let s = 0; s <= hoechste; s++) {
      // Wert der Zeile Darstellung: auto -> flach -> glas -> milchglas -> raum
      await m.taste('right', 'rechts');
      const d = await m.warteAuf('darstellung', (x) => x.quelle === 'fest', 30000);
      if (d.stufe !== s) throw new Error(`Stufe ${d.stufe} statt ${s}`);
      await zurStartseite(m);
      await warte(500);
      await m.foto(`b0${s}-stufe-${d.name}`);
      const folge = [['right', 'rechts'], ['right', 'rechts'], ['down', 'runter'], ['left', 'links'], ['left', 'links'], ['up', 'hoch']];
      const lat = [];
      const last = await rechnerlast();
      // 24 Proben je Stufe: mindestens das Fenster der Rückfallregel (20), p95 ist dann nicht nur der Höchstwert.
      for (let r = 0; r < 4; r++) for (const [q, f] of folge) lat.push(await latenzTaste(m, q, f));
      // Ansichtswechsel (ganzes Bild neu aufbauen) getrennt messen
      const wechsel = [];
      await startKachel(m, 'medien');
      for (let r = 0; r < 3; r++) {
        wechsel.push(await wechselTaste(m, 'ret', 'ok', 'medien'));
        wechsel.push(await wechselTaste(m, 'esc', 'zurueck', 'start'));
      }
      const mess = await m.warteAuf('mess', () => true, 15000);
      const eintrag = { stufe: s, name: d.name, tasten: lat.length, p95_ms: p95(lat.map((x) => x.ms)), max_ms: Math.max(...lat.map((x) => x.ms)),
        bild_p95_ms: p95(lat.map((x) => x.bild_ms)), wechsel_p95_ms: p95(wechsel.map((x) => x.ms)), wechsel_bild_p95_ms: p95(wechsel.map((x) => x.bild_ms)),
        eingang_p95_ms: p95(lat.map((x) => x.eingang_ms)), verarbeitung_p95_ms: p95(lat.map((x) => x.verarbeitung_ms)), gesamt_p95_ms: p95(lat.map((x) => x.gesamt_ms)),
        flaeche_median_px: [...lat.map((x) => x.flaeche_px)].sort((a, b) => a - b)[lat.length >> 1],
        rss_kb: mess.rss_kb, rechnerlast: last };
      lauf.messungen.stufen.push(eintrag);
      lauf.notiz(`Stufe ${s} ${d.name}: Fokus Taste bis Bild p95 ${eintrag.p95_ms} ms (Eingang ${eintrag.eingang_p95_ms} ms, Verarbeitung ${eintrag.verarbeitung_p95_ms} ms, Bildaufbau ${eintrag.bild_p95_ms} ms, Fläche ${eintrag.flaeche_median_px} px), Ansichtswechsel p95 ${eintrag.wechsel_p95_ms} ms (Bildaufbau ${eintrag.wechsel_bild_p95_ms} ms), RSS ${eintrag.rss_kb} kB, Rechnerlast ${last.gesamt_prozent} % (fremd ${last.fremd_prozent} %, ${last.groesste.join(", ")})`);
      await oeffneEinstellungen(m);
      await listeAuf(m, 'einstellungen', 3);
    }
    const alle = lauf.messungen.stufen;
    lauf.pruefe('B jede freigegebene Stufe einstellbar, gemessen, ohne Absturz', alle.length === hoechste + 1 && !m.ereignisse().some((e) => e.name === 'ausstieg'),
      alle.map((x) => `${x.name}: Fokus p95 ${x.p95_ms} ms, Wechsel p95 ${x.wechsel_p95_ms} ms, ${x.rss_kb} kB`).join('; '));
    const flach = alle[0];
    lauf.pruefe('B flache Darstellung: Fokuswechsel unter der Grenze', flach && flach.p95_ms < GRENZE_MS, `p95 ${flach?.p95_ms} ms`);
    // Zurück auf automatisch: Wert weiter drehen bis "auto"
    await m.taste('right', 'rechts');
    const a = await m.warteAuf('darstellung', (x) => x.quelle === 'auto', 30000);
    lauf.pruefe('B zurück auf automatische Wahl', a.quelle === 'auto', JSON.stringify(a));
  });

  // Schnelle Tastenfolge: 20 Tasten ohne auf die Oberfläche zu warten.
  await lauf.schritt('C Navigation', async () => {
    await zurStartseite(m);
    const vorher = m.ereignisse().length;
    const folge = ['right', 'right', 'down', 'left', 'left', 'up', 'right', 'down', 'right', 'up', 'left', 'left', 'down', 'right', 'right', 'up', 'left', 'down', 'left', 'up'];
    const t0 = Date.now();
    for (const q of folge) await m.sende(q);
    const dauer = Date.now() - t0;
    await warte(4000);
    const neu = m.ereignisse().slice(vorher);
    const t = neu.filter((e) => e.name === 'taste').length;
    const fokus = neu.filter((e) => e.name === 'fokus').pop()?.daten;
    // Erwartetes Ziel im Raster der Startseite (ab 0.10: 4 Spalten, 11 Kacheln) von Index 0 aus
    let i = 0;
    const sp = 4, n = START_KACHELN.length;
    for (const q of folge) {
      if (q === 'right' && i % sp < sp - 1 && i + 1 < n) i++;
      if (q === 'left' && i % sp > 0) i--;
      if (q === 'down' && i + sp < n) i += sp;
      if (q === 'up' && i - sp >= 0) i -= sp;
    }
    lauf.pruefe('C 20 Tasten schnell hintereinander: keine verloren, Ziel erreicht', t === 20 && fokus?.index === i, `${t} Tasten in ${dauer} ms gesendet, Ziel ${fokus?.index} (erwartet ${i})`);
    const lat = neu.filter((e) => e.name === 'latenz').map((e) => e.daten.ms);
    lauf.messungen.schnellfolge = { tasten: t, gesendet_ms: dauer, latenz_p95_ms: p95(lat) };
    lauf.pruefe('C kein Absturz der Oberfläche', !m.ereignisse().some((e) => e.name === 'ausstieg'));
  });
  await m.beenden();
}

// ---------- Teil 2 und 3: Einstellungen und Netzwerk, Neustart, hartes Ausschalten, beschädigte Datei ----------
async function netzAuftrag(m, art, ms = 60000) {
  const s = await m.warteAuf('netz_auftrag_start', (d) => d.art === art, 20000);
  if (!s.gestartet) throw new Error(`Netzauftrag ${art} nicht gestartet`);
  return m.warteAuf('netz_auftrag', (d) => d.art === art, ms);
}

async function ipEingeben(m, feld, ziel, aktuell) {
  // Fokus auf das Feld, OK öffnet die Eingabe; links/rechts Stelle, hoch/runter und Programm ändern den Wert.
  await listeAuf(m, 'netzwerk', feld);
  await m.taste('ret', 'ok');
  await m.warteAuf('netz_eingabe', (d) => d.feld === feld, 20000);
  const a = aktuell.split('.').map(Number), z = ziel.split('.').map(Number);
  for (let o = 0; o < 4; o++) {
    if (o > 0) await m.taste('right', 'rechts');
    let diff = (z[o] - a[o] + 256) % 256;
    if (diff > 128) diff -= 256;
    const zehner = Math.trunc(diff / 10), einer = diff - zehner * 10;
    for (let k = 0; k < Math.abs(zehner); k++) await m.taste(zehner > 0 ? 'pgdn' : 'pgup', zehner > 0 ? 'seite_vor' : 'seite_zurueck');
    for (let k = 0; k < Math.abs(einer); k++) await m.taste(einer > 0 ? 'up' : 'down', einer > 0 ? 'hoch' : 'runter');
  }
  await m.taste('ret', 'ok');
  const e = await m.warteAuf('netz_eingabe', (d) => d.feld === feld && !('stelle' in d), 20000);
  if (e.wert !== ziel) throw new Error(`Eingabe ${e.wert} statt ${ziel}`);
}

export async function teilEinstellungenNetz(lauf, ram) {
  const schicht = lauf.schicht('einstellungen');
  const m = new Maschine(lauf, 'b-einstellungen', { ram, schicht });
  let dhcp;
  await lauf.schritt('D Einstellungen ändern', async () => {
    await startWarten(lauf, m, 'D Kaltstart');
    const e0 = m.ereignisse().find((x) => x.name === 'einstellungen')?.daten;
    lauf.pruefe('D erster Start mit Vorgaben', e0?.quelle === 'vorgabe' && e0?.bestaendig === 1, JSON.stringify(e0));
    await oeffneEinstellungen(m);
    await m.taste('right', 'rechts');
    const s = await m.warteAuf('einstellung', (d) => d.schluessel === 'sprache');
    await m.warteAuf('ansicht', (d) => d.name === 'einstellungen');
    await listeAuf(m, 'einstellungen', 1);
    await m.taste('right', 'rechts');
    const g = await m.warteAuf('einstellung', (d) => d.schluessel === 'schrift');
    await m.warteAuf('ansicht', (d) => d.name === 'einstellungen');
    await listeAuf(m, 'einstellungen', 2);
    await m.taste('left', 'links');
    const l = await m.warteAuf('einstellung', (d) => d.schluessel === 'lautstaerke');
    await listeAuf(m, 'einstellungen', 3);
    await m.taste('right', 'rechts');
    const d = await m.warteAuf('einstellung', (x) => x.schluessel === 'darstellung');
    await m.warteAuf('darstellung', (x) => x.quelle === 'fest', 30000);
    await m.foto('d00-einstellungen');
    lauf.pruefe('D Sprache, Schrift, Lautstärke, Darstellung beständig gespeichert',
      [s, g, l, d].every((x) => x.gespeichert === 1 && x.bestaendig === 1) && s.wert === 'en' && g.wert === 'gross' && l.wert === '60' && d.wert === 'flach',
      [s, g, l, d].map((x) => `${x.schluessel}=${x.wert}`).join(', '));
  });

  await lauf.schritt('E Netzwerk', async () => {
    await zurStartseite(m);
    await startKachel(m, 'netzwerk');
    const abN = await oeffneMit(m, 'ret', 'ok', 'netzwerk');
    const liste = await warteSeit(m, abN, 'netz_schnittstellen', () => true, 30000);
    dhcp = await warteSeit(m, abN, 'netz', (x) => x.verbunden === 1, 60000);
    lauf.pruefe('E Schnittstelle erkannt (Kernel), Art und MAC', liste.anzahl >= 1 && liste.liste.some((x) => x.name === 'eth0' && x.art === 'ethernet' && /^52:54:00/.test(x.mac)),
      JSON.stringify(liste.liste));
    lauf.pruefe('E DHCP-Adresse, Gateway und Status aus dem System', /^10\.0\.2\.\d+$/.test(dhcp.ipv4) && dhcp.gateway === '10.0.2.2' && dhcp.dhcp === 1 && dhcp.praefix === 24,
      JSON.stringify(dhcp));
    await m.foto('e00-netzwerk');
    await listeAuf(m, 'netzwerk', 6);
    await m.taste('ret', 'ok');
    const diag = await netzAuftrag(m, 'diagnose');
    lauf.messungen.diagnose_dhcp = diag;
    const s = diag.schritte;
    lauf.pruefe('E Verbindungsdiagnose: Schnittstelle, Leitung, Adresse, Gateway', ['schnittstelle', 'leitung', 'adresse', 'gateway'].every((k) => /^ok/.test(s[k] ?? '')),
      JSON.stringify(s));
    lauf.notiz(`E DNS-Prüfung: ${s.dns ?? 'fehlt'} (hängt am Internetzugang des Prüfrechners, keine Abnahmebedingung)`);
    await m.foto('e01-diagnose');

    // Netzwerkfehler: Kabel ziehen
    await m.befehl('set_link', { name: 'n0', up: false });
    const weg = await m.warteAuf('netz', (x) => x.verbindung === 0, 20000);
    await m.taste('ret', 'ok');
    const diag2 = await netzAuftrag(m, 'diagnose');
    await m.foto('e02-ohne-leitung');
    lauf.pruefe('E Leitung getrennt: Status und Diagnose melden den Fehler', weg.verbunden === 0 && /^fehler/.test(diag2.schritte.leitung ?? '') && diag2.ok === 0,
      JSON.stringify(diag2.schritte));
    await m.befehl('set_link', { name: 'n0', up: true });
    const wieder = await m.warteAuf('netz', (x) => x.verbunden === 1, 30000);
    lauf.pruefe('E Leitung wieder da: verbunden mit derselben Adresse', wieder.ipv4 === dhcp.ipv4);

    // Statische Adresse
    await listeAuf(m, 'netzwerk', 0);
    await m.taste('ret', 'ok');
    await ipEingeben(m, 1, '10.0.2.50', dhcp.ipv4);
    await listeAuf(m, 'netzwerk', 5);
    const abSt = m.ereignisse().length;
    await m.taste('ret', 'ok');
    const st = await netzAuftrag(m, 'statisch');
    const neu = await warteSeit(m, abSt, 'netz', (x) => x.ipv4 === '10.0.2.50', 30000);
    lauf.pruefe('E statische Adresse gesetzt und vom System übernommen', st.ok === 1 && neu.dhcp === 0 && neu.gateway === '10.0.2.2', JSON.stringify({ st: st.schritte, neu }));
    await listeAuf(m, 'netzwerk', 6);
    await m.taste('ret', 'ok');
    const diag3 = await netzAuftrag(m, 'diagnose');
    lauf.pruefe('E Diagnose mit statischer Adresse: Gateway erreichbar', /^ok/.test(diag3.schritte.gateway ?? ''), JSON.stringify(diag3.schritte));
    await m.foto('e03-statisch');

    // Falsches Gateway: Fehler wird erkannt, danach korrigiert
    await ipEingeben(m, 3, '10.0.2.99', '10.0.2.2');
    await listeAuf(m, 'netzwerk', 5);
    await m.taste('ret', 'ok');
    await netzAuftrag(m, 'statisch');
    await listeAuf(m, 'netzwerk', 6);
    await m.taste('ret', 'ok');
    const diag4 = await netzAuftrag(m, 'diagnose');
    lauf.pruefe('E falsches Gateway wird als nicht erreichbar erkannt', /^fehler/.test(diag4.schritte.gateway ?? ''), JSON.stringify(diag4.schritte));
    await ipEingeben(m, 3, '10.0.2.2', '10.0.2.99');
    await listeAuf(m, 'netzwerk', 5);
    await m.taste('ret', 'ok');
    const fix = await netzAuftrag(m, 'statisch');
    lauf.pruefe('E korrigiertes Gateway gespeichert und gesetzt', fix.ok === 1);
  });

  await lauf.schritt('F Neustart', async () => {
    await zurStartseite(m);
    await startKachel(m, 'neustart');
    await m.taste('ret', 'ok');
    await m.warteAuf('ansicht', (d) => d.name === 'frage');
    await m.taste('right', 'rechts');
    await m.taste('ret', 'ok');
    await m.warteAuf('herunterfahren', (d) => d.art === 'neustart');
    const s = await m.warteAuf('start', () => true, 300000);
    const e = await m.warteAuf('einstellungen', () => true, 30000);
    const nk = await m.warteAuf('netz_konfig', () => true, 30000).catch(() => null);
    await m.warteAuf('bereit', () => true, 300000);
    const abS = m.ereignisse().map((x) => x.name).lastIndexOf('start');
    const d = m.ereignisse().slice(abS).filter((x) => x.name === 'darstellung').pop()?.daten ?? await m.warteAuf('darstellung', () => true, 60000);
    const w = e.werte;
    lauf.pruefe('F alle Einstellungen nach Neustart erhalten',
      e.quelle === 'datei' && w.sprache === 'en' && w.schrift === 'gross' && w.lautstaerke === 60 && w.darstellung === 'flach' &&
      w.netz.modus === 'statisch' && w.netz.adresse === '10.0.2.50' && w.netz.gateway === '10.0.2.2', JSON.stringify(e));
    lauf.pruefe('F Darstellung und Netz nach Neustart wiederhergestellt', d.stufe === 0 && d.quelle === 'fest' && nk?.gestartet === 1, JSON.stringify({ d, nk }));
    await zurStartseite(m);
    await startKachel(m, 'netzwerk');
    const abF = await oeffneMit(m, 'ret', 'ok', 'netzwerk');
    const n = await warteSeit(m, abF, 'netz', (x) => x.verbunden === 1, 60000);
    lauf.pruefe('F statische Adresse nach Neustart aktiv', n.ipv4 === '10.0.2.50' && n.dhcp === 0, JSON.stringify(n));
    // Zurück auf DHCP
    await listeAuf(m, 'netzwerk', 0);
    await m.taste('ret', 'ok');
    await listeAuf(m, 'netzwerk', 5);
    const abD = m.ereignisse().length;
    await m.taste('ret', 'ok');
    const r = await netzAuftrag(m, 'dhcp');
    const n2 = await warteSeit(m, abD, 'netz', (x) => x.dhcp === 1 && x.verbunden === 1, 60000);
    lauf.pruefe('F zurück auf DHCP: Adresse wieder vom DHCP-Server', r.ok === 1 && n2.ipv4 === dhcp.ipv4, JSON.stringify(n2));
    lauf.pruefe('F Datenpartition war sauber ausgehängt', !/nicht sauber ausgehaengt/.test(m.text()));
  });

  // Hartes Ausschalten (Strom weg): QMP quit ohne Herunterfahren
  await lauf.schritt('G hartes Ausschalten', async () => {
    try { await m.befehl('quit'); } catch { /* getrennt */ }
    await Promise.race([m.ende, warte(20000)]);
  });
  await m.beenden();
  const m2 = new Maschine(lauf, 'c-nach-stromausfall', { ram, schicht });
  await lauf.schritt('G Kaltstart nach Stromausfall', async () => {
    await startWarten(lauf, m2, 'G Kaltstart');
    const e = m2.ereignisse().find((x) => x.name === 'einstellungen')?.daten;
    lauf.pruefe('G Einstellungen nach hartem Ausschalten erhalten', e?.quelle === 'datei' && e.werte.sprache === 'en' && e.werte.netz.modus === 'dhcp', JSON.stringify(e));
  });
  await m2.beenden();

  // Abbruch mitten im Schreiben: halbe temporäre Datei, Prozess endet sofort
  const m5 = new Maschine(lauf, 'f-schreibabbruch', { ram, schicht, eingriff: 'einstellungen-abbruch' });
  await lauf.schritt('I Abbruch beim Speichern', async () => {
    await startWarten(lauf, m5, 'I Start');
    const vorher = m5.ereignisse().find((x) => x.name === 'einstellungen')?.daten;
    await oeffneEinstellungen(m5);
    await listeAuf(m5, 'einstellungen', 2);
    await m5.taste('right', 'rechts');
    const t = await m5.warteAuf('testeingriff', (d) => d.art === 'einstellungen-abbruch', 30000);
    const aus = await m5.warteAuf('ausstieg', () => true, 30000);
    const nach = await m5.warteAuf('einstellungen', () => true, 60000);
    lauf.pruefe('I Abbruch mitten im Schreiben: alte Fassung bleibt vollständig gültig', Boolean(t) && aus.code === 70 && nach.quelle === 'datei' &&
      nach.werte.lautstaerke === vorher.werte.lautstaerke, `vorher ${vorher.werte.lautstaerke}, nach Abbruch ${nach.werte.lautstaerke} (${nach.quelle})`);
  });
  await m5.beenden();
  // Beschädigte Datei: ein gekipptes Zeichen in der Hauptdatei, dann in Haupt- und Sicherungsdatei
  const m3 = new Maschine(lauf, 'd-datei-beschaedigt', { ram, schicht, eingriff: 'einstellungen-kaputt' });
  await lauf.schritt('H beschädigte Einstellungsdatei', async () => {
    await startWarten(lauf, m3, 'H Start mit beschädigter Datei');
    const e = m3.ereignisse().find((x) => x.name === 'einstellungen')?.daten;
    const f = m3.ereignisse().find((x) => x.name === 'fehler' && x.daten?.modul === 'einstellungen')?.daten;
    lauf.pruefe('H Prüfsumme erkennt die Beschädigung, letzte gültige Fassung gilt', e?.quelle === 'sicherung' && Boolean(f) && e.werte.sprache === 'en',
      JSON.stringify({ e, f }));
  });
  await m3.beenden();
  const m4 = new Maschine(lauf, 'e-beide-beschaedigt', { ram, schicht, eingriff: 'einstellungen-beide-kaputt' });
  await lauf.schritt('H beide Dateien beschädigt', async () => {
    await startWarten(lauf, m4, 'H Start mit zwei beschädigten Dateien');
    const e = m4.ereignisse().find((x) => x.name === 'einstellungen')?.daten;
    lauf.pruefe('H Rückfall auf Standardwerte mit Fehlermeldung', e?.quelle === 'vorgabe_nach_fehler' && e.werte.sprache === 'de' && e.werte.lautstaerke === 70,
      JSON.stringify(e));
    await m4.foto('h00-vorgaben-nach-fehler');
  });
  await m4.beenden();
}

// ---------- Teil 4: Medienwiedergabe ----------
export async function oeffneMediathek(m) {
  await zurStartseite(m);
  await startKachel(m, 'medien');
  await m.taste('ret', 'ok');
  await m.warteAuf('ansicht', (d) => d.name === 'medien');
  await m.taste('right', 'rechts');
  await m.taste('right', 'rechts');
  const ab = await oeffneMit(m, 'ret', 'ok', 'mediathek');
  return warteSeit(m, ab, 'mediathek', () => true, 20000);
}

export async function spiele(m, liste, datei) {
  const i = liste.dateien.indexOf(datei);
  if (i < 0) throw new Error(`${datei} nicht in der Mediathek`);
  await listeAuf(m, 'mediathek', i);
  await m.taste('ret', 'ok');
  return m.warteAuf('wiedergabe', (d) => d.datei === datei && (d.ereignis === 'start' || d.ereignis === 'fehler'), 60000);
}

export async function teilMedien(lauf, ram) {
  const m = new Maschine(lauf, 'g-medien', { ram, schicht: lauf.schicht('medien') });
  await lauf.schritt('J Medien', async () => {
    await startWarten(lauf, m, 'J Kaltstart');
    const liste = await oeffneMediathek(m);
    lauf.pruefe('J Mediathek listet die lokalen Dateien', liste.anzahl >= 6, liste.dateien.join(', '));
    await m.foto('j00-mediathek');

    // Film mit Bild und Ton
    const s = await spiele(m, liste, 'film-mpeg4-aac.mp4');
    lauf.pruefe('J Film geöffnet: MPEG-4-Video und AAC-Ton dekodierbar', s.ereignis === 'start' && s.video === 'mpeg4' && s.ton === 'aac' && s.breite === 480 && s.kanaele === 2,
      JSON.stringify(s));
    await m.warteAuf('wiedergabe_mess', (d) => d.bilder > 10, 60000);
    const b1 = await m.foto('j01-film-a');
    await warte(1500);
    const b2 = await m.foto('j02-film-b');
    const d = unterschied(b1, b2, [300, 160, 980, 520]);
    const mess = await m.warteAuf('wiedergabe_mess', (x) => x.zustand === 'laeuft', 20000);
    lauf.messungen.film = mess;
    lauf.pruefe('J Bilder werden dekodiert und angezeigt (Bild ändert sich)', d > 0.01 && mess.bilder > 0, `${(d * 100).toFixed(2)} % geändert, ${mess.bilder} Bilder, ${mess.verworfen} verworfen`);
    lauf.pruefe('J Ton wird dekodiert und ausgegeben', mess.ton_rahmen > 48000, `${mess.ton_rahmen} Rahmen an ALSA`);
    lauf.notiz(`J Ressourcen beim Film: CPU ${mess.cpu_prozent} % (2 vCPU, TCG), RSS ${mess.rss_kb} kB, ${mess.bilder} Bilder angezeigt, ${mess.verworfen} verworfen`);

    // Pause mit OK
    await m.taste('ret', 'ok');
    await m.warteAuf('wiedergabe', (x) => x.ereignis === 'pause', 10000);
    await warte(1200);
    const p1 = await m.warteAuf('wiedergabe_mess', (x) => x.zustand === 'pause', 10000);
    const f1 = await m.foto('j03-pause-a');
    await warte(2500);
    const p2 = await m.warteAuf('wiedergabe_mess', (x) => x.zustand === 'pause', 10000);
    const f2 = await m.foto('j04-pause-b');
    const dp = unterschied(f1, f2, [300, 160, 980, 520]);
    lauf.pruefe('J Pause hält Bild und Position an', Math.abs(p2.position_ms - p1.position_ms) < 300 && dp < 0.002, `Position ${p1.position_ms} -> ${p2.position_ms} ms, ${(dp * 100).toFixed(3)} % Bildänderung`);
    // Weiter mit der Wiedergabetaste der Fernbedienung
    await m.taste('audioplay', 'wiedergabe');
    await m.warteAuf('wiedergabe', (x) => x.ereignis === 'weiter', 10000);
    const w = await m.warteAuf('wiedergabe_mess', (x) => x.zustand === 'laeuft' && x.position_ms > p2.position_ms + 500, 20000);
    lauf.pruefe('J Wiedergabetaste setzt fort', Boolean(w), `Position ${w.position_ms} ms`);
    // 10 s vor
    await m.taste('right', 'rechts');
    const v = await m.warteAuf('wiedergabe_mess', (x) => x.position_ms > w.position_ms + 8000, 20000);
    lauf.pruefe('J rechts springt 10 s vor', Boolean(v), `${w.position_ms} -> ${v.position_ms} ms`);
    // Stopp mit der Stopptaste
    await m.taste('audiostop', 'stopp');
    await m.warteAuf('wiedergabe', (x) => x.ereignis === 'stopp', 10000);
    const st = await m.warteAuf('wiedergabe_mess', (x) => x.zustand === 'gestoppt', 10000);
    lauf.pruefe('J Stopptaste hält an und setzt auf den Anfang', st.position_ms === 0, JSON.stringify(st));
    await m.foto('j05-gestoppt');
    await m.taste('esc', 'zurueck');
    const be = await m.warteAuf('wiedergabe', (x) => x.ereignis === 'beendet', 10000);
    lauf.pruefe('J Zurück beendet die Wiedergabe', Boolean(be));

    // Nur Ton
    const fl = await spiele(m, liste, 'musik-flac.flac');
    await m.warteAuf('wiedergabe_mess', (x) => x.ton_rahmen > 96000, 30000);
    lauf.pruefe('J FLAC ohne Bild wird dekodiert', fl.ereignis === 'start' && fl.ton === 'flac' && fl.video === '', JSON.stringify(fl));
    await m.taste('esc', 'zurueck');
    await m.warteAuf('wiedergabe', (x) => x.ereignis === 'beendet', 10000);

    // Zweiter Container
    const av = await spiele(m, liste, 'clip-mjpeg-mp2.avi');
    await m.warteAuf('wiedergabe_mess', (x) => x.bilder > 5 && x.ton_rahmen > 44100, 30000);
    lauf.pruefe('J AVI mit MJPEG und MP2 (44,1 kHz mono) wird dekodiert', av.ereignis === 'start' && av.video === 'mjpeg' && av.ton === 'mp2' && av.rate === 44100 && av.kanaele === 1,
      JSON.stringify(av));
    await m.taste('esc', 'zurueck');
    await m.warteAuf('wiedergabe', (x) => x.ereignis === 'beendet', 10000);

    // Fehlerfälle
    const df = await spiele(m, liste, 'defekt-abgeschnitten.mp4');
    const ende = await m.warteAuf('wiedergabe', (x) => x.ereignis === 'ende' || (x.ereignis === 'fehler' && x.datei === 'defekt-abgeschnitten.mp4'), 90000);
    await m.foto('j06-defekt');
    lauf.pruefe('J abgeschnittene Datei: erkannt und gemeldet, kein Absturz', df.ereignis === 'start' && ['medien_unvollstaendig', 'medien_defekt'].includes(ende.fehler),
      JSON.stringify(ende));
    await m.taste('esc', 'zurueck');
    await m.warteAuf('ansicht', (x) => x.name === 'mediathek');
    const un = await spiele(m, liste, 'unbekannt.mp4');
    await m.foto('j07-unbekannt');
    lauf.pruefe('J unbekanntes Format wird mit Grund abgewiesen', un.ereignis === 'fehler' && un.fehler === 'medien_unbekannt', JSON.stringify(un));
    await m.taste('esc', 'zurueck');
    await m.warteAuf('ansicht', (x) => x.name === 'mediathek');
    const nu = await spiele(m, liste, 'nur-untertitel.mkv');
    lauf.pruefe('J Datei ohne Bild- und Tonspur: nicht unterstützt', nu.ereignis === 'fehler' && nu.fehler === 'medien_keine_spur', JSON.stringify(nu));
    await m.taste('esc', 'zurueck');
    lauf.pruefe('J kein Absturz der Oberfläche während der Wiedergabe', !m.ereignisse().some((e) => e.name === 'ausstieg'));
  });
  await m.beenden();
  // Ton am Ausgang: welche Datei wirklich zu hören war
  const datei = join(lauf.ordner, 'g-medien-ton.wav');
  const t = existsSync(datei) ? toene(readFileSync(datei), [440, 660, 880, 1000]) : { gueltig: false, fenster: [] };
  const folge = tonFolge(t.fenster);
  const sek = (f) => folge.filter((x) => x.ton === f).reduce((a, x) => a + x.fenster, 0) * 0.5;
  lauf.messungen.tonfolge = folge;
  lauf.pruefe('J Tonausgang: 1000 Hz des Films, 660 Hz des FLAC, 440 Hz des AVI hörbar', t.gueltig && sek(1000) >= 3 && sek(660) >= 2 && sek(440) >= 2,
    `1000 Hz ${sek(1000)} s, 660 Hz ${sek(660)} s, 440 Hz ${sek(440)} s; Folge ${folge.map((x) => `${x.ton}x${x.fenster}`).join(' ')}`);
}

// ---------- Teil 5: Aktualisierung A/B ----------
// Aktualisierungsmedien (je etwa 97 MB, nur gelesen) dürfen außerhalb der Bau-Distribution liegen, damit deren
// Abbild (Rahmen 55 GB) nicht wächst: TVS_MEDIEN_ORT, z. B. /mnt/e/DevTools/tvsmart-laeufe. Schreibschichten bleiben dort.
const MEDIEN_ORT = process.env.TVS_MEDIEN_ORT || '/opt/tvsmart/laeufe';
export function medium(lauf, art, version, folge) {
  const pfad = `${MEDIEN_ORT}/${lauf.name}/medium-${art}${folge ? `-${folge}` : ''}.img`;
  lauf.messungen.medien_ort = MEDIEN_ORT;
  const aus = wslSkript('update-paket.sh', [wsl(ZIEL.rootfs), pfad, version, art, ...(folge ? [String(folge)] : [])]).trim();
  lauf.notiz(aus);
  return pfad;
}

export async function installiereUeberUi(m) {
  // Die Menütaste öffnet die Einstellungen nur von außerhalb; daher zuerst zur Startseite.
  await zurStartseite(m);
  await oeffneEinstellungen(m);
  await listeAuf(m, 'einstellungen', 4);
  const ab = await oeffneMit(m, 'ret', 'ok', 'aktualisierung');
  const lage = await warteSeit(m, ab, 'update_lage', () => true, 20000);
  await m.taste('ret', 'ok');
  await m.warteAuf('ansicht', (d) => d.name === 'frage');
  await m.taste('right', 'rechts');
  await m.taste('ret', 'ok');
  const s = await m.warteAuf('update_start', () => true, 20000);
  return { lage, s };
}

export async function teilUpdate(lauf, ram) {
  const mGut = medium(lauf, 'gut', '0.8.0-u1');
  const mSumme = medium(lauf, 'pruefsumme', '0.8.0-u2');
  const mOhneUi = medium(lauf, 'ohne-oberflaeche', '0.8.0-kaputt-ui');
  const mOhneInit = medium(lauf, 'ohne-init', '0.8.0-kaputt-init');

  // K: gültiges Update
  const schichtPfadK = lauf.schicht('update');
  const m = new Maschine(lauf, 'h-update', { ram, schicht: schichtPfadK, medium: mGut });
  await lauf.schritt('K gültiges Update', async () => {
    await startWarten(lauf, m, 'K Kaltstart');
    await oeffneEinstellungen(m);
    await m.taste('right', 'rechts');
    await m.warteAuf('einstellung', (d) => d.schluessel === 'sprache' && d.wert === 'en');
    const { lage, s } = await installiereUeberUi(m);
    lauf.pruefe('K Medium erkannt, Update gestartet', lage.medium === 1 && lage.medium_version === '0.8.0-u1' && lage.aktiv === 'A' && s.gestartet === 1, JSON.stringify(lage));
    const t0 = Date.now();
    const phasen = [];
    for (const p of ['pruefen', 'schreiben', 'kontrolle', 'fertig']) {
      const e = await m.warteAuf('update_phase', (d) => d.phase === p || d.phase === 'fehler', 600000);
      phasen.push(e.phase);
      if (e.phase === 'fehler') throw new Error(`Update abgebrochen: ${e.grund}`);
    }
    lauf.messungen.update_dauer_ms = Date.now() - t0;
    await m.foto('k00-update-fertig');
    lauf.pruefe('K Prüfen, Schreiben, Kontrolle, fertig', phasen.join(',') === 'pruefen,schreiben,kontrolle,fertig', `${phasen.join(' -> ')} in ${lauf.messungen.update_dauer_ms} ms`);
    await m.warteAuf('herunterfahren', (d) => d.art === 'neustart', 30000);
    const ab = m.text().length;
    await m.warteText(startzeile('ziel=B probe=B rest=2'), 300000, ab);
    const st = await m.warteAuf('update', (d) => d.ereignis === 'start' && d.slot === 'B', 300000);
    const abB = m.ereignisse().length - 1;
    const be = await m.warteAuf('update', (d) => d.ereignis === 'bestaetigt', 300000);
    const e = await m.warteAuf('einstellungen', () => true, 60000).catch(() => null);
    lauf.pruefe('K kontrollierter Neustart in Partition B, Probestart bestätigt', st.version === '0.8.0-u1' && be.slot === 'B' && be.version === '0.8.0-u1', JSON.stringify({ st, be }));
    const e2 = m.ereignisse().filter((x) => x.name === 'einstellungen').pop()?.daten ?? e;
    lauf.pruefe('K Benutzereinstellungen über das Update erhalten', e2?.quelle === 'datei' && e2.werte.sprache === 'en', JSON.stringify(e2));
    await warteSeit(m, abB, 'bereit', () => true, 300000);
    await warte(1000);
    await m.foto('k01-system-b');
    // Ein weiterer Neustart bleibt auf B
    await zurStartseite(m);
    await startKachel(m, 'neustart');
    await m.taste('ret', 'ok');
    await m.warteAuf('ansicht', (d) => d.name === 'frage');
    await m.taste('right', 'rechts');
    await m.taste('ret', 'ok');
    const ab2 = m.text().length;
    await m.warteText(startzeile('ziel=B probe= '), 300000, ab2);
    const st2 = await m.warteAuf('update', (d) => d.ereignis === 'start', 300000);
    lauf.pruefe('K nach Bestätigung startet B dauerhaft', st2.slot === 'B' && st2.aktiv === 'B' && st2.probe === '', JSON.stringify(st2));
    // Dasselbe Paket noch einmal: gleiche Folgenummer wie das laufende System, also kein Fortschritt
    await m.warteAuf('bereit', () => true, 300000);
    await installiereUeberUi(m);
    const r = await m.warteAuf('update_phase', (d) => d.phase === 'fehler' || d.phase === 'fertig', 600000);
    lauf.pruefe('K gleiches Paket auf dem bestätigten System: als Rückschritt abgewiesen', r.phase === 'fehler' && r.grund === 'update_rueckschritt', JSON.stringify(r));
  });
  await m.beenden();

  // W5: nach dem bestätigten Update wird Partition B beschädigt (Anfang genullt, Kernel nicht mehr lesbar):
  // GRUB muss sofort auf das gültige A wechseln, statt im Menü stehen zu bleiben.
  schicht('schreibe', schichtPfadK, partitionOrt(3) + (ZIEL.kernelVersatz ?? 0), 2 * MIB, 'null');
  const mw = new Maschine(lauf, 'h2-system-b-kaputt', { ram, schicht: schichtPfadK, medium: mGut });
  await lauf.schritt('W5 aktive Partition beschädigt', async () => {
    await mw.start();
    const f = await startfolge(mw, (z) => z.some((x) => x.ziel === 'A'), 600000);
    const st = await mw.warteAuf('update', (d) => d.ereignis === 'start', 300000);
    const r = await mw.warteAuf('update', (d) => d.ereignis === 'rueckfall', 60000);
    await mw.warteAuf('bereit', () => true, 300000);
    const fehlt = startzeile('kernel_fehlt ziel=B').test(mw.text());
    lauf.pruefe(`W5 beschädigte aktive Partition B: ${ZIEL.bootlader} erkennt den fehlenden Kernel und startet sofort das gültige A`,
      fehlt && f.zeilen[0].ziel === 'A' && st.slot === 'A' && st.version === ZIEL.version && r.art === 'fehlstarts',
      `${f.zeilen.map((x) => `${x.ziel}/${x.modus}/${x.zaehler}`).join(' ')}, kernel_fehlt=${fehlt}; ${JSON.stringify(r)}`);
  });  await mw.beenden();

  // L: unterbrochenes Update (Strom weg während des Schreibens), danach erneuter Versuch
  const schichtL = lauf.schicht('update-unterbrochen');
  const ml = new Maschine(lauf, 'i-update-unterbrochen', { ram, schicht: schichtL, medium: mGut });
  await lauf.schritt('L unterbrochenes Update', async () => {
    await startWarten(lauf, ml, 'L Kaltstart');
    await installiereUeberUi(ml);
    await ml.warteAuf('update_phase', (d) => d.phase === 'schreiben', 600000);
    // Sofort hart ausschalten, solange geschrieben wird
    try { await ml.befehl('quit'); } catch { /* getrennt */ }
    await Promise.race([ml.ende, warte(20000)]);
    const phasen = ml.ereignisse().filter((e) => e.name === 'update_phase').map((e) => e.daten.phase);
    lauf.messungen.unterbrechung = phasen;
    lauf.pruefe('L hart ausgeschaltet während der Schreibphase', phasen[phasen.length - 1] === 'schreiben' && !phasen.includes('kontrolle'), phasen.join(' -> '));
  });
  await ml.beenden();
  const ml2 = new Maschine(lauf, 'j-nach-unterbrechung', { ram, schicht: schichtL, medium: mGut });
  await lauf.schritt('L Start nach Unterbrechung', async () => {
    await startWarten(lauf, ml2, 'L Start nach Unterbrechung');
    const st = ml2.ereignisse().find((x) => x.name === 'update' && x.daten?.ereignis === 'start')?.daten;
    lauf.pruefe('L nach Unterbrechung startet das bisherige System A unverändert', startzeile('ziel=A probe= ').test(ml2.text()) && st?.slot === 'A' && st?.version === ZIEL.version,
      JSON.stringify(st));
    await installiereUeberUi(ml2);
    const f = await ml2.warteAuf('update_phase', (d) => d.phase === 'fertig' || d.phase === 'fehler', 900000);
    await ml2.warteAuf('update', (d) => d.ereignis === 'bestaetigt', 600000);
    lauf.pruefe('L erneuter Versuch gelingt vollständig', f.phase === 'fertig');
  });
  await ml2.beenden();

  // M: Prüfsumme falsch
  const mm = new Maschine(lauf, 'k-update-pruefsumme', { ram, schicht: lauf.schicht('update-pruefsumme'), medium: mSumme });
  await lauf.schritt('M beschädigtes Paket', async () => {
    await startWarten(lauf, mm, 'M Kaltstart');
    await installiereUeberUi(mm);
    const f = await mm.warteAuf('update_phase', (d) => d.phase === 'fehler' || d.phase === 'fertig', 600000);
    await warte(1000);
    await mm.foto('m00-pruefsumme');
    await warte(4000);
    lauf.pruefe('M falsche Prüfsumme: abgewiesen, nichts umgeschaltet, kein Neustart', f.phase === 'fehler' && f.grund === 'update_pruefsumme' &&
      !mm.ereignisse().some((e) => e.name === 'herunterfahren'), JSON.stringify(f));
  });
  await mm.beenden();

  // N, O: Update, das nicht startet -> automatischer Rückfall
  for (const [art, med, name, kennung] of [['ohne-oberflaeche', mOhneUi, 'l-update-ohne-oberflaeche', 'N'], ['ohne-init', mOhneInit, 'm-update-ohne-init', 'O']]) {
    const mx = new Maschine(lauf, name, { ram, schicht: lauf.schicht(`update-${art}`), medium: med });
    await lauf.schritt(`${kennung} Update ${art}`, async () => {
      await startWarten(lauf, mx, `${kennung} Kaltstart`);
      await oeffneEinstellungen(mx);
      await mx.taste('right', 'rechts');
      await mx.warteAuf('einstellung', (d) => d.schluessel === 'sprache' && d.wert === 'en');
      await installiereUeberUi(mx);
      const f = await mx.warteAuf('update_phase', (d) => d.phase === 'fertig' || d.phase === 'fehler', 900000);
      if (f.phase !== 'fertig') throw new Error(`Schreiben scheiterte: ${f.grund}`);
      const t0 = Date.now();
      const r = await mx.warteAuf('update', (d) => d.ereignis === 'rueckfall', 1500000);
      const dauer = Date.now() - t0;
      const versuche = (mx.text().match(startzeile('ziel=B probe=B', 'g')) ?? []).length;
      const st = await mx.warteAuf('start', () => true, 300000);
      const e = await mx.warteAuf('einstellungen', () => true, 60000);
      await mx.warteAuf('bereit', () => true, 300000);
      const fehlstarts = mx.ereignisse().filter((x) => x.name === 'update' && x.daten?.ereignis === 'fehlstart').length;
      const panik = (mx.text().match(/Kernel panic/g) ?? []).length;
      lauf.pruefe(`${kennung} gescheitertes Update: drei Probestarts, dann automatisch zurück auf A`,
        versuche === 3 && r.slot === 'A' && r.gescheitert === `0.8.0-kaputt-${art === 'ohne-init' ? 'init' : 'ui'}`,
        `${versuche} Probestarts, ${fehlstarts} Fehlstarts der Überwachung, ${panik} Kernel-Paniken, Rückfall nach ${Math.round(dauer / 1000)} s`);
      lauf.pruefe(`${kennung} Einstellungen nach dem Rückfall erhalten`, e.quelle === 'datei' && e.werte.sprache === 'en', JSON.stringify(e));
      await oeffneEinstellungen(mx);
      await listeAuf(mx, 'einstellungen', 4);
      const abU = await oeffneMit(mx, 'ret', 'ok', 'aktualisierung');
      const lage = await warteSeit(mx, abU, 'update_lage', () => true, 20000);
      await warte(800);
      await mx.foto(`${kennung.toLowerCase()}00-rueckfall`);
      lauf.pruefe(`${kennung} Oberfläche zeigt den Rückfall`, lage.rueckfall === 1 && lage.aktiv === 'A' && st.modus === 'normal', JSON.stringify(lage));
    });
    await mx.beenden();
  }
}

// ---------- Teil 6: Wiederherstellung, Absturz, ohne Datenpartition ----------
export async function teilFehler(lauf, ram) {
  const m = new Maschine(lauf, 'n-wiederherstellung', { ram, schicht: lauf.schicht('wiederherstellung') });
  await lauf.schritt('P Wiederherstellung', async () => {
    await startWarten(lauf, m, 'P Vorbereitung');
    await oeffneEinstellungen(m);
    await m.taste('right', 'rechts');
    await m.warteAuf('einstellung', (d) => d.schluessel === 'sprache' && d.bestaendig === 1);
    await m.befehl('system_reset');
    const ab = m.text().length;
    await m.warteText(/TV-SMARTTV Wiederherstellung/, 60000, ab);
    await m.sende('down');
    await m.sende('ret');
    const s = await m.warteAuf('start', (d) => d.modus === 'wiederherstellung', 300000);
    await m.warteAuf('ansicht', (d) => d.name === 'wiederherstellung', 300000);
    lauf.pruefe('P Wiederherstellungsmodus über GRUB erreichbar', Boolean(s));
    await m.taste('ret', 'ok');
    await m.warteAuf('ansicht', (d) => d.name === 'frage');
    await m.taste('right', 'rechts');
    await m.taste('ret', 'ok');
    const z = await m.warteAuf('zurueckgesetzt', () => true);
    lauf.pruefe('P Einstellungen und Sicherung zurückgesetzt', z.ok === 1);
  });
  await m.beenden();

  const ma = new Maschine(lauf, 'o-absturz', { ram, schicht: lauf.schicht('absturz'), eingriff: 'absturz-einmal' });
  await lauf.schritt('Q Absturz', async () => {
    await ma.start();
    await ma.warteAuf('testeingriff', (d) => d.art === 'absturz-einmal', 300000);
    const aus = await ma.warteAuf('ausstieg', () => true, 30000);
    await ma.warteAuf('bereit', () => true, 120000);
    lauf.pruefe('Q Absturz protokolliert, Oberfläche startet neu', aus.code !== 0);
  });
  await ma.beenden();

  const md = new Maschine(lauf, 'p-ohne-daten', { ram, schicht: lauf.schicht('ohne-daten', datenOffset(ZIEL.abbild, 4)) });
  await lauf.schritt('R ohne Datenpartition', async () => {
    await md.start();
    const f = await md.warteAuf('fehler', (d) => d.modul === 'speicher', 300000);
    const e = await md.warteAuf('einstellungen', () => true, 300000);
    await md.warteAuf('bereit', () => true, 120000);
    await md.foto('r00-ohne-daten');
    lauf.pruefe('R ohne Datenpartition: Fehler gemeldet, flüchtiger Betrieb mit Vorgaben', Boolean(f) && e.bestaendig === 0 && e.quelle === 'vorgabe', f.text);
  });
  await md.beenden();
}

// ---------- Phase 3: Hilfen ----------
// GRUB bricht Zeilen nach 80 Zeichen um: zwischen den Feldern beliebiger Leerraum, auch Zeilenwechsel.
const grubZeile = () => new RegExp(`${ZIEL.marke}\\s+ziel=(\\w*)\\s+probe=(\\w*)\\s+rest=(\\w*)\\s+modus=(\\w+)\\s+zaehler=(\\w*)\\s+wache=(\\w*)\\s+steuer=(\\w+)(?:\\s+folge=(\\d+)\\s+min=(\\d+))?`, 'g');
export function grubZeilen(m) {
  return [...m.text().matchAll(grubZeile())].map((x) => ({ ziel: x[1], probe: x[2], rest: x[3], modus: x[4], zaehler: x[5], wache: x[6], steuer: x[7], folge: x[8], min: x[9] }));
}
export function schicht(...args) { return wslSkript('schicht.sh', args.map(String)).trim(); }
export const MIB = 1048576;
export function partitionOrt(nr) { return datenOffset(ZIEL.abbild, nr); }

// Wartet, bis die Startfolge (GRUB-Zeilen) eine Bedingung erfüllt; protokolliert Zeitpunkte jeder neuen Zeile.
export async function startfolge(m, bedingung, ms) {
  const bis = Date.now() + ms;
  const zeiten = [];
  for (;;) {
    const z = grubZeilen(m);
    while (zeiten.length < z.length) zeiten.push(Date.now() - m.t0);
    if (bedingung(z)) return { zeilen: z, zeiten };
    if (Date.now() > bis) throw new Error(`Startfolge nicht erreicht: ${z.map((x) => `${x.ziel}/${x.modus}/${x.zaehler}`).join(' ')}`);
    if (m.code !== undefined) throw new Error('QEMU beendet');
    await warte(500);
  }
}

// ---------- Teil 7: Sicherheit der Aktualisierung ----------
export async function teilSicherheit(lauf, ram) {
  const B_ORT = partitionOrt(3), B_LAENGE = 96 * MIB;
  const faelle = [
    ['unsigniert', 'update_unsigniert', 'Paket ohne Signatur (altes Format)'],
    ['manipuliert', 'update_signatur', 'Manifest nach dem Signieren verändert'],
    ['fremd', 'update_schluessel', 'mit nicht zugelassenem Schlüssel signiert'],
    ['fremd-tarnung', 'update_signatur', 'fremder Schlüssel unter der Kennung des zugelassenen'],
    ['rueckschritt', 'update_rueckschritt', 'gültig signiert, aber ältere Folgenummer'],
    ['anderes-geraet', 'update_geraet', 'gültig signiert für ein anderes Gerät'],
  ];
  for (const [art, grund, text] of faelle) {
    const med = medium(lauf, art, `0.8.0-${art}`);
    const name = `s-${art}`;
    const pfad = lauf.schicht(name);
    const m = new Maschine(lauf, name, { ram, schicht: pfad, medium: med });
    await lauf.schritt(`S ${art}`, async () => {
      await startWarten(lauf, m, `S ${art} Kaltstart`);
      const { lage } = await installiereUeberUi(m);
      const f = await m.warteAuf('update_phase', (d) => d.phase === 'fehler' || d.phase === 'fertig', 600000);
      await warte(800);
      await m.foto(`s0-${art}`);
      await warte(3000);
      lauf.pruefe(`S ${text}: abgewiesen (${grund}), kein Neustart`, f.phase === 'fehler' && f.grund === grund && !m.ereignisse().some((e) => e.name === 'herunterfahren'),
        `Medium ${lage.medium_version}`);
    });
    await m.beenden();
    const v = schicht('gleich', pfad, B_ORT, B_LAENGE);
    lauf.pruefe(`S ${art}: Partition B bytegleich zum Abbild (nichts geschrieben)`, v.startsWith('gleich '), v);
  }

  // Beschädigte Bootsteuerung: zuerst die Hauptdatei, dann beide Dateien
  // GRUB: Dateien im ext4 der Steuerpartition; U-Boot: rohe Steuerpartition, Kopien ab Byte 0 und 32768.
  const orte = ZIEL.steuerung === 'grubenv'
    ? Object.fromEntries(schicht('steuerorte', wsl(ZIEL.abbild), partitionOrt(1)).split('\n').map((z) => z.trim().split(' ')).map(([k, v]) => [k, Number(v)]))
    : { grubenv: partitionOrt(1), 'grubenv.b': partitionOrt(1) + 32768 };
  lauf.notiz(`Bootsteuerung im Abbild: Hauptkopie bei ${orte.grubenv}, Sicherung bei ${orte['grubenv.b']}`);
  for (const [fall, ziele, steuer] of [['haupt', ['grubenv'], 'sicherung'], ['beide', ['grubenv', 'grubenv.b'], 'keine']]) {
    const pfad = lauf.schicht(`steuerung-${fall}`);
    for (const z of ziele) schicht('schreibe', pfad, orte[z], 1024, 'muster');
    const m = new Maschine(lauf, `t-steuerung-${fall}`, { ram, schicht: pfad });
    await lauf.schritt(`T Bootsteuerung ${fall}`, async () => {
      await startWarten(lauf, m, `T ${fall} beschädigt`);
      const g = grubZeilen(m)[0];
      const r = await warteSeit(m, 0, 'update', (d) => d.ereignis === 'steuerung_repariert', 60000);
      lauf.pruefe(`T ${fall === 'haupt' ? 'Hauptdatei' : 'Haupt- und Sicherungsdatei'} beschädigt: ${ZIEL.bootlader} startet A normal (steuer=${steuer})`,
        g?.steuer === steuer && g.ziel === 'A' && g.modus === 'normal', JSON.stringify(g));
      // GRUB schreibt eine beschädigte Datei nicht neu, das tut das System. U-Boot schreibt beide Kopien schon vor dem Start
      // selbst neu; das System findet dann eine gültige Hauptkopie und meldet, was der Bootlader vorfand (Feld grub).
      const repariert = ZIEL.steuerung === 'grubenv' ? r.quelle === steuer : r.grub === steuer && r.quelle === 'haupt';
      lauf.pruefe(`T ${fall}: Bootsteuerung repariert (${ZIEL.steuerung === 'grubenv' ? 'durch das System' : 'durch U-Boot vor dem Start, vom System gemeldet'})`, repariert, JSON.stringify(r));
      await m.befehl('system_reset');
      const n = await startfolge(m, (z) => z.length >= 2, 300000);
      await m.warteAuf('bereit', () => true, 300000);
      lauf.pruefe(`T ${fall}: nächster Start liest wieder die Hauptdatei`, n.zeilen[1].steuer === 'haupt' && n.zeilen[1].ziel === 'A', JSON.stringify(n.zeilen[1]));
    });
    await m.beenden();
  }
}

// ---------- Teil 8: System-Watchdog ----------
async function wacheSchleife(lauf, m, kennung, grund, bezeichnung) {
  await m.start();
  const w = await m.warteAuf('wache', (d) => d.ereignis === 'start', 300000);
  lauf.pruefe(`${kennung} Watchdog aktiv (${w.treiber}, ${w.zeit_s} s)`, w.zeit_gesetzt === 1 && w.zeit_s === 20, JSON.stringify(w));
  // Bis zur Wiederherstellung: höchstens drei normale Starts
  const f = await startfolge(m, (z) => z.some((x) => x.modus === 'wiederherstellung'), 1500000);
  const normale = f.zeilen.filter((x) => x.modus === 'normal');
  const ausl = m.ereignisse().filter((e) => e.name === 'wache' && e.daten?.ereignis === 'ausloesung').map((e) => e.daten);
  const wirkungslos = m.ereignisse().some((e) => e.name === 'wache' && e.daten?.ereignis === 'wirkungslos');
  // Zeit von der Auslösung bis zum nächsten Start: Hardware-Watchdog (20 s) plus Neustart
  const abstand = [];
  for (let i = 1; i < f.zeiten.length; i++) abstand.push(Math.round((f.zeiten[i] - f.zeiten[i - 1]) / 1000));
  lauf.messungen[`wache_${kennung}`] = { zeilen: f.zeilen, abstand_s: abstand, ausloesungen: ausl };
  lauf.pruefe(`${kennung} ${bezeichnung}: je Start eine Auslösung (${grund}), Rücksetzen durch die Hardware`,
    normale.length === 3 && ausl.length === 3 && ausl.every((a) => a.grund === grund) && !wirkungslos,
    `${normale.length} normale Starts (Zähler ${normale.map((x) => x.zaehler).join(',')}), Abstände ${abstand.join(', ')} s`);
  const ws = await m.warteAuf('update', (d) => d.ereignis === 'wiederherstellung', 300000);
  const aus = await m.warteAuf('wache', (d) => d.ereignis === 'aus', 60000);
  const st = await m.warteAuf('start', (d) => d.modus === 'wiederherstellung', 300000);
  await m.warteAuf('bereit', () => true, 300000);
  await m.foto(`${kennung.toLowerCase()}-wiederherstellung`);
  lauf.pruefe(`${kennung} nach drei Fehlstarts: Wiederherstellung ohne Watchdog, bedienbar`, Boolean(ws && aus && st), JSON.stringify(ws));
  const g = await m.warteAuf('update', (d) => d.ereignis === 'gesund' && d.art === 'lang', 120000).catch(() => null);
  const anzahl = grubZeilen(m).length;
  await warte(90000);
  lauf.pruefe(`${kennung} keine Endlosschleife: 90 s nach der Wiederherstellung kein weiterer Start`, grubZeilen(m).length === anzahl && m.code === undefined,
    `${anzahl} Starts insgesamt; Zähler zurückgesetzt: ${g ? 'ja' : 'nein'}`);
}

export async function teilWache(lauf, ram) {
  for (const [eingriff, kennung, grund, text] of [
    ['einfrieren', 'W1', 'eingefroren', 'Oberfläche friert nach dem Start ein'],
    ['ui-startet-nicht', 'W2', 'kein_bereit', 'Oberfläche startet nicht'],
    ['kein-bereit', 'W3', 'kein_bereit', 'Startbestätigung bleibt aus'],
  ]) {
    const m = new Maschine(lauf, `w-${eingriff}`, { ram, schicht: lauf.schicht(`wache-${eingriff}`), eingriff });
    await lauf.schritt(`${kennung} ${text}`, () => wacheSchleife(lauf, m, kennung, grund, text));
    await m.beenden();
  }

  // W4: Systempartition A beschädigt, B leer: kein startfähiges System. GRUB bleibt stehen (keine Schleife).
  const pfad = lauf.schicht('wache-system-a-kaputt');
  schicht('schreibe', pfad, partitionOrt(2) + (ZIEL.kernelVersatz ?? 0), 2 * MIB, 'null');
  // Ab S3 (U-Boot) startet ohne System die Wiederherstellung; W4 prüft weiter den Fall ohne jedes startfähige
  // System, also auch ohne gültige Wiederherstellung (deren Start prüft der Teil "installation").
  if (ZIEL.wiederherstellung) schicht('schreibe', pfad, partitionOrt(ZIEL.wiederherstellung.partition) + ZIEL.wiederherstellung.fitVersatz, 2 * MIB, 'null');
  const m = new Maschine(lauf, 'w-system-a-kaputt', { ram, schicht: pfad });
  await lauf.schritt('W4 Systempartition beschädigt, keine gültige zweite', async () => {
    await m.start();
    await m.warteText(startzeile('kein_system'), 300000);
    // Gezählt wird je Startdurchgang die Meldung kernel_fehlt, die vor kein_system steht. Bis abnahme-p4-03 wurde
    // die Zusammenfassungszeile "ziel=" gezählt. GRUB schreibt sie im selben Durchgang erst nach kein_system
    // (grub.cfg), so dass der Zähler je nach Lesezeitpunkt 0 oder 1 ergab (Wettlauf im Prüfverfahren, W4-FAIL in
    // abnahme-p4-03 ohne neuen Start). Ein neuer Durchgang erzeugt eine weitere kernel_fehlt-Meldung.
    // GRUB macht genau einen Versuch, U-Boot höchstens drei (tvs_versuch).
    const fehlt = () => (m.text().match(startzeile('kernel_fehlt ', 'g')) ?? []).length;
    const linux = () => /Linux version|TVS:start /.test(m.text());
    const vorher = fehlt();
    await warte(90000);
    const nachher = fehlt();
    const hoechstens = ZIEL.bootlader === 'GRUB' ? 1 : 3;
    lauf.pruefe(`W4 ohne startfähiges System: ${ZIEL.bootlader} meldet kein_system und startet nichts automatisch (keine Endlosschleife)`,
      startzeile('kernel_fehlt ziel=A').test(m.text()) && vorher >= 1 && vorher <= hoechstens && nachher === vorher && !linux() && m.code === undefined,
      `kernel_fehlt ${vorher} vor, ${nachher} nach 90 s; Linux gestartet: ${linux() ? 'ja' : 'nein'}`);
  });  await m.beenden();

  // W6 (Regressionstest Restfenster): Startmessung der Darstellung absichtlich langsam (Testeingriff messung-langsam,
  // je Messbild 1,5 s, je Stufe 12 s, also länger als die Pulsfrist von 10 s). Die Oberfläche läuft und ist nicht
  // blockiert; sie darf nicht als eingefroren gelten. Die Verzögerung ist fest vorgegeben, nicht vom Wirt abhängig.
  // Gegenprobe (Frist greift weiter): W1 friert die Oberfläche nach dem Start ein und muss auslösen.
  const m6 = new Maschine(lauf, 'w-messung-langsam', { ram, schicht: lauf.schicht('wache-messung-langsam'), eingriff: 'messung-langsam' });
  await lauf.schritt('W6 langsame Startmessung', async () => {
    const { bereit } = await startWarten(lauf, m6, 'W6 Kaltstart');
    const mess = await m6.warteAuf('mess', () => true, 180000);
    const gesund = await m6.warteAuf('wache', (d) => d.ereignis === 'gesund', 180000).catch(() => null);
    const ev = m6.ereignisse();
    const langsam = ev.filter((e) => e.name === 'testeingriff' && e.daten?.art === 'messung-langsam').length;
    const ausloesung = ev.filter((e) => e.name === 'wache' && e.daten?.ereignis === 'ausloesung');
    const starts = ev.filter((e) => e.name === 'update' && e.daten?.ereignis === 'start').length;
    const dauer = mess.uptime_ms - bereit.uptime_ms;
    lauf.pruefe('W6 Startmessung länger als die Pulsfrist (Oberfläche läuft): keine Auslösung, kein Neustart, gesunder Betrieb gemeldet',
      langsam >= 1 && dauer > 10000 && ausloesung.length === 0 && starts === 1 && Boolean(gesund),
      `Messung bis zur Hauptschleife ${dauer} ms, Stufen gemessen ${langsam}, Auslösungen ${ausloesung.map((a) => a.daten.grund).join(',') || 'keine'}, Systemstarts ${starts}, gesund ${gesund ? gesund.art : 'nein'}`);
  });
  await m6.beenden();
}

// ---------- Teil 9: Last, Medien parallel zur Bedienung, Neuzeichnungen, Langzeit ----------
export async function teilLast(lauf, ram, minuten) {
  // L1: Leerlauf ohne Neuzeichnungen, Medien parallel zur Bedienung
  const m = new Maschine(lauf, 'x-parallel', { ram, schicht: lauf.schicht('parallel') });
  await lauf.schritt('X Leerlauf und Medien parallel', async () => {
    await startWarten(lauf, m, 'X Kaltstart');
    await zurStartseite(m);
    // Das Ereignis mess fasst die letzten 10 s zusammen: erst das zweite nach Beginn des Leerlaufs liegt ganz darin.
    const ab = m.ereignisse().length;
    await warte(21000);
    const leer = m.ereignisse().slice(ab).filter((e) => e.name === 'mess').map((e) => e.daten);
    const l = leer[leer.length - 1];
    lauf.messungen.leerlauf = leer;
    lauf.pruefe('X Leerlauf auf der Startseite: keine unnötigen Neuzeichnungen', l && l.bilder === 0, JSON.stringify(l));
    // Aktualisierungsansicht: Takt alle 500 ms, Texte ändern sich nicht
    await oeffneEinstellungen(m);
    await listeAuf(m, 'einstellungen', 4);
    await oeffneMit(m, 'ret', 'ok', 'aktualisierung');
    const ab2 = m.ereignisse().length;
    await warte(21000);
    const mu = m.ereignisse().slice(ab2).filter((e) => e.name === 'mess').map((e) => e.daten).pop();
    lauf.pruefe('X Aktualisierungsansicht im Leerlauf: Takt zeichnet nichts neu', mu && mu.bilder <= 1, JSON.stringify(mu));
    // Film und gleichzeitig Bedienung (Springen vor und zurück)
    const liste = await oeffneMediathek(m);
    await spiele(m, liste, 'film-mpeg4-aac.mp4');
    await m.warteAuf('wiedergabe_mess', (d) => d.bilder > 10, 60000);
    const vor = await m.warteAuf('wiedergabe_mess', () => true, 10000);
    const lat = [];
    for (let i = 0; i < 8; i++) {
      // Erst zurück, dann vor: die Position bleibt zwischen 0 und gut 10 s, der Film endet nicht vorzeitig.
      lat.push(await latenzTaste(m, i % 2 ? 'right' : 'left', i % 2 ? 'rechts' : 'links'));
      await warte(600);
    }
    const nach = await m.warteAuf('wiedergabe_mess', () => true, 10000);
    const bilder = nach.bilder - vor.bilder, verworfen = nach.verworfen - vor.verworfen;
    lauf.messungen.parallel = { latenz: lat, vor, nach };
    const neustart = m.ereignisse().some((e) => e.name === 'wiedergabe' && e.daten?.ereignis === 'beendet');
    lauf.pruefe('X Film läuft während der Bedienung weiter (Bilder, Ton, ohne Neustart der Wiedergabe, kein Absturz)', bilder > 20 && nach.ton_rahmen > vor.ton_rahmen && !neustart && !m.ereignisse().some((e) => e.name === 'ausstieg'),
      `${bilder} Bilder, ${verworfen} verworfen, Ton ${nach.ton_rahmen - vor.ton_rahmen} Rahmen, CPU ${nach.cpu_prozent} %`);
    lauf.notiz(`X Taste bis Bild während der Wiedergabe: p95 ${p95(lat.map((x) => x.ms))} ms (Eingang p95 ${p95(lat.map((x) => x.eingang_ms))} ms, Bildaufbau p95 ${p95(lat.map((x) => x.bild_ms))} ms)`);
    await m.taste('esc', 'zurueck');
  });
  await m.beenden();
  const ton = join(lauf.ordner, 'x-parallel-ton.wav');
  const tf = existsSync(ton) ? tonFolge(toene(readFileSync(ton), [440, 660, 880, 1000]).fenster) : [];
  const t1000 = tf.filter((x) => x.ton === 1000).reduce((a, x) => a + x.fenster, 0) * 0.5;
  lauf.pruefe('X Ton des Films am Ausgang während der Bedienung', t1000 >= 5, `1000 Hz ${t1000} s; Folge ${tf.map((x) => `${x.ton}x${x.fenster}`).join(' ')}`);

  // L2: automatische Stufenwahl unter gemessener Last (zwei Rechenfäden im Gast)
  const ml = new Maschine(lauf, 'y-last', { ram, schicht: lauf.schicht('last'), eingriff: 'last' });
  await lauf.schritt('Y Stufenwahl unter Last', async () => {
    const host = await rechnerlast();
    const k = await startWarten(lauf, ml, 'Y Kaltstart unter Last');
    const mess = ml.ereignisse().filter((e) => e.name === 'darstellung_mess').map((e) => e.daten);
    await zurStartseite(ml);
    await startKachel(ml, 'medien');
    const vorher = ml.ereignisse().length;
    for (let r = 0; r < 6; r++) {
      await latenzTaste(ml, 'right', 'rechts');
      await latenzTaste(ml, 'left', 'links');
      await wechselTaste(ml, 'ret', 'ok', 'medien');
      await wechselTaste(ml, 'esc', 'zurueck', 'start');
    }
    await warte(11000);
    const neu = ml.ereignisse().slice(vorher);
    const g = neu.filter((e) => e.name === 'mess').map((e) => e.daten).pop();
    const rueck = neu.filter((e) => e.name === 'darstellung' && e.daten?.quelle === 'rueckfall').map((e) => e.daten);
    const ohne = lauf.messungen.startmessung?.length ? lauf.messungen.startmessung : null;
    const endstufe = ml.ereignisse().filter((e) => e.name === 'darstellung').pop()?.daten;
    lauf.messungen.last = { startmessung: mess, gewaehlt: k.darstellung, rueckfaelle: rueck, gast: g, rechner: host, endstufe };
    lauf.pruefe('Y Last im Gast gemessen (beide vCPU belegt)', g && g.gast_cpu_prozent >= 90, `Gast-CPU ${g?.gast_cpu_prozent} %, loadavg ${g?.last1}`);
    lauf.pruefe('Y unter Last: Wahl und Rückfall nur nach gemessener Überschreitung, flach bleibt Rückfallebene',
      mess.every((x) => x.stufe <= k.darstellung.stufe || !x.ok) && rueck.every((x) => x.p95_ms >= GRENZE_MS) && endstufe.stufe >= 0,
      `Start gewählt ${k.darstellung.name} (${mess.map((x) => `${x.name} ${x.p95_ms} ms`).join(', ')}), ${rueck.length} Rückfälle (${rueck.map((x) => `${x.name} nach ${x.p95_ms} ms`).join(', ')}), Endstufe ${endstufe?.name}` +
      (ohne ? `; ohne Last: ${ohne.map((x) => `${x.name} ${x.p95_ms} ms`).join(', ')}` : ''));
  });
  await ml.beenden();

  // L3: Langzeit: wiederholt Bedienung und Wiedergabe, Speicher über die Zeit
  const md = new Maschine(lauf, 'z-dauer', { ram, schicht: lauf.schicht('dauer') });
  await lauf.schritt('Z Langzeit', async () => {
    await startWarten(lauf, md, 'Z Kaltstart');
    const bis = Date.now() + minuten * 60000;
    let runden = 0;
    while (Date.now() < bis) {
      const liste = await oeffneMediathek(md);
      await spiele(md, liste, runden % 2 ? 'musik-flac.flac' : 'film-mpeg4-aac.mp4');
      await md.warteAuf('wiedergabe_mess', (d) => d.position_ms > 4000, 60000);
      await md.taste('esc', 'zurueck');
      await zurStartseite(md);
      for (const [q, f] of [['right', 'rechts'], ['down', 'runter'], ['left', 'links'], ['up', 'hoch']]) await latenzTaste(md, q, f);
      runden++;
    }
    await warte(11000);
    const mess = md.ereignisse().filter((e) => e.name === 'mess').map((e) => e.daten);
    const rss = mess.map((x) => x.rss_kb);
    const nachEinlauf = mess.filter((x) => x.uptime_ms > (mess[0]?.uptime_ms ?? 0) + 120000);
    const r0 = nachEinlauf[0]?.rss_kb ?? rss[0], r1 = rss[rss.length - 1];
    lauf.messungen.langzeit = { minuten, runden, rss_kb: rss, frei_kb: mess.map((x) => x.mem_avail_kb) };
    lauf.pruefe(`Z ${minuten} min Bedienung und Wiedergabe: kein Absturz, kein Speicherzuwachs über 2 MB nach dem Einlauf`,
      runden >= 3 && !md.ereignisse().some((e) => e.name === 'ausstieg') && !/Oops|segfault/.test(md.text()) && r1 - r0 < 2048,
      `${runden} Runden, RSS ${rss[0]} -> ${r0} (nach 2 min) -> ${r1} kB, MemAvailable ${mess[0]?.mem_avail_kb} -> ${mess[mess.length - 1]?.mem_avail_kb} kB`);
  });
  await md.beenden();
}

// ---------- Teil 10 (Phase 4): gezielte Untersuchung des Hängers beim Öffnen von Medien ----------
// Fund aus abnahme-03: Die Oberfläche stand 10,1 s, beginnend mit OK auf einen Film (Watchdog "eingefroren"); das
// Ereignis "wiedergabe start" kam erst danach. Hypothese: Das Öffnen (FFmpeg, Formatprobe mit Probedekodierung) lief
// synchron in der Hauptschleife und dauerte unter knapper Rechenzeit so lange. Der Stillstandsmelder (stillstand.c)
// hält jeden Stillstand der Hauptschleife ab 1 s mit Ort, Tätigkeit, Fadenzuständen, CPU-, E/A- und Druckwerten fest.
// Grenzen (Watchdog, Stillstandsschwelle) bleiben unverändert.
export async function teilHaenger(lauf, ram) {
  const DATEI = 'film-mpeg4-aac.mp4';
  const stillstaende = (m, ab = 0) => m.ereignisse().slice(ab).filter((e) => e.name === 'stillstand' || e.name === 'stillstand_laeuft').map((e) => e.daten).filter(Boolean);
  const oeffnungen = async (m, liste, n) => {
    const r = [];
    for (let i = 0; i < n; i++) {
      const ab = m.ereignisse().length;
      await listeAuf(m, 'mediathek', liste.dateien.indexOf(DATEI));
      await m.taste('ret', 'ok');
      const o = await warteSeit(m, ab, 'medien_oeffnen', (d) => d.datei === DATEI, 180000);
      await warteSeit(m, ab, 'wiedergabe', (d) => d.ereignis === 'start' || d.ereignis === 'fehler', 60000);
      await m.warteAuf('wiedergabe_mess', (d) => d.position_ms > 2000, 120000).catch(() => null);
      await m.taste('esc', 'zurueck');
      await warteSeit(m, ab, 'ansicht', (d) => d.name === 'mediathek', 60000);
      r.push({ ...o, stillstaende: stillstaende(m, ab) });
    }
    return r;
  };
  const kurz = (s) => ({ dauer_ms: s.dauer_ms, ort: s.ort, taetigkeit: s.taetigkeit, luecke: s.waechter_luecke_ms, haupt: s.haupt, io: s.cpu_ms?.io_warten, leer: s.cpu_ms?.leerlauf });
  const ergebnisse = {};

  // H1/H2: dieselbe Rechenlast (zwei Rechenfäden auf beiden vCPU), einmal synchron (alter Weg), einmal im eigenen Faden.
  for (const [kennung, eingriff, art] of [['H1', 'last,oeffnen-synchron', 'synchron (bisher)'], ['H2', 'last', 'im eigenen Faden (neu)']]) {
    const m = new Maschine(lauf, `${kennung.toLowerCase()}-oeffnen-${eingriff.includes('synchron') ? 'synchron' : 'faden'}`, { ram, schicht: lauf.schicht(`haenger-${kennung}`), eingriff });
    await lauf.schritt(`${kennung} Öffnen unter Last, ${art}`, async () => {
      await startWarten(lauf, m, `${kennung} Kaltstart`);
      const liste = await oeffneMediathek(m);
      const r = await oeffnungen(m, liste, 4);
      ergebnisse[kennung] = r.map((x) => ({ ms: x.ms, cpu_ms: x.cpu_ms, info_ms: x.info_ms, synchron: x.synchron, stillstaende: x.stillstaende.map(kurz) }));
      const beimOeffnen = r.flatMap((x) => x.stillstaende).filter((s) => /^medien_oeffnen/.test(s.taetigkeit ?? ''));
      const groesster = Math.max(0, ...r.flatMap((x) => x.stillstaende).map((s) => s.dauer_ms));
      lauf.messungen[`haenger_${kennung}`] = ergebnisse[kennung];
      const text = `Öffnen ${r.map((x) => x.ms).join('/')} ms (Probe ${r.map((x) => x.info_ms).join('/')} ms); Stillstände beim Öffnen ${beimOeffnen.map((s) => s.dauer_ms).join('/') || 'keine'}; größter Stillstand ${groesster} ms`;
      if (kennung === 'H1') {
        // Bis abnahme-p4-02 war die Hypothese selbst eine PASS/FAIL-Prüfung. Eine nicht bestätigte Hypothese ist aber
        // ein widerlegter Erklärungsversuch, kein Produktfehler (der Produktweg ist H2). Bewertet werden deshalb
        // getrennt: das Produktverhalten auf dem Vergleichsweg (pruefe) und die Diagnosehypothese (hypothese).
        const ev = m.ereignisse();
        const ausloesungen = ev.filter((e) => e.name === 'wache' && e.daten?.ereignis === 'ausloesung').length;
        const starts = ev.filter((e) => e.name === 'update' && e.daten?.ereignis === 'start').length;
        lauf.pruefe('H1 synchrones Öffnen unter Last (Vergleichsweg): jeder Film startet, keine Watchdog-Auslösung, kein Neustart, kein Absturz',
          r.every((x) => x.synchron === 1 && x.ok === 1) && ausloesungen === 0 && starts <= 1 && !/Oops|segfault/.test(m.text()),
          `${text}; Watchdog-Auslösungen ${ausloesungen}; Systemstarts ${starts}`);
        lauf.hypothese('H1 synchrones Öffnen blockiert die Hauptschleife ≥ 1 s (vermutete Ursache des 10-s-Hängers aus abnahme-03)',
          beimOeffnen.length >= 1, text);
      } else {
        lauf.pruefe('H2 Öffnen im eigenen Faden unter gleicher Last: kein Stillstand ≥ 1 s beim Öffnen, Film startet',
          r.every((x) => x.synchron === 0 && x.ok === 1) && beimOeffnen.length === 0, text);
      }
    });
    await m.beenden();
  }

  // H3: Schreiblast mit fsync auf der Datenpartition, Wiedergabe mit Suchen; wo wartet die Hauptschleife?
  const m3 = new Maschine(lauf, 'h3-io-last', { ram, schicht: lauf.schicht('haenger-H3'), eingriff: 'io-last' });
  await lauf.schritt('H3 Wiedergabe unter E/A-Last', async () => {
    await startWarten(lauf, m3, 'H3 Kaltstart');
    await m3.warteAuf('testeingriff', (d) => d.art === 'io-last', 60000).catch(() => null);
    const liste = await oeffneMediathek(m3);
    const ab = m3.ereignisse().length;
    const s = await spiele(m3, liste, DATEI);
    for (const [q, f] of [['right', 'rechts'], ['left', 'links'], ['right', 'rechts']]) { await warte(3000); await m3.taste(q, f); }
    const mess = await m3.warteAuf('wiedergabe_mess', (d) => d.position_ms > 8000, 180000).catch(() => null);
    await m3.taste('esc', 'zurueck');
    await warte(5000);
    const st = stillstaende(m3, ab);
    ergebnisse.H3 = st.map(kurz);
    lauf.messungen.haenger_H3 = { stillstaende: ergebnisse.H3, film: mess };
    lauf.pruefe('H3 unter Schreiblast mit fsync: Film läuft, jeder Stillstand ≥ 1 s ist mit Ort und Wartestelle protokolliert',
      s.ereignis === 'start' && Boolean(mess) && st.every((x) => x.ort && x.haupt?.zustand),
      st.length ? st.map((x) => `${x.dauer_ms} ms in ${x.ort}/${x.taetigkeit} (Hauptfaden ${x.haupt?.zustand} ${x.haupt?.wchan}, E/A-Warten ${x.cpu_ms?.io_warten} ms)`).join('; ') : 'kein Stillstand ≥ 1 s');
  });
  await m3.beenden();

  // H4: Wechsel der Glasstufe während der Wiedergabe: Film läuft weiter, Position bleibt.
  const m4 = new Maschine(lauf, 'h4-stufe-im-spieler', { ram, schicht: lauf.schicht('haenger-H4'), eingriff: 'stufe-im-spieler' });
  await lauf.schritt('H4 Stufenwechsel während der Wiedergabe', async () => {
    await startWarten(lauf, m4, 'H4 Kaltstart');
    const liste = await oeffneMediathek(m4);
    const ab = m4.ereignisse().length;
    await spiele(m4, liste, DATEI);
    const t = await m4.warteAuf('testeingriff', (d) => d.art === 'stufe-im-spieler', 120000);
    const d = await m4.warteAuf('darstellung', (x) => x.quelle === 'testeingriff', 30000);
    const nach = await m4.warteAuf('wiedergabe_mess', (x) => x.position_ms > t.position_ms + 3000, 120000);
    const ev = m4.ereignisse().slice(ab);
    const neustarts = ev.filter((e) => e.name === 'wiedergabe' && ['start', 'beendet'].includes(e.daten?.ereignis)).length;
    const pos = ev.filter((e) => e.name === 'wiedergabe_mess').map((e) => e.daten.position_ms);
    const monoton = pos.every((p, i) => i === 0 || p >= pos[i - 1] - 100);
    lauf.messungen.haenger_H4 = { wechsel: t, darstellung: d, positionen: pos };
    lauf.pruefe('H4 Glasstufe während der Wiedergabe gewechselt: kein Neuaufbau, kein Neustart des Films, Position läuft weiter',
      d.neubau === 0 && d.stufe !== t.stufe && neustarts === 1 && monoton && nach.position_ms > t.position_ms,
      `Stufe ${t.stufe} -> ${d.stufe} bei ${t.position_ms} ms, danach ${nach.position_ms} ms; Start/Ende-Ereignisse ${neustarts}; Positionen ${pos.join(',')}`);
    await m4.taste('esc', 'zurueck');
  });
  await m4.beenden();
  lauf.messungen.haenger = ergebnisse;
}

async function hauptprogramm() {
  const { values } = parseArgs({ options: { lauf: { type: 'string' }, ram: { type: 'string', default: '512' }, nur: { type: 'string' }, minuten: { type: 'string', default: '10' },
    version: { type: 'string', default: VERSION } } });
  // --version: Abbilder aus dist/os/VERSION (Vorgabe 0.8.0, damit die Abnahme von 0.8.0 unverändert bleibt; 0.9.0 ab Release 0.9.0-beta.1)
  if (!/^\d+\.\d+\.\d+$/.test(values.version)) throw new Error(`unzulässige Version ${values.version}`);
  const dist = join(WURZEL, 'dist', 'os', values.version);
  setzeZiel({ version: values.version, abbild: join(dist, 'disk.img'), rootfs: join(dist, 'rootfs.ext2') });
  for (const d of [ZIEL.abbild, ZIEL.rootfs]) if (!existsSync(d)) throw new Error(`fehlt: ${d}`);
  const lauf = new Lauf(values.lauf ?? `lauf-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`, { version: ZIEL.version, abbild: ZIEL.abbild });
  const ram = Number(values.ram);
  const beginn = Date.now();
  const abbild = readFileSync(ZIEL.abbild);
  lauf.messungen.abbild = { bytes: abbild.length, sha256: sha(abbild) };
  console.log(`Lauf ${lauf.name}, Abbild ${lauf.messungen.abbild.sha256}, RAM ${ram} MB`);
  const teile = { start: teilStart, einstellungen: teilEinstellungenNetz, medien: teilMedien, update: teilUpdate, fehler: teilFehler,
    sicherheit: teilSicherheit, wache: teilWache, last: (l, r) => teilLast(l, r, Number(values.minuten)), haenger: teilHaenger };
  const gewaehlt = values.nur ? values.nur.split(',') : Object.keys(teile);
  for (const t of gewaehlt) {
    if (!teile[t]) throw new Error(`unbekannter Teil ${t}`);
    console.log(`\n== Teil ${t}`);
    await teile[t](lauf, ram);
  }
  const bestanden = lauf.pruefungen.filter((p) => p.ergebnis === 'PASS').length;
  const ergebnis = {
    lauf: lauf.name, version: ZIEL.version, umgebung: 'emulator', geraeteerfolg: false, teile: gewaehlt,
    hinweis: 'Emulatorprofil qemu-x86_64 per TCG. Kein Nachweis für einen Fernseher oder TV-SoC.',
    ram_mb: ram, dauer_s: Math.round((Date.now() - beginn) / 1000),
    bestanden, gescheitert: lauf.pruefungen.length - bestanden, pruefungen: lauf.pruefungen,
    hypothesen: lauf.hypothesen ?? [], messungen: lauf.messungen,
  };
  writeFileSync(join(lauf.ordner, 'protokoll.json'), `${JSON.stringify(ergebnis, null, 2)}\n`);
  const hypo = ergebnis.hypothesen.length ? `; Hypothesen ${ergebnis.hypothesen.filter((h) => h.ergebnis === 'bestaetigt').length} bestätigt, ${ergebnis.hypothesen.filter((h) => h.ergebnis !== 'bestaetigt').length} nicht bestätigt` : '';
  console.log(`\n${bestanden} PASS, ${ergebnis.gescheitert} FAIL${hypo}, ${ergebnis.dauer_s} s. ${join(lauf.ordner, 'protokoll.json')}`);
  process.exitCode = ergebnis.gescheitert ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await hauptprogramm();
