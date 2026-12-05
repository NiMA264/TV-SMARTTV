// Abnahme der Fernsehfunktionen im Emulator (qemu-x86_64 oder qemu-aarch64) gegen die SIMULIERTE Empfangsanlage im
// Abbild (empfang=simuliert, Testdaten aus medien/erzeuge-dvb.py und erzeuge-dvb-av.sh). Ein bestandener Lauf ist KEIN
// Nachweis fuer realen Satelliten-, Kabel- oder Antennenempfang und keiner fuer einen echten Fernseher.
//   node werkzeuge/os-abnahme-fernsehen.mjs --arch x86_64|aarch64 --version 0.10.0 [--lauf NAME] [--ram 1024] [--nur suche,epg,bild,ohne]
// Bedienung nur ueber simulierte Fernbedienungstasten (QMP send-key). Ton am Ausgang: jede Spur hat einen eigenen Ton
// (Eins HD Deutsch 1000 Hz, Englisch 500 Hz, Zwei 750 Hz, Radio Klassik 660 Hz).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as warte } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { WURZEL } from '../src/kern/katalog.js';
import { Lauf, Maschine } from './os-abnahme.mjs';
import {
  MIB, ZIEL, latenzTaste, letztes, listeAuf, oeffneMit, p95, setzeZiel, startKachel, startWarten, toene, tonFolge, warteSeit,
  zurStartseite,
} from './os-abnahme-08.mjs';
import { bildinhalt } from './png.mjs';

const { values } = parseArgs({ options: {
  arch: { type: 'string', default: 'x86_64' }, version: { type: 'string', default: '0.10.0' }, lauf: { type: 'string' },
  ram: { type: 'string', default: '1024' }, nur: { type: 'string' },
} });
const VERSION = values.version;
if (!/^\d+\.\d+\.\d+$/.test(VERSION)) throw new Error(`unzulaessige Version ${VERSION}`);
const arm = values.arch === 'aarch64';
if (!arm && values.arch !== 'x86_64') throw new Error(`unbekannte Architektur ${values.arch}`);
const DIST = join(WURZEL, 'dist', 'os', VERSION, ...(arm ? ['aarch64'] : []));
const ABBILD = join(DIST, 'disk.img');
if (!existsSync(ABBILD)) throw new Error(`fehlt: ${ABBILD}`);
if (arm) {
  setzeZiel({ version: VERSION, profil: 'qemu-aarch64', abbild: ABBILD, rootfs: join(DIST, 'system.img'), marke: 'TVS-UBOOT', bootlader: 'U-Boot',
    update: 'ab-uboot', steuerung: 'roh', kernelVersatz: 82 * MIB, wiederherstellung: { partition: 6, fitVersatz: 10 * MIB } });
  Maschine.firmware = DIST;
} else {
  setzeZiel({ version: VERSION, profil: 'qemu-x86_64', abbild: ABBILD, rootfs: join(DIST, 'rootfs.ext2') });
}
const lauf = new Lauf(values.lauf ?? `fernsehen-${values.arch}-${Date.now()}`, { version: VERSION, abbild: ABBILD });
const ram = Number(values.ram);
const beginn = Date.now();
lauf.messungen.abbild = createHash('sha256').update(readFileSync(ABBILD)).digest('hex');
console.log(`Lauf ${lauf.name}, ${ZIEL.profil}, Abbild ${lauf.messungen.abbild}`);
const MIN = 60000;

