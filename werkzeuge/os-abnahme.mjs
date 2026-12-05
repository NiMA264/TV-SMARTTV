// Abnahme des Legacy-Systems im Emulatorprofil qemu-x86_64.
//   node werkzeuge/os-abnahme.mjs [--lauf NAME] [--ram 512] [--nur start]
// Startet QEMU in der WSL-Distribution, bedient die Oberfläche nur über simulierte Fernbedienungstasten (QMP send-key),
// wertet die Ereigniszeilen "TVS:..." der seriellen Konsole aus und legt Fotos, Ton und Protokolle im Laufordner ab.
// Ein Erfolg hier ist ein Emulatorerfolg, kein Nachweis für einen Fernseher.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, openSync, readFileSync, readSync, closeSync, statSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { join } from 'node:path';
import { setTimeout as warte } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { WURZEL } from '../src/kern/katalog.js';
import { bildinhalt, lesePng, unterschied } from './png.mjs';
import { leseRahmen, pruefeRahmen } from './speicherrahmen.mjs';

const VERSION = '0.7.0';
const DISTRO = 'TVSMART-Bau';
const ABBILD = join(WURZEL, 'dist', 'os', VERSION, 'disk.img');
const BAUHOST = join(WURZEL, 'os', 'bauhost');
const SCHICHTEN = '/opt/tvsmart/laeufe';
export const wsl = (p) => `/mnt/${p[0].toLowerCase()}${p.slice(2).replace(/\\/g, '/')}`;
const sha = (b) => createHash('sha256').update(b).digest('hex');

// Speicherrahmen der Bau-Distribution (os/bauhost/speicherrahmen.conf). Jede neue Schreibschicht wächst in der vhdx;
// vor jeder Schicht wird geprüft, dass noch Reserve bleibt. Sonst bricht der Lauf sicher ab, statt den Rahmen zu
// überschreiten. Entfernte Dateien verkleinern die vhdx nicht, ihr Platz wird nur wiederverwendet.
export function pruefeSpeicherrahmen(groesse) {
  const r = leseRahmen();
  if (groesse === null) return null;
  if (groesse === undefined) return pruefeRahmen(r).groesse;
  pruefeRahmen(r, { groesse, frei: null });
  return groesse;
}

// Aus `ps -eo pid=,args=` nur QEMU-Prozesse, deren Befehlszeile die eigene Seriell-Datei nennt.
export function eigeneQemuAusListe(ps, seriellPfad) {
  if (!seriellPfad || seriellPfad.length < 12) throw new Error('Seriell-Pfad fehlt');
  return ps.split('\n').map((z) => /^\s*(\d+)\s+(.*)$/.exec(z)).filter(Boolean)
    .filter(([, , args]) => /(^|\/)qemu-system-\w+\s/.test(args)
      && args.split(/\s+/).some((a) => a === seriellPfad || a === `file:${seriellPfad}` || a === `file:"${seriellPfad}"`))
    .map(([, pid]) => Number(pid));
}

export function wslSkript(skript, args) {
  return execFileSync('wsl.exe', ['-d', DISTRO, '-u', 'root', '--', 'sh', wsl(join(BAUHOST, skript)), ...args], { encoding: 'utf8' });
}

// Byte-Offset einer Partition direkt aus dem Abbild (Vorgabe: zweite MBR-Partition). Ab S3 (qemu-aarch64) auch
// logische Partitionen ab Nummer 5 über die Kette der Verweisblöcke (EBR) der erweiterten Partition.
export function datenOffset(abbild, partition = 2) {
  const fd = openSync(abbild, 'r');
  const sektor = (lba) => { const b = Buffer.alloc(512); readSync(fd, b, 0, 512, lba * 512); if (b.readUInt16LE(510) !== 0xaa55) throw new Error(`keine Tabelle in Sektor ${lba}`); return b; };
  const eintrag = (b, i) => ({ typ: b[0x1be + 16 * i + 4], start: b.readUInt32LE(0x1be + 16 * i + 8), anzahl: b.readUInt32LE(0x1be + 16 * i + 12) });
  try {
    const mbr = sektor(0);
    if (partition <= 4) return eintrag(mbr, partition - 1).start * 512;
    const erw = [0, 1, 2, 3].map((i) => eintrag(mbr, i)).find((e) => [0x05, 0x0f, 0x85].includes(e.typ) && e.anzahl);
    if (!erw) throw new Error(`keine erweiterte Partition für Partition ${partition}`);
    let naechster = 0;
    for (let nr = 5; nr <= 64; nr++) {
      const lba = erw.start + naechster;
      const ebr = sektor(lba);
      if (nr === partition) return (lba + eintrag(ebr, 0).start) * 512;
      const n = eintrag(ebr, 1);
      if (!n.anzahl) break;
      naechster = n.start;
    }
    throw new Error(`Partition ${partition} nicht gefunden`);
  } finally {
    closeSync(fd);
  }
}