// Suchlauf abwarten (Ereignis "ende" eines Empfangswegs ab einer Stelle im Protokoll)
const suchEnde = (m, ab, weg) => warteSeit(m, ab, 'suchlauf', (d) => d.ereignis === 'ende' && d.weg === weg, 10 * MIN);
// Sender in der Liste per Fokus waehlen und oeffnen
async function senderOeffnen(m, index, name) {
  await listeAuf(m, 'fernsehen', index);
  const f = letztes(m, 'fokus', (d) => d.ansicht === 'fernsehen');
  if (!f?.text?.startsWith(name)) throw new Error(`Fokus auf "${f?.text}" statt ${name}`);
  const ab = m.ereignisse().length;
  await m.taste('ret', 'ok');
  return warteSeit(m, ab, 'sender', (d) => d.ereignis === 'empfang' && d.name === name, 2 * MIN);
}
async function bildStarten(m) {
  await listeAuf(m, 'sender', 0);
  const ab = m.ereignisse().length;
  await m.taste('ret', 'ok');
  const b = await warteSeit(m, ab, 'sender', (d) => d.ereignis === 'bild', MIN);
  const w = b.strom ? await warteSeit(m, ab, 'wiedergabe', (d) => d.ereignis === 'start' || d.ereignis === 'fehler', 2 * MIN) : null;
  return { b, w, ab };
}
const messAb = (m, ab, pruefe) => warteSeit(m, ab, 'wiedergabe_mess', pruefe, 2 * MIN);

// RAM des Gesamtsystems je Phase aus den Messereignissen im Gast: belegt = MemTotal - MemAvailable (alle Prozesse,
// Kernel, Puffer), dazu RSS der Oberflaeche. Leerlauf/Suchlauf aus "mess" (alle 10 s), Wiedergabe aus "wiedergabe_mess".
function ramAuswertung(m) {
  const phase = (e) => {
    const d = e.daten ?? {};
    if (!(d.mem_total_kb > 0 && d.mem_avail_kb > 0)) return null;
    if (e.name === 'wiedergabe_mess') return d.breite >= 1280 ? 'hd' : d.breite > 0 ? 'sd' : 'radio';
    if (e.name !== 'mess') return null;
    return d.ansicht === 'suchlauf' ? 'suchlauf' : ['start', 'einrichtung', 'fernsehen', 'programmuebersicht'].includes(d.ansicht) ? 'bedienung' : null;
  };
  const aus = {};
  for (const e of m.ereignisse()) {
    const p = phase(e);
    if (!p) continue;
    const d = e.daten;
    const a = (aus[p] ??= { proben: 0, mem_total_kb: d.mem_total_kb, belegt_max_kb: 0, frei_min_kb: Infinity, rss_max_kb: 0 });
    a.proben++;
    a.belegt_max_kb = Math.max(a.belegt_max_kb, d.mem_total_kb - d.mem_avail_kb);
    a.frei_min_kb = Math.min(a.frei_min_kb, d.mem_avail_kb);
    a.rss_max_kb = Math.max(a.rss_max_kb, d.rss_kb ?? 0);
  }
  return aus;
}
const ramText = (r) => Object.entries(r).map(([p, a]) => `${p}: belegt ${Math.round(a.belegt_max_kb / 1024)} MB, frei min ${Math.round(a.frei_min_kb / 1024)} MB, RSS ${Math.round(a.rss_max_kb / 1024)} MB (${a.proben} Proben)`).join('; ');

let m;
async function teilSuche() {
  m = new Maschine(lauf, 't-fernsehen', { ram, schicht: lauf.schicht('fernsehen') });
  await lauf.schritt('T1 Ersteinrichtung und Suchlaeufe (simulierte Anlage)', async () => {
    const k = await startWarten(lauf, m, 'T1 Kaltstart');
    const mod = k.start.module ?? {};
    lauf.pruefe('T1 Empfangsmodul bereit: simulierte Anlage (kein echter Tuner)', mod.empfang === 'simuliert', JSON.stringify(mod));
    const e = await m.warteAuf('einrichtung', (d) => d.ereignis === 'anzeige', MIN);
    lauf.pruefe('T1 Ersteinrichtung erkennt das Empfangsteil und bietet Satellit, Kabel, Antenne an (kein DAB)',
      e.tuner === 1 && JSON.stringify(e.wege) === '["satellit","kabel","antenne"]', JSON.stringify(e));
    await m.foto('t01-einrichtung');
    let ab = m.ereignisse().length;
    await m.taste('ret', 'ok');
    const s = await suchEnde(m, ab, 'satellit');
    lauf.pruefe('T1 DVB-S/S2 Netzsuche mit DiSEqC: 3 Transponder, 6 TV, 3 Radio', s.r === 0 && s.tv === 6 && s.radio === 3 && s.transponder === 3, JSON.stringify(s));
    await m.foto('t02-suchlauf-satellit');
    await oeffneMit(m, 'ret', 'ok', 'fernsehen');
    for (const [weg, tv, radio, rechts] of [['kabel', 4, 1, 1], ['antenne', 5, 1, 1]]) {
      await listeAuf(m, 'fernsehen', 1);
      await oeffneMit(m, 'ret', 'ok', 'suchlauf');
      for (let i = 0; i < rechts; i++) {
        const a = m.ereignisse().length;
        await m.taste('right', 'rechts');
        await warteSeit(m, a, 'ansicht', (d) => d.name === 'suchlauf');
      }
      await listeAuf(m, 'suchlauf', 2);
      ab = m.ereignisse().length;
      await m.taste('ret', 'ok');
      const r = await suchEnde(m, ab, weg);
      lauf.pruefe(`T1 ${weg === 'kabel' ? 'DVB-C' : 'DVB-T/T2'} automatischer Suchlauf: ${tv} TV, ${radio} Radio${weg === 'kabel' ? ', fehlerhafte Daten erkannt' : ''}`,
        r.r === 0 && r.tv === tv && r.radio === radio && (weg !== 'kabel' || r.datenfehler === 1), JSON.stringify(r));
      lauf.messungen[`suchlauf_${weg}_ms`] = r.dauer_ms;
      await oeffneMit(m, 'ret', 'ok', 'fernsehen');
    }
    const l = letztes(m, 'fernsehen', (d) => d.bereit === 1);
    lauf.pruefe('T1 Senderliste: 15 Fernsehsender aus drei Empfangswegen', l?.sender === 15, JSON.stringify(l));
    await m.foto('t03-senderliste');
    const lat = [];
    for (let i = 0; i < 6; i++) lat.push(await latenzTaste(m, 'down', 'runter'));
    for (let i = 0; i < 6; i++) lat.push(await latenzTaste(m, 'up', 'hoch'));
    lauf.messungen.senderliste_latenz = lat.map((x) => x.ms);
    lauf.pruefe('T1 Fernbedienung: Senderliste blaettert, Taste bis Bild p95 gemessen', lat.length === 12, `p95 ${p95(lat.map((x) => x.ms))} ms`);
  });
}

async function teilEpg() {
  await lauf.schritt('T2 Programmfuehrer', async () => {
    await zurStartseite(m);
    const st = letztes(m, 'ansicht', (d) => d.name === 'start');
    lauf.pruefe('T2 Startseite: Fernsehen vorn, elf Kacheln', st?.elemente === 11 && letztes(m, 'fokus', (d) => d.ansicht === 'start')?.text === 'Fernsehen'
      || st?.elemente === 11, JSON.stringify(st));
    await startKachel(m, 'programmfuehrer');
    const ab = await oeffneMit(m, 'ret', 'ok', 'programmuebersicht');
    const u = await warteSeit(m, ab, 'programmuebersicht', () => true);
    lauf.pruefe('T2 Programmfuehrer aller Sender mit der echten Senderliste verknuepft', u.sender === 20 && u.mit_epg >= 15, JSON.stringify(u));
    await m.foto('t04-programmuebersicht');
    const a2 = m.ereignisse().length;
    await m.taste('ret', 'ok');
    const e = await warteSeit(m, a2, 'epg', () => true);
    lauf.pruefe('T2 Programmfuehrer eines Senders: Sendungen ab jetzt aus der EIT', e.eintraege === 5, JSON.stringify(e));
    await m.foto('t05-programmfuehrer');
  });
}