export function analysiereWav(daten) {
  if (daten.length < 44 || daten.toString('latin1', 0, 4) !== 'RIFF') return { gueltig: false };
  let pos = 12, rate = 0, kanaele = 0, bits = 0, start = 0, laenge = 0;
  while (pos + 8 <= daten.length) {
    const id = daten.toString('latin1', pos, pos + 4), n = daten.readUInt32LE(pos + 4);
    if (id === 'fmt ') { kanaele = daten.readUInt16LE(pos + 10); rate = daten.readUInt32LE(pos + 12); bits = daten.readUInt16LE(pos + 22); }
    if (id === 'data') { start = pos + 8; laenge = Math.min(n, daten.length - start); break; }
    pos += 8 + n + (n & 1);
  }
  if (bits !== 16 || !start) return { gueltig: false, rate, kanaele, bits };
  let summe = 0, spitze = 0, laut = 0;
  const proben = Math.floor(laenge / 2);
  for (let i = 0; i < proben; i++) {
    const v = daten.readInt16LE(start + i * 2);
    summe += v * v;
    if (Math.abs(v) > spitze) spitze = Math.abs(v);
    if (Math.abs(v) > 1000) laut++;
  }
  return { gueltig: true, rate, kanaele, bits, sekunden: proben / kanaele / rate, rms: Math.round(Math.sqrt(summe / Math.max(1, proben))), spitze, laute_sekunden: laut / kanaele / rate };
}

export class Maschine {
  // firmware: nur Profil qemu-aarch64 (Ordner mit u-boot.bin und Pruefschluessel, eigenes Startskript).
  // Vorgabe aus Maschine.firmware, damit gemeinsame Abnahmeteile beide Profile starten koennen.
  static firmware = '';
  constructor(lauf, name, { ram, eingriff = '', schicht, medium = '', firmware = Maschine.firmware }) {
    Object.assign(this, { lauf, name, ram, eingriff, schicht, medium, firmware });
    this.seriell = join(lauf.ordner, `${name}-seriell.log`);
    this.ton = join(lauf.ordner, `${name}-ton.wav`);
    this.port = 47100 + Math.floor(Math.random() * 800);
    this.cursor = 0;
    this.wartend = [];
  }