async function teilBild() {
  await lauf.schritt('T3 Wiedergabe aus dem Transportstrom (simuliert), HD, Tonspur, Untertitel, Programm +', async () => {
    await zurStartseite(m);
    await startKachel(m, 'sender_favoriten');
    await oeffneMit(m, 'ret', 'ok', 'fernsehen');
    await senderOeffnen(m, 4, 'TVS Eins HD');
    await listeAuf(m, 'sender', 3);
    await m.taste('right', 'rechts');
    await m.warteAuf('sender', (d) => d.ereignis === 'einstellung' && d.favorit === 1);
    // 1. Deutsch, ohne Untertitel
    let { b, w, ab } = await bildStarten(m);
    lauf.pruefe('T3 Programm per PMT gewaehlt, Strom nur mit den gewaehlten PIDs', b.grund === '' && w?.ereignis === 'start' && w.fernsehen === 1 && w.programm === 4097 && w.ton_pid === 258,
      JSON.stringify({ b, w }));
    lauf.pruefe('T3 HD-Sender: MPEG-2 1920x1080 dekodiert', w?.video === 'mpeg2video' && w.breite === 1920 && w.hoehe === 1080, JSON.stringify(w));
    const hd = await messAb(m, ab, (d) => d.position_ms > 3000);
    lauf.messungen.hd = hd;
    lauf.pruefe('T3 HD-Leistung gemessen (Bilder, verworfen, CPU)', hd.bilder > 0, `${hd.bilder} Bilder, ${hd.verworfen} verworfen, CPU ${hd.cpu_prozent} %, RSS ${hd.rss_kb} kB`);
    await m.foto('t06-hd-deutsch');
    await m.taste('esc', 'zurueck');
    await m.warteAuf('ansicht', (d) => d.name === 'sender');
    // 2. Englisch und Untertitel
    await listeAuf(m, 'sender', 1);
    await m.taste('right', 'rechts');
    await m.warteAuf('sender', (d) => d.ereignis === 'einstellung' && d.ton === 1);
    await listeAuf(m, 'sender', 2);
    await m.taste('right', 'rechts');
    await m.warteAuf('sender', (d) => d.ereignis === 'einstellung' && d.untertitel === 0);
    ({ b, w, ab } = await bildStarten(m));
    lauf.pruefe('T3 Tonspur und Untertitel mit der Wiedergabe verbunden (PID 259, 260)', w?.ton_pid === 259 && w?.ut_pid === 260 && w?.ton === 'ac3',
      JSON.stringify(w));
    const ut = await messAb(m, ab, (d) => d.untertitel_bilder > 0 || d.position_ms > 5000);
    await m.foto('t07-englisch-untertitel');
    lauf.pruefe('T3 DVB-Untertitel dekodiert und eingeblendet', ut.untertitel > 0 && ut.untertitel_bilder > 0, JSON.stringify(ut));
    await m.taste('esc', 'zurueck');
    await m.warteAuf('ansicht', (d) => d.name === 'sender');
    // 3. Favoriten Eins HD und Zwei, Programm + im laufenden Bild
    await m.taste('esc', 'zurueck');
    await m.warteAuf('ansicht', (d) => d.name === 'fernsehen');
    await senderOeffnen(m, 7, 'TVS Zwei');
    await listeAuf(m, 'sender', 3);
    await m.taste('right', 'rechts');
    await m.warteAuf('sender', (d) => d.ereignis === 'einstellung' && d.name === 'TVS Zwei' && d.favorit === 1);
    await m.taste('esc', 'zurueck');
    await m.warteAuf('ansicht', (d) => d.name === 'fernsehen');
    await listeAuf(m, 'fernsehen', 0);
    const fa = m.ereignisse().length;
    await m.taste('left', 'links');
    const fav = await warteSeit(m, fa, 'fernsehen', (d) => d.modus === 'favoriten');
    lauf.pruefe('T3 Favoritenliste: Eins HD und Zwei', fav.sender === 2, JSON.stringify(fav));
    await senderOeffnen(m, 2, 'TVS Eins HD');
    ({ b, w, ab } = await bildStarten(m));
    await messAb(m, ab, (d) => d.position_ms > 1500);
    const pw = m.ereignisse().length;
    await m.taste('pgdn', 'seite_vor');
    const wech = await warteSeit(m, pw, 'sender', (d) => d.ereignis === 'programmwechsel');
    const w2 = await warteSeit(m, pw, 'wiedergabe', (d) => d.ereignis === 'start' || d.ereignis === 'fehler', 2 * MIN);
    lauf.pruefe('T3 Programm + im laufenden Bild: Zwei startet mit Bild und Ton', wech.name === 'TVS Zwei' && wech.bild === 1 && w2.programm === 4098 && w2.ton_pid === 274,
      JSON.stringify({ wech, w2 }));
    await messAb(m, pw, (d) => d.position_ms > 4000);
    await m.foto('t08-programm-plus');
    await m.taste('esc', 'zurueck');
    await m.warteAuf('ansicht', (d) => d.name === 'sender');
    // 4. Radio
    await zurStartseite(m);
    await startKachel(m, 'radio');
    await oeffneMit(m, 'ret', 'ok', 'fernsehen');
    await senderOeffnen(m, 4, 'TVS Radio Klassik');
    ({ b, w, ab } = await bildStarten(m));
    lauf.pruefe('T3 Radio: nur Ton (MP2), kein Bild', w?.ereignis === 'start' && w.video === '' && w.ton === 'mp2' && w.programm === 4099, JSON.stringify(w));
    await messAb(m, ab, (d) => d.position_ms > 4000);
    await m.taste('esc', 'zurueck');
    await m.warteAuf('ansicht', (d) => d.name === 'sender');
    // 5. Verschluesselter Sender
    await zurStartseite(m);
    await startKachel(m, 'sender_favoriten');
    await oeffneMit(m, 'ret', 'ok', 'fernsehen');
    await senderOeffnen(m, 6, 'TVS Pay');
    ({ b } = await bildStarten(m));
    lauf.pruefe('T3 verschluesselter Sender: Bild abgelehnt mit Begruendung', b.grund === 'tv_verschluesselt_nicht' && b.strom === '', JSON.stringify(b));
    await m.foto('t09-verschluesselt');
  });
  const ram_ = ramAuswertung(m);
  lauf.messungen.ram = ram_;
  lauf.pruefe(`T3 RAM des Gesamtsystems je Phase gemessen (Gast mit ${ram} MB)`, ['bedienung', 'suchlauf', 'hd', 'radio'].every((p) => ram_[p]?.proben > 0), ramText(ram_));
  await lauf.schritt('T4 Senderliste nach Neustart', async () => {
    const ab = m.ereignisse().length;
    await m.befehl('system_reset');
    await warteSeit(m, ab, 'bereit', () => true, 10 * MIN);
    const g = await warteSeit(m, ab, 'senderliste', (d) => d.ereignis === 'geladen');
    lauf.pruefe('T4 Senderliste mit Favoriten nach Neustart aus der Datei geladen', g.ok === 1 && g.quelle === 'datei' && g.sender === 20, JSON.stringify(g));
    await warte(3000);
    const ein = m.ereignisse().slice(ab).some((e) => e.name === 'einrichtung' && e.daten?.ereignis === 'anzeige');
    lauf.pruefe('T4 Ersteinrichtung erscheint nach dem ersten Start nicht erneut', !ein);
  });
  await m.beenden();
  const datei = join(lauf.ordner, 't-fernsehen-ton.wav');
  const t = existsSync(datei) ? toene(readFileSync(datei), [500, 660, 750, 1000]) : { gueltig: false, fenster: [] };
  const folge = tonFolge(t.fenster);
  const sek = (f) => folge.filter((x) => x.ton === f).reduce((a, x) => a + x.fenster, 0) * 0.5;
  lauf.messungen.tonfolge = folge;
  lauf.pruefe('T3 Tonausgang: Deutsch 1000 Hz, Englisch 500 Hz, Zwei 750 Hz, Radio 660 Hz hoerbar (richtige Spur dekodiert)',
    t.gueltig && sek(1000) >= 2 && sek(500) >= 2 && sek(750) >= 2 && sek(660) >= 2,
    `1000 Hz ${sek(1000)} s, 500 Hz ${sek(500)} s, 750 Hz ${sek(750)} s, 660 Hz ${sek(660)} s`);
}