  async start() {
    this.t0 = Date.now();
    const skript = this.firmware ? 'qemu-lauf-aarch64.sh' : 'qemu-lauf.sh';
    const args = [wsl(join(BAUHOST, skript)), this.schicht, wsl(this.seriell), wsl(this.ton), String(this.port), String(this.ram)];
    if (this.firmware) {
      args.push(this.eingriff || '-', wsl(this.firmware));
      if (this.medium) args.push(this.medium);
    } else {
      if (this.eingriff || this.medium) args.push(this.eingriff || '-');
      if (this.medium) args.push(this.medium);
    }
    this.proz = spawn('wsl.exe', ['-d', DISTRO, '-u', 'root', '--', 'sh', ...args], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let ausgabe = '';
    this.proz.stdout.on('data', (d) => { ausgabe += d; });
    this.proz.stderr.on('data', (d) => { ausgabe += d; });
    this.ende = new Promise((fertig) => this.proz.on('exit', (code) => {
      this.code = code;
      writeFileSync(join(this.lauf.ordner, `${this.name}-qemu.log`), ausgabe);
      fertig(code);
    }));
    for (let i = 0; i < 150 && !this.qmp; i++) {
      if (this.code !== undefined) throw new Error(`QEMU beendet (${this.code}): ${ausgabe.slice(0, 400)}`);
      try { await this.oeffneQmp(); } catch { await warte(200); }
    }
    if (!this.qmp) throw new Error('QMP nicht erreichbar');
    // Eigener QEMU-Prozess in WSL: eindeutig an der Seriell-Datei dieses Laufs in seiner Befehlszeile.
    this.qemuPids = this.eigeneQemu();
    this.lauf.notiz(`${this.name}: QEMU-PID in WSL ${this.qemuPids.join(',') || 'nicht gefunden'}`);
  }

  eigeneQemu() {
    try {
      return eigeneQemuAusListe(execFileSync('wsl.exe', ['-d', DISTRO, '-u', 'root', '--', 'ps', '-eo', 'pid=,args='],
        { encoding: 'utf8', windowsHide: true }), wsl(this.seriell));
    } catch {
      return [];
    }
  }

  // Notfall: nur den eigenen QEMU (PID und Befehlszeile müssen noch passen), dann das eigene wsl.exe.
  notbeenden() {
    const jetzt = this.eigeneQemu();
    const ziel = (this.qemuPids ?? []).filter((p) => jetzt.includes(p));
    for (const pid of ziel) {
      try { execFileSync('wsl.exe', ['-d', DISTRO, '-u', 'root', '--', 'kill', '-TERM', String(pid)], { stdio: 'ignore', windowsHide: true }); } catch { /* schon beendet */ }
    }
    this.notbeendet = ziel;
    this.proz.kill();
  }

  oeffneQmp() {
    return new Promise((ok, fehler) => {
      const s = net.connect(this.port, '127.0.0.1');
      let puffer = '';
      s.setEncoding('utf8');
      s.on('error', fehler);
      s.on('close', () => { if (this.qmp === s) this.qmp = null; });
      s.on('data', (d) => {
        puffer += d;
        let i;
        while ((i = puffer.indexOf('\n')) >= 0) {
          const z = puffer.slice(0, i).trim();
          puffer = puffer.slice(i + 1);
          if (!z) continue;
          const m = JSON.parse(z);
          if (m.QMP) {
            this.qmp = s;
            this.befehl('qmp_capabilities').then(() => ok(), fehler);
          } else if ('return' in m || 'error' in m) {
            this.wartend.shift()?.(m);
          }
        }
      });
    });
  }

  befehl(execute, args) {
    return new Promise((ok, fehler) => {
      if (!this.qmp) { fehler(new Error('QMP getrennt')); return; }
      this.wartend.push((m) => (m.error ? fehler(new Error(m.error.desc)) : ok(m.return)));
      this.qmp.write(`${JSON.stringify(args ? { execute, arguments: args } : { execute })}\n`);
    });
  }

  text() { return existsSync(this.seriell) ? readFileSync(this.seriell, 'utf8') : ''; }

  ereignisse() {
    const e = [];
    for (const z of this.text().split(/\r?\n/)) {
      const m = /TVS:(\w+) (\{.*)$/.exec(z);
      if (!m) continue;
      // Kernelmeldungen koennen auf der gemeinsamen Konsole direkt an eine Ereigniszeile anschliessen:
      // vom letzten } rueckwaerts das erste vollstaendige JSON nehmen.
      let daten = null;
      for (let i = m[2].lastIndexOf('}'); i >= 0 && daten === null; i = m[2].lastIndexOf('}', i - 1)) {
        try { daten = JSON.parse(m[2].slice(0, i + 1)); } catch { /* kuerzer versuchen */ }
      }
      e.push(daten ? { name: m[1], daten } : { name: m[1], daten: null, roh: m[2] });
    }
    return e;
  }

  async warteAuf(name, pruefe = () => true, ms = 30000) {
    const bis = Date.now() + ms;
    for (;;) {
      const e = this.ereignisse();
      for (let i = this.cursor; i < e.length; i++) {
        if (e[i].name === name && e[i].daten && pruefe(e[i].daten)) { this.cursor = i + 1; return e[i].daten; }
      }
      if (Date.now() > bis) throw new Error(`Zeitüberschreitung beim Warten auf TVS:${name}`);
      if (this.code !== undefined) throw new Error(`QEMU beendet beim Warten auf TVS:${name}`);
      await warte(100);
    }
  }

  async warteText(regex, ms = 30000, ab = 0) {
    const bis = Date.now() + ms;
    for (;;) {
      if (regex.test(this.text().slice(ab))) return;
      if (Date.now() > bis) throw new Error(`Zeitüberschreitung beim Warten auf ${regex}`);
      if (this.code !== undefined) throw new Error(`QEMU beendet beim Warten auf ${regex}`);
      await warte(100);
    }
  }

  async sende(qcode) { await this.befehl('send-key', { keys: [{ type: 'qcode', data: qcode }], 'hold-time': 60 }); }

  // Taste senden und warten, bis die Oberfläche sie als Funktion meldet.
  async taste(qcode, funktion) {
    await this.sende(qcode);
    return this.warteAuf('taste', (d) => d.name === funktion, 20000);
  }

  async foto(name) {
    const datei = join(this.lauf.ordner, `${name}.png`);
    // LVGL zeichnet eine neue Ansicht erst im nächsten Takt (bis 33 ms), unter TCG deutlich später.
    await warte(700);
    await this.befehl('screendump', { filename: wsl(datei), format: 'png' });
    for (let i = 0; i < 50; i++) {
      try { return lesePng(readFileSync(datei)); } catch { await warte(100); }
    }
    throw new Error(`Bildschirmfoto ${name} nicht lesbar`);
  }

  async beenden() {
    if (this.code !== undefined) return this.code;
    try { await this.befehl('quit'); } catch { /* bereits getrennt */ }
    const code = await Promise.race([this.ende, warte(15000).then(() => { this.notbeenden(); return this.ende; })]);
    const rest = this.eigeneQemu();
    this.lauf.notiz(`${this.name}: beendet ${this.notbeendet ? `im Notfall, QEMU-PID ${this.notbeendet.join(',') || 'keine'}` : 'über QMP quit'}; eigener QEMU übrig ${rest.join(',') || 'keiner'}`);
    return code;
  }
}

export class Lauf {
  constructor(name, { version = VERSION, abbild = ABBILD } = {}) {
    this.name = name;
    this.version = version;
    this.abbild = abbild;
    this.ordner = join(WURZEL, 'docs', 'nachweise', version, 'os', name);
    if (existsSync(join(this.ordner, 'protokoll.json'))) throw new Error(`Lauf ${name} existiert schon und wird nicht überschrieben`);
    mkdirSync(this.ordner, { recursive: true });
    this.pruefungen = [];
    this.messungen = {};
    this.messungen.prozesse = [];
  }
  notiz(text) {
    this.messungen.prozesse.push(text);
    console.log(`INFO  ${text}`);
  }
  pruefe(name, ok, detail = '') {
    this.pruefungen.push({ name, ergebnis: ok ? 'PASS' : 'FAIL', detail });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  }
  // Ergebnis einer Diagnosehypothese: kein Produktkriterium, zählt weder als PASS noch als FAIL. Eine nicht
  // bestätigte Hypothese ist ein widerlegter Erklärungsversuch, kein Produktfehler. Produktverhalten im selben
  // Versuch wird getrennt mit pruefe() bewertet.
  hypothese(name, bestaetigt, detail = '') {
    (this.hypothesen ??= []).push({ name, ergebnis: bestaetigt ? 'bestaetigt' : 'nicht_bestaetigt', detail });
    console.log(`HYPO  ${name}: ${bestaetigt ? 'bestätigt' : 'nicht bestätigt'}${detail ? `  (${detail})` : ''}`);
  }
  async schritt(name, f) {
    try { await f(); } catch (e) { this.pruefe(name, false, e.message); }
  }
  schicht(name, offset) {
    pruefeSpeicherrahmen();
    const pfad = `${SCHICHTEN}/${this.name}/${name}.qcow2`;
    wslSkript('overlay.sh', offset ? [wsl(this.abbild), pfad, String(offset)] : [wsl(this.abbild), pfad]);
    return pfad;
  }
}

const KACHELN_START = 6;

export async function kaltstart(lauf, m, bezeichnung, ms = 300000) {
  await m.start();
  const start = await m.warteAuf('start', () => true, ms);
  const bereit = await m.warteAuf('bereit', () => true, ms);
  const wand = Date.now() - m.t0;
  lauf.pruefe(`${bezeichnung}: Oberfläche bereit`, true, `Gast ${bereit.uptime_ms} ms seit Kernelstart, ${wand} ms seit QEMU-Start`);
  return { start, bereit, wand };
}

async function hauptablauf(lauf, ram) {
  const schicht = lauf.schicht('haupt');
  const m = new Maschine(lauf, 'a-haupt', { ram, schicht });

  // A. Start
  let erster;
  await lauf.schritt('A Kaltstart', async () => {
    erster = await kaltstart(lauf, m, 'A Kaltstart');
    const module = erster.start.module ?? {};
    const nicht = Object.entries(module).filter(([, v]) => /nicht bereit/.test(v));
    lauf.pruefe('A alle neun Schnittstellen der Hardware-Abstraktion bereit', Object.keys(module).length === 9 && !nicht.length,
      JSON.stringify(module));
    lauf.pruefe('A Startmodus normal', erster.start.modus === 'normal');
    // Kommt vor "bereit", daher im ganzen Protokoll gesucht.
    const einst = m.ereignisse().find((x) => x.name === 'einstellungen')?.daten ?? null;
    lauf.pruefe('A erster Start nutzt Vorgaben, Datenpartition beständig', einst?.quelle === 'vorgabe' && einst?.bestaendig === 1, JSON.stringify(einst));
    const text = m.text();
    lauf.pruefe('A GRUB-Menü auf der seriellen Konsole', /TV-SMARTTV Wiederherstellung/.test(text));
    lauf.pruefe('A Kernel ohne Panik und ohne Speicherzugriffsfehler', !/Kernel panic|segfault|Oops/.test(text));
    lauf.pruefe('A Datenpartition eingehängt', /TVS:daten \{"geraet":"\/dev\/vda2"/.test(text));
    await warte(1500);
    const bild = await m.foto('a01-start');
    const inhalt = bildinhalt(bild);
    lauf.pruefe('A Startbildschirm sichtbar, 1280x720, nicht leer', bild.breite === 1280 && bild.hoehe === 720 && inhalt.anteil > 0.1 && inhalt.farben > 8,
      `${bild.breite}x${bild.hoehe}, ${(inhalt.anteil * 100).toFixed(1)} % Inhalt, ${inhalt.farben} Farben`);
  });

  // B. Fokus mit Pfeiltasten
  await lauf.schritt('B Fokus', async () => {
    const vorher = await m.foto('b00-fokus-0');
    await m.taste('right', 'rechts');
    const f1 = await m.warteAuf('fokus', (d) => d.ansicht === 'start' && d.index === 1);
    await m.taste('down', 'runter');
    const f4 = await m.warteAuf('fokus', (d) => d.index === 4);
    await m.taste('left', 'links');
    await m.warteAuf('fokus', (d) => d.index === 3);
    await m.taste('up', 'hoch');
    await m.warteAuf('fokus', (d) => d.index === 0);
    await m.taste('left', 'links');
    await m.taste('up', 'hoch');
    const extra = m.ereignisse().slice(m.cursor).filter((e) => e.name === 'fokus');
    lauf.pruefe('B Pfeiltasten bewegen den Fokus im Raster, Rand hält', f1.text && f4.index === 4 && extra.length === 0, `${f1.text} -> ${f4.text}`);
    await m.taste('right', 'rechts');
    await m.warteAuf('fokus', (d) => d.index === 1);
    await warte(300);
    const nachher = await m.foto('b01-fokus-1');
    lauf.pruefe('B Fokuswechsel ist sichtbar', unterschied(vorher, nachher) > 0.005, `${(unterschied(vorher, nachher) * 100).toFixed(2)} % geändert`);
    await m.taste('left', 'links');
    await m.warteAuf('fokus', (d) => d.index === 0);
  });

  // C. Einstellungen, über die Menütaste
  await lauf.schritt('C Einstellungen', async () => {
    await m.taste('m', 'menue');
    await m.warteAuf('ansicht', (d) => d.name === 'einstellungen');
    await m.foto('c00-einstellungen');
    await m.taste('right', 'rechts');
    const s = await m.warteAuf('einstellung', (d) => d.schluessel === 'sprache');
    const a = await m.warteAuf('ansicht', (d) => d.name === 'einstellungen');
    lauf.pruefe('C Sprache wechselt auf Englisch und wird beständig gespeichert', s.wert === 'en' && s.gespeichert === 1 && s.bestaendig === 1 && a.sprache === 'en');
    await warte(300);
    await m.foto('c01-englisch');
    await m.taste('down', 'runter');
    await m.taste('right', 'rechts');
    const g = await m.warteAuf('einstellung', (d) => d.schluessel === 'schrift');
    const ag = await m.warteAuf('ansicht', (d) => d.name === 'einstellungen');
    lauf.pruefe('C Schrift groß, Fokus bleibt auf der Zeile', g.wert === 'gross' && ag.schrift === 'gross');
    await m.warteAuf('fokus', (d) => d.ansicht === 'einstellungen' && d.index === 1);
    await warte(300);
    await m.foto('c02-gross');
    await m.taste('down', 'runter');
    await m.taste('left', 'links');
    const l = await m.warteAuf('einstellung', (d) => d.schluessel === 'lautstaerke');
    lauf.pruefe('C Lautstärke 70 -> 60', l.wert === '60' && l.bestaendig === 1);
    await m.taste('esc', 'zurueck');
    await m.warteAuf('ansicht', (d) => d.name === 'start');
  });

  // D. Netzwerk
  await lauf.schritt('D Netzwerk', async () => {
    await m.taste('home', 'start');
    await m.sende('right');
    await m.warteAuf('fokus', (d) => d.ansicht === 'start' && d.index === 1);
    await m.taste('ret', 'ok');
    // Die Ansicht meldet den Netzstatus schon beim Aufbau, also vor "ansicht".
    const n = await m.warteAuf('netz', (d) => d.verbunden === 1, 60000);
    await m.warteAuf('ansicht', (d) => d.name === 'netzwerk');
    lauf.pruefe('D Netzwerk verbunden mit DHCP-Adresse', /^10\.0\.2\.\d+$/.test(n.ipv4) && n.gateway === '10.0.2.2', JSON.stringify(n));
    await m.foto('d00-netzwerk');
    await m.befehl('set_link', { name: 'n0', up: false });
    const weg = await m.warteAuf('netz', (d) => d.verbunden === 0, 20000);
    await warte(300);
    await m.foto('d01-getrennt');
    await m.befehl('set_link', { name: 'n0', up: true });
    const wieder = await m.warteAuf('netz', (d) => d.verbunden === 1, 30000);
    lauf.pruefe('D Kabel ab und wieder an wird erkannt', weg.vorhanden === 1 && wieder.ipv4 === n.ipv4);
    await m.taste('esc', 'zurueck');
    await m.warteAuf('ansicht', (d) => d.name === 'start');
  });

  // E. Medien
  await lauf.schritt('E Medien', async () => {
    await m.taste('home', 'start');
    await m.taste('ret', 'ok');
    await m.warteAuf('ansicht', (d) => d.name === 'medien');
    await m.taste('ret', 'ok');
    const b = await m.warteAuf('medien', (d) => d.art === 'bild');
    await warte(500);
    const bild = await m.foto('e00-bild');
    const mitte = bildinhalt(bild, [0x10, 0x18, 0x20], [400, 200, 880, 520]);
    lauf.pruefe('E Testbild dekodiert und angezeigt', b.breite === 640 && b.hoehe === 360 && mitte.farben >= 8, `${mitte.farben} Farben in der Bildmitte`);
    await m.taste('esc', 'zurueck');
    await m.warteAuf('ansicht', (d) => d.name === 'medien');
    await m.taste('right', 'rechts');
    await m.taste('ret', 'ok');
    const t = await m.warteAuf('medien', (d) => d.art === 'ton');
    const fertig = await m.warteAuf('medien', (d) => d.art === 'ton' && d.status === 'fertig', 60000);
    lauf.pruefe('E Ton gespielt bis zum Ende, mit Lautstärke 60', t.status === 'laeuft' && t.lautstaerke === 60 && fertig.status === 'fertig');
    await m.taste('esc', 'zurueck');
    await m.warteAuf('ansicht', (d) => d.name === 'medien');
    await m.taste('right', 'rechts');
    await m.taste('ret', 'ok');
    const v = await m.warteAuf('medien', (d) => d.art === 'video');
    await warte(1500);
    const v1 = await m.foto('e01-video-a');
    await warte(1200);
    const v2 = await m.foto('e02-video-b');
    const d = unterschied(v1, v2, [320, 180, 960, 560]);
    lauf.pruefe('E Video läuft (Bilder ändern sich)', v.status === 'laeuft' && d > 0.002, `${(d * 100).toFixed(2)} % der Bildmitte geändert`);
    await m.taste('esc', 'zurueck');
    const ende = await m.warteAuf('medien', (x) => x.art === 'video' && x.status === 'beendet');
    lauf.pruefe('E Zurück beendet das Video', Boolean(ende));
    await m.taste('esc', 'zurueck');
    await m.warteAuf('ansicht', (x) => x.name === 'start');
  });

  // F. System, Blättern mit Programmtasten
  await lauf.schritt('F System', async () => {
    await m.taste('down', 'runter');
    await m.warteAuf('fokus', (d) => d.ansicht === 'start' && d.index === 3);
    await m.taste('ret', 'ok');
    await m.warteAuf('ansicht', (d) => d.name === 'system');
    await m.foto('f00-system');
    await m.taste('pgdn', 'seite_vor');
    const b = await m.warteAuf('blaettern', () => true);
    await warte(300);
    await m.foto('f01-system-geblaettert');
    await m.taste('pgup', 'seite_zurueck');
    const z = await m.warteAuf('blaettern', () => true);
    lauf.pruefe('F Programm ab und auf blättern die Systemseite', b.y > 0 && z.y === 0, `y ${b.y} -> ${z.y}`);
    await m.taste('esc', 'zurueck');
    await m.warteAuf('ansicht', (d) => d.name === 'start');
  });

  // G. Messung im Betrieb
  await lauf.schritt('G Messung', async () => {
    const mess = await m.warteAuf('mess', () => true, 15000);
    lauf.messungen.betrieb = mess;
    lauf.pruefe('G Messwerte der Oberfläche', mess.rss_kb > 0 && mess.mem_total_kb > 0,
      `RSS ${mess.rss_kb} kB, frei ${mess.mem_avail_kb} von ${mess.mem_total_kb} kB, Last ${mess.last1}`);
  });

  // H. Kontrollierter Neustart, Einstellungen bleiben
  await lauf.schritt('H Neustart', async () => {
    await m.taste('home', 'start');
    await m.warteAuf('ansicht', (d) => d.name === 'start');
    for (const [q, f] of [['down', 'runter'], ['right', 'rechts']]) await m.taste(q, f);
    await m.warteAuf('fokus', (d) => d.ansicht === 'start' && d.index === 4);
    await m.taste('ret', 'ok');
    await m.warteAuf('ansicht', (d) => d.name === 'frage');
    await m.foto('h00-frage-neustart');
    await m.taste('ret', 'ok');
    const nein = await m.warteAuf('ansicht', (d) => d.name === 'start');
    lauf.pruefe('H Rückfrage: OK auf Nein bricht ab', Boolean(nein));
    await m.taste('ret', 'ok');
    await m.warteAuf('ansicht', (d) => d.name === 'frage');
    await m.taste('right', 'rechts');
    await m.taste('ret', 'ok');
    await m.warteAuf('herunterfahren', (d) => d.art === 'neustart');
    const t0 = Date.now();
    const aus = await m.warteAuf('daten', (d) => 'ausgehaengt' in d, 60000).catch(() => null);
    lauf.pruefe('H Datenpartition vor dem Neustart ausgehängt', aus?.ausgehaengt === true);
    const s = await m.warteAuf('start', () => true, 300000);
    const e = await m.warteAuf('einstellungen', () => true, 10000);
    const r = await m.warteAuf('bereit', () => true, 300000);
    lauf.messungen.neustart_ms = Date.now() - t0;
    lauf.pruefe('H Neustart über init, Oberfläche wieder bereit', s.modus === 'normal', `${Date.now() - t0} ms bis bereit, Gast ${r.uptime_ms} ms`);
    lauf.pruefe('H Einstellungen nach Neustart erhalten', e.quelle === 'datei' && e.werte.sprache === 'en' && e.werte.schrift === 'gross' && e.werte.lautstaerke === 60, JSON.stringify(e));
    lauf.pruefe('H Datenpartition war sauber ausgehängt', !/nicht sauber ausgehaengt/.test(m.text()));
    await warte(1000);
    await m.foto('h01-nach-neustart');
  });

  // I. Ausschalten
  await lauf.schritt('I Ausschalten', async () => {
    for (const [q, f] of [['down', 'runter'], ['right', 'rechts'], ['right', 'rechts']]) await m.taste(q, f);
    await m.warteAuf('fokus', (d) => d.ansicht === 'start' && d.index === 5);
    await m.taste('ret', 'ok');
    await m.warteAuf('ansicht', (d) => d.name === 'frage');
    await m.taste('right', 'rechts');
    await m.taste('ret', 'ok');
    await m.warteAuf('herunterfahren', (d) => d.art === 'ausschalten');
    const t0 = Date.now();
    const code = await Promise.race([m.ende, warte(120000).then(() => 'zeit')]);
    lauf.pruefe('I Ausschalten beendet die Maschine', code === 0, `Code ${code}, ${Date.now() - t0} ms`);
    const ausI = m.ereignisse().slice(m.cursor).find((x) => x.name === 'daten' && x.daten && 'ausgehaengt' in x.daten);
    lauf.pruefe('I Datenpartition vor dem Ausschalten ausgehängt, Kernel schaltet ab', ausI?.daten.ausgehaengt === true && /Power down/.test(m.text()));
  });
  await m.beenden();

  // J. Zweiter Kaltstart auf derselben Schicht
  const m2 = new Maschine(lauf, 'b-kaltstart', { ram, schicht });
  await lauf.schritt('J Kaltstart 2', async () => {
    await kaltstart(lauf, m2, 'J zweiter Kaltstart');
    const e = m2.ereignisse().find((x) => x.name === 'einstellungen')?.daten;
    lauf.pruefe('J Einstellungen nach Ausschalten erhalten', e?.quelle === 'datei' && e.werte.sprache === 'en', JSON.stringify(e));
    lauf.pruefe('J kein unsauberes Dateisystem', !/nicht sauber ausgehaengt/.test(m2.text()));
  });
  await m2.beenden();
  return { erster };
}

async function wiederherstellung(lauf, ram) {
  const schicht = lauf.schicht('wiederherstellung');
  const m = new Maschine(lauf, 'c-wiederherstellung', { ram, schicht });
  await lauf.schritt('K Wiederherstellung', async () => {
    // Zuerst normal starten und eine Einstellung ändern, damit es etwas zurückzusetzen gibt.
    await kaltstart(lauf, m, 'K Vorbereitung');
    await m.taste('m', 'menue');
    await m.warteAuf('ansicht', (d) => d.name === 'einstellungen');
    await m.taste('right', 'rechts');
    await m.warteAuf('einstellung', (d) => d.schluessel === 'sprache' && d.bestaendig === 1);
    await m.befehl('system_reset');
    const ab = m.text().length;
    await m.warteText(/TV-SMARTTV Wiederherstellung/, 60000, ab);
    await m.sende('down');
    await m.sende('ret');
    const s = await m.warteAuf('start', (d) => d.modus === 'wiederherstellung', 300000);
    const nachReset = await m.warteAuf('einstellungen', () => true, 10000);
    lauf.pruefe('K Einstellung übersteht hartes Zurücksetzen (atomares Schreiben)', nachReset.werte?.sprache === 'en', JSON.stringify(nachReset));
    const a = await m.warteAuf('ansicht', (d) => d.name === 'wiederherstellung', 300000);
    await m.warteAuf('bereit', () => true, 300000);
    lauf.pruefe('K GRUB-Eintrag Wiederherstellung startet den Wiederherstellungsmodus', Boolean(s && a));
    await warte(800);
    await m.foto('k00-wiederherstellung');
    await m.taste('m', 'menue');
    await warte(500);
    lauf.pruefe('K Menütaste öffnet im Wiederherstellungsmodus keine Einstellungen',
      !m.ereignisse().slice(m.cursor).some((x) => x.name === 'ansicht'));
    await m.taste('ret', 'ok');
    await m.warteAuf('ansicht', (d) => d.name === 'frage');
    await m.taste('right', 'rechts');
    await m.taste('ret', 'ok');
    const z = await m.warteAuf('zurueckgesetzt', () => true);
    lauf.pruefe('K Einstellungen zurückgesetzt', z.ok === 1);
    await m.foto('k01-zurueckgesetzt');
    await m.taste('down', 'runter');
    await m.taste('ret', 'ok');
    await m.warteAuf('ansicht', (d) => d.name === 'frage');
    await m.taste('right', 'rechts');
    await m.taste('ret', 'ok');
    await m.warteAuf('herunterfahren', (d) => d.art === 'neustart');
    const s2 = await m.warteAuf('start', () => true, 300000);
    const e = await m.warteAuf('einstellungen', () => true, 10000);
    lauf.pruefe('K danach normaler Start mit Vorgaben', s2.modus === 'normal' && e.quelle === 'vorgabe' && e.werte.sprache === 'de', JSON.stringify(e));
  });
  await m.beenden();
}

async function fehlerfaelle(lauf, ram) {
  // L. Absturz der Oberfläche: init startet sie neu, der Ausstieg ist protokolliert.
  const m = new Maschine(lauf, 'd-absturz', { ram, schicht: lauf.schicht('absturz'), eingriff: 'absturz-einmal' });
  await lauf.schritt('L Absturz', async () => {
    await m.start();
    await m.warteAuf('testeingriff', (d) => d.art === 'absturz-einmal', 300000);
    const aus = await m.warteAuf('ausstieg', () => true, 30000);
    const s = await m.warteAuf('start', () => true, 60000);
    await m.warteAuf('bereit', () => true, 60000);
    lauf.pruefe('L Absturz wird protokolliert und die Oberfläche startet neu', aus.code !== 0 && Boolean(s), `Ausstiegscode ${aus.code}`);
  });
  await m.beenden();

  // M. Datenpartition unbrauchbar: System läuft weiter, meldet den Fehler, sagt ehrlich, dass nichts bleibt.
  const m2 = new Maschine(lauf, 'e-ohne-daten', { ram, schicht: lauf.schicht('ohne-daten', datenOffset(ABBILD)) });
  await lauf.schritt('M ohne Datenpartition', async () => {
    await m2.start();
    const f = await m2.warteAuf('fehler', (d) => d.modul === 'speicher', 300000);
    const e = await m2.warteAuf('einstellungen', () => true, 300000);
    await m2.warteAuf('bereit', () => true, 60000);
    await m2.taste('m', 'menue');
    await m2.warteAuf('ansicht', (d) => d.name === 'einstellungen');
    await m2.taste('right', 'rechts');
    const s = await m2.warteAuf('einstellung', (d) => d.schluessel === 'sprache');
    await warte(500);
    await m2.foto('m00-ohne-datenpartition');
    lauf.pruefe('M Fehler gemeldet, Betrieb mit flüchtigem Speicher', Boolean(f) && e.bestaendig === 0 && s.bestaendig === 0, f.text);
  });
  await m2.beenden();
}

async function nurStart(lauf, ram) {
  const m = new Maschine(lauf, `start-${ram}mb`, { ram, schicht: lauf.schicht(`start-${ram}`) });
  await lauf.schritt(`Start mit ${ram} MB`, async () => {
    const k = await kaltstart(lauf, m, `Start mit ${ram} MB`);
    const mess = await m.warteAuf('mess', () => true, 20000);
    await m.foto(`start-${ram}mb`);
    lauf.messungen[`ram_${ram}`] = { bereit_gast_ms: k.bereit.uptime_ms, wand_ms: k.wand, ...mess };
    lauf.pruefe(`Start mit ${ram} MB: Messung`, mess.rss_kb > 0, `RSS ${mess.rss_kb} kB, frei ${mess.mem_avail_kb} von ${mess.mem_total_kb} kB`);
  });
  await m.beenden();
}

async function hauptprogramm() {
  const { values } = parseArgs({ options: { lauf: { type: 'string' }, ram: { type: 'string', default: '512' }, nur: { type: 'string' } } });
  if (!existsSync(ABBILD)) throw new Error(`Abbild fehlt: ${ABBILD}`);
  const lauf = new Lauf(values.lauf ?? `lauf-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`);
  const ram = Number(values.ram);
  const beginn = Date.now();
  const abbild = readFileSync(ABBILD);
  lauf.messungen.abbild = { bytes: abbild.length, sha256: sha(abbild) };
  console.log(`Lauf ${lauf.name}, Abbild ${lauf.messungen.abbild.sha256}, RAM ${ram} MB`);
  if (values.nur === 'start') {
    await nurStart(lauf, ram);
  } else {
    await hauptablauf(lauf, ram);
    await wiederherstellung(lauf, ram);
    await fehlerfaelle(lauf, ram);
    const ton = join(lauf.ordner, 'a-haupt-ton.wav');
    const t = existsSync(ton) ? analysiereWav(readFileSync(ton)) : { gueltig: false };
    lauf.messungen.ton = t;
    lauf.pruefe('E Ton am Audioausgang des Emulators hörbar', t.gueltig && t.rms > 300 && t.laute_sekunden > 2,
      t.gueltig ? `RMS ${t.rms}, Spitze ${t.spitze}, ${t.laute_sekunden.toFixed(2)} s laut` : 'keine Aufnahme');
  }
  const bestanden = lauf.pruefungen.filter((p) => p.ergebnis === 'PASS').length;
  const ergebnis = {
    lauf: lauf.name, version: VERSION, umgebung: 'emulator', geraeteerfolg: false,
    hinweis: 'Emulatorprofil qemu-x86_64 per TCG. Kein Nachweis für einen Fernseher oder TV-SoC.',
    ram_mb: ram, dauer_s: Math.round((Date.now() - beginn) / 1000),
    bestanden, gescheitert: lauf.pruefungen.length - bestanden, pruefungen: lauf.pruefungen, messungen: lauf.messungen,
  };
  writeFileSync(join(lauf.ordner, 'protokoll.json'), `${JSON.stringify(ergebnis, null, 2)}\n`);
  console.log(`\n${bestanden} PASS, ${ergebnis.gescheitert} FAIL, ${ergebnis.dauer_s} s. ${join(lauf.ordner, 'protokoll.json')}`);
  process.exitCode = ergebnis.gescheitert ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await hauptprogramm();