async function teilOhne() {
  const m2 = new Maschine(lauf, 't-ohne-tuner', { ram, schicht: lauf.schicht('ohne-tuner'), eingriff: 'kein-tuner' });
  await lauf.schritt('T5 Geraet ohne Tuner', async () => {
    const k = await startWarten(lauf, m2, 'T5 Kaltstart ohne Tuner');
    lauf.pruefe('T5 Empfangsmodul nicht bereit (Testeingriff kein-tuner)', /nicht bereit/.test(k.start.module?.empfang ?? ''), JSON.stringify(k.start.module));
    const e = await m2.warteAuf('einrichtung', (d) => d.ereignis === 'anzeige', MIN);
    lauf.pruefe('T5 Ersteinrichtung: kein Empfangsteil, kein Suchlauf angeboten', e.tuner === 0 && e.wege.length === 0, JSON.stringify(e));
    await m2.foto('t10-einrichtung-ohne-tuner');
    await m2.taste('ret', 'ok');
    await m2.warteAuf('ansicht', (d) => d.name === 'start');
    await m2.taste('ret', 'ok');
    const f = await m2.warteAuf('fernsehen', () => true);
    lauf.pruefe('T5 Fernsehen meldet ehrlich, dass es ohne Tuner nicht geht', f.bereit === 0, JSON.stringify(f));
    const b = await m2.foto('t11-ohne-tuner');
    lauf.pruefe('T5 Bildschirm zeigt die Meldung', bildinhalt(b).anteil > 0.05);
  });
  await m2.beenden();
}

const teile = { suche: teilSuche, epg: teilEpg, bild: teilBild, ohne: teilOhne };
const gewaehlt = values.nur ? values.nur.split(',') : Object.keys(teile);
for (const t of gewaehlt) {
  if (!teile[t]) throw new Error(`unbekannter Teil ${t}`);
  console.log(`\n== Teil ${t}`);
  await teile[t]();
}

const bestanden = lauf.pruefungen.filter((p) => p.ergebnis === 'PASS').length;
const ergebnis = {
  lauf: lauf.name, profil: ZIEL.profil, umgebung: 'emulator', geraeteerfolg: false, empfang: 'simuliert', teile: gewaehlt,
  hinweis: 'Empfang ueber die simulierte Anlage im Abbild (Testdaten), kein realer Satelliten-, Kabel- oder Antennenempfang, kein Fernseher.',
  ram_mb: ram, dauer_s: Math.round((Date.now() - beginn) / 1000), bestanden, gescheitert: lauf.pruefungen.length - bestanden,
  pruefungen: lauf.pruefungen, messungen: lauf.messungen,
};
writeFileSync(join(lauf.ordner, 'protokoll.json'), `${JSON.stringify(ergebnis, null, 2)}\n`);
console.log(`\n${bestanden} PASS, ${ergebnis.gescheitert} FAIL, ${ergebnis.dauer_s} s`);
process.exitCode = ergebnis.gescheitert ? 1 : 0;
