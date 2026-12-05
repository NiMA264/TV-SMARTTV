// Abnahme des ARM64-Emulatorprofils qemu-aarch64 (QEMU virt, Cortex-A72, TCG) mit Startkette U-Boot.
//   node werkzeuge/os-abnahme-arm64.mjs [--lauf NAME] [--ram 512] [--nur grund,startkette,haertung,update,sicherheit,wache,installation]
// installation: Erstinstallation vom Medium, Wiederherstellungssystem, Werkseinstellungen (S3)
// haertung:   dm-verity, signierter Devicetree und Angaben, Anti-Rollback mit Zählerspeicher (0.9.0-Entwicklung)
// grund:      Start über U-Boot mit geprüfter Signatur, Oberfläche, Eingabe, Einstellungen, Netz, Medien
// startkette: verifizierter Start: fremd signierter, manipulierter oder unsignierter Kernel wird nicht gestartet
// update, sicherheit, wache: dieselben Teile wie bei qemu-x86_64 (os-abnahme-08.mjs), hier gegen U-Boot
// Bedienung nur über simulierte Tasten (QMP send-key, virtio-Tastatur).
// ARM64-Emulation ist ausdrücklich KEIN Nachweis der Kompatibilität mit realen Fernsehgeräten.
import { createHash } from 'node:crypto';
import { closeSync, existsSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as warte } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { WURZEL } from '../src/kern/katalog.js';
import { Lauf, Maschine, wsl as wslPfad, wslSkript } from './os-abnahme.mjs';
import {
  MIB, ZIEL, grubZeilen, installiereUeberUi, latenzTaste, medium, oeffneEinstellungen, oeffneMediathek, p95, partitionOrt, schicht, setzeZiel, spiele, startWarten,
  startfolge, startzeile, teilSicherheit, teilUpdate, teilWache, toene, tonFolge, wechselTaste, zurStartseite, startKachel,
} from './os-abnahme-08.mjs';
import { bildinhalt } from './png.mjs';
import { rechnerlast } from './rechnerlast.mjs';

// Stand der Abbilder in dist/os/VERSION/aarch64; ab der Härtung 0.9.0 (die Abnahme von 0.8.0 läuft im Worktree
// des abgenommenen Stands, siehe docs/nachweise/0.8.0/os/arm64-abnahme-p5-03/HINWEIS.txt).
const { values } = parseArgs({ options: { lauf: { type: 'string' }, ram: { type: 'string', default: '512' }, nur: { type: 'string' }, version: { type: 'string', default: '0.9.0' } } });
const VERSION = values.version;
if (!/^\d+\.\d+\.\d+$/.test(VERSION)) throw new Error(`unzulässige Version ${VERSION}`);
const DIST = join(WURZEL, 'dist', 'os', VERSION, 'aarch64');
const ABBILD = join(DIST, 'disk.img');
// Ab 0.9.0 ist die Grundlage der Update-Pakete das Slot-Abbild der Systempartition (Dateisystem, dm-verity-Hash-Baum,
// signiertes FIT ab 82 MiB), nicht mehr das reine Dateisystem.
const ROOTFS = join(DIST, 'system.img');
const FIRMWARE = join(DIST, 'u-boot.bin');
const SCHLUESSEL = join(DIST, 'tvs-start-schluessel.dtb');
const SICHER = join(DIST, 'sicher.img');
// U-Boot meldet die geprüfte Signatur der Konfiguration so: "sha256,rsa3072:tvs-start+"
const SIGNATUR_OK = /sha256,rsa3072:tvs-start\+/;
// Abweisung durch U-Boot: Signatur der Konfiguration fehlt oder ist falsch, oder Kernel bzw. Devicetree passen nicht
// zu ihrer Prüfsumme.
const ABGEWIESEN = /Failed to verify required signature 'key-tvs-start'|Bad hash value for 'hash-1' hash node in '(kernel|fdt)'/;
// dm-verity meldet einen veränderten Datenblock so (DMERR, Kernel-Fehlerstufe)
const VERITY_FEHLER = /device-mapper: verity: [^\n]*(corrupted|corruption)/;
// Startet der Kernel einer Partition, meldet das System den Start mit ihrem Namen.
const linuxAuf = (m, slot) => m.ereignisse().some((e) => e.name === 'update' && e.daten?.ereignis === 'start' && e.daten.slot === slot);

for (const d of [ABBILD, ROOTFS, FIRMWARE, SCHLUESSEL, SICHER]) if (!existsSync(d)) throw new Error(`fehlt: ${d}`);
// wiederherstellung: Partition und Lage des FIT des Wiederherstellungssystems (ab S3); W4 macht es zusätzlich
// unbrauchbar, damit dort weiterhin "kein startfähiges System und keine Wiederherstellung" geprüft wird.
setzeZiel({ version: VERSION, profil: 'qemu-aarch64', abbild: ABBILD, rootfs: ROOTFS, marke: 'TVS-UBOOT', bootlader: 'U-Boot', update: 'ab-uboot', steuerung: 'roh', kernelVersatz: 82 * MIB,
  wiederherstellung: { partition: 6, fitVersatz: 10 * MIB } });
Maschine.firmware = DIST;
const lauf = new Lauf(values.lauf ?? `arm64-${Date.now()}`, { version: VERSION, abbild: ABBILD });
const ram = Number(values.ram);
const beginn = Date.now();
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
lauf.messungen.abbild = { disk: sha(ABBILD), rootfs: sha(ROOTFS), firmware: sha(FIRMWARE), schluessel_dtb: sha(SCHLUESSEL) };
lauf.messungen.rechnerlast_beginn = await rechnerlast();
console.log(`Lauf ${lauf.name}, Abbild ${lauf.messungen.abbild.disk}, U-Boot ${lauf.messungen.abbild.firmware}`);

// ---------- Grundfunktionen über die Startkette ----------
async function teilGrund() {
  const m = new Maschine(lauf, 'a-arm64', { ram, schicht: lauf.schicht('arm64') });
  await lauf.schritt('A Start', async () => {
    const k = await startWarten(lauf, m, 'A ARM64 Kaltstart über U-Boot');
    const module = k.start.module ?? {};
    const nicht = Object.entries(module).filter(([, v]) => /nicht bereit/.test(v));
    lauf.pruefe('A Profil qemu-aarch64, alle zehn Schnittstellen bereit (ab 0.10 mit Empfang, simulierte Anlage)', k.start.profil === 'qemu-aarch64' && Object.keys(module).length === 10 && !nicht.length && module.empfang === 'simuliert',
      JSON.stringify(module));
    lauf.pruefe('A Bootlader U-Boot mit FIT-Signatur, Aktualisierung A/B aktiv', module.bootloader === 'uboot-fit' && module.update === 'ab-uboot' && module.anzeige === 'drm' && module.eingabe === 'evdev');
    const text = m.text();
    const z = grubZeilen(m);
    lauf.pruefe('A U-Boot startet System A ohne Probestart, Bootsteuerung aus der Hauptkopie', z.length === 1 && z[0].ziel === 'A' && z[0].probe === '' && z[0].modus === 'normal' && z[0].steuer === 'haupt',
      JSON.stringify(z));
    lauf.pruefe('A Signatur des Kernels (RSA-3072, Schlüssel tvs-start) von U-Boot geprüft', SIGNATUR_OK.test(text), /Verifying Hash Integrity[^\n]*/.exec(text)?.[0] ?? 'keine Meldung');
    const kopf = readFileSync(ROOTFS).length > 0 && /U-Boot 2026\.01/.test(text);
    lauf.pruefe('A Firmware U-Boot 2026.01 in qemu-system-aarch64, keine Panik', kopf && (m.qemuPids?.length ?? 0) > 0 && !/Kernel panic|Oops/.test(text),
      `QEMU-PID ${m.qemuPids?.join(',')}`);
    // Ab S3 logische Partition 5 (MBR mit erweiterter Partition); bis 0.9.0-R1 Partition 4.
    lauf.pruefe('A Datenpartition (Partition 5) eingehängt', /TVS:daten \{"geraet":"\/dev\/vda5"/.test(text));
    const wz = m.ereignisse().find((e) => e.name === 'wurzel')?.daten;
    lauf.pruefe('A Wurzeldateisystem über dm-verity ("system", nur lesbar), Root-Hash aus dem signierten FIT',
      wz?.dm === 'system' && wz.modus === 'ro' && /^[0-9a-f]{64}$/.test(wz.verity_wurzel ?? '') && z[0]?.folge === '800', JSON.stringify(wz));
    lauf.pruefe('A Anti-Rollback: Mindestzähler beim ersten bestätigten Start auf 799 angehoben (Folge 800, N-1)',
      startzeile('zaehler alt=0 neu=799').test(text) && z[0]?.min === '799', `${/TVS-UBOOT zaehler[^\n]*/.exec(text)?.[0] ?? 'keine Anhebung'}; Startzeile folge=${z[0]?.folge} min=${z[0]?.min}`);
    const w = m.ereignisse().find((e) => e.name === 'wache' && e.daten?.ereignis === 'start')?.daten ?? await m.warteAuf('wache', (d) => d.ereignis === 'start', 120000);
    lauf.pruefe('A Watchdog aktiv (i6300esb am PCI-Bus)', w?.zeit_gesetzt === 1 && w.zeit_s === 20, JSON.stringify(w));
    const f = m.ereignisse().filter((e) => e.name === 'darstellung_faehigkeit').pop()?.daten;
    lauf.messungen.faehigkeit = f;
    lauf.notiz(`A Darstellung: ${k.darstellung.name} (${k.darstellung.quelle}), höchste mögliche ${f?.hoechste}; bereit nach ${k.bereit.uptime_ms} ms Gastzeit`);
    await warte(1000);
    const bild = await m.foto('a01-start');
    const inhalt = bildinhalt(bild);
    lauf.pruefe('A grafische Oberfläche sichtbar, 1280x720 (virtio-gpu)', bild.breite === 1280 && bild.hoehe === 720 && inhalt.anteil > 0.1, `${(inhalt.anteil * 100).toFixed(1)} % Inhalt`);
  });

  await lauf.schritt('B Eingabe', async () => {
    await zurStartseite(m);
    const lat = [];
    for (const [q, f] of [['right', 'rechts'], ['right', 'rechts'], ['down', 'runter'], ['left', 'links'], ['left', 'links'], ['up', 'hoch']]) lat.push(await latenzTaste(m, q, f));
    const fokus = m.ereignisse().filter((e) => e.name === 'fokus').pop()?.daten;
    lauf.pruefe('B Pfeiltasten bewegen den Fokus (Rundgang zurück auf Kachel 0)', fokus?.index === 0, JSON.stringify(fokus));
    await startKachel(m, 'medien');
    const w = [await wechselTaste(m, 'ret', 'ok', 'medien'), await wechselTaste(m, 'esc', 'zurueck', 'start')];
    lauf.messungen.latenz = { fokus: lat, wechsel: w };
    lauf.pruefe('B OK öffnet, Zurück kehrt um', w.length === 2,
      `Taste bis Bild p95 ${p95(lat.map((x) => x.ms))} ms (Eingang ${p95(lat.map((x) => x.eingang_ms))} ms, Bildaufbau ${p95(lat.map((x) => x.bild_ms))} ms), Wechsel ${w.map((x) => x.ms).join('/')} ms`);
  });

  await lauf.schritt('C Einstellungen über Neustart', async () => {
    await oeffneEinstellungen(m);
    await m.taste('right', 'rechts');
    const e = await m.warteAuf('einstellung', (d) => d.schluessel === 'sprache');
    lauf.pruefe('C Sprache umgestellt und beständig gespeichert', e.bestaendig === 1 && e.gespeichert === 1, JSON.stringify(e));
    await zurStartseite(m);
    await m.befehl('system_reset');
    await m.warteAuf('start', () => true, 300000);
    const g = await m.warteAuf('einstellungen', () => true, 300000);
    await m.warteAuf('bereit', () => true, 300000);
    lauf.pruefe('C nach Neustart (wieder über U-Boot) aus der Datei geladen', g.quelle === 'datei' && g.werte.sprache === e.wert && grubZeilen(m).length === 2, JSON.stringify(g));
  });

  await lauf.schritt('D Netzwerk', async () => {
    await zurStartseite(m);
    await startKachel(m, 'netzwerk');
    await m.taste('ret', 'ok');
    const n = await m.warteAuf('netz', (x) => x.verbunden === 1, 60000);
    lauf.pruefe('D Netzwerk aus dem Kernel: eth0 per DHCP', n.schnittstelle === 'eth0' && /^10\.0\.2\./.test(n.ipv4 ?? '') && n.dhcp === 1, JSON.stringify(n));
    await m.taste('esc', 'zurueck');
  });

  await lauf.schritt('E Medien', async () => {
    const liste = await oeffneMediathek(m);
    const s = await spiele(m, liste, 'film-mpeg4-aac.mp4');
    const mess = await m.warteAuf('wiedergabe_mess', (d) => d.bilder > 10 && d.position_ms > 4000, 90000);
    lauf.messungen.film = mess;
    lauf.pruefe('E Film auf ARM64 dekodiert: Bild und Ton', s.ereignis === 'start' && s.video === 'mpeg4' && mess.bilder > 10 && mess.ton_rahmen > 48000,
      `${mess.bilder} Bilder, ${mess.verworfen} verworfen, CPU ${mess.cpu_prozent} %, RSS ${mess.rss_kb} kB`);
    await m.foto('e01-film');
    await m.taste('esc', 'zurueck');
    const f = await spiele(m, liste, 'musik-flac.flac');
    await m.warteAuf('wiedergabe_mess', (d) => d.position_ms > 2500, 60000);
    lauf.pruefe('E FLAC gestartet', f.ereignis === 'start' && f.ton === 'flac', JSON.stringify(f));
    await m.taste('esc', 'zurueck');
  });
  await m.beenden();

  const wav = join(lauf.ordner, 'a-arm64-ton.wav');
  const folge = existsSync(wav) ? tonFolge(toene(readFileSync(wav), [440, 660, 880, 1000]).fenster) : [];
  const sek = (f) => folge.filter((x) => x.ton === f).reduce((a, x) => a + x.fenster, 0) * 0.5;
  lauf.pruefe('E Tonausgang: 1000 Hz des Films und 660 Hz des FLAC hörbar', sek(1000) >= 3 && sek(660) >= 2, `1000 Hz ${sek(1000)} s, 660 Hz ${sek(660)} s`);
}

// ---------- Verifizierter Start ----------
// V1: über ein gültig signiertes Paket kommt ein Kernel mit fremder Signatur auf B (zweite Schutzstufe).
// V2, V3: ein Angreifer schreibt ein System mit manipuliertem bzw. unsigniertem Kernel direkt auf B und setzt einen
//         Probestart; V4: dasselbe für die aktive Partition B (fremd signiert). U-Boot darf keinen davon starten.
async function teilStartkette() {
  const B = partitionOrt(3), P1 = partitionOrt(1);
  const pakete = Object.fromEntries(['kernel-fremd', 'kernel-manipuliert', 'kernel-unsigniert'].map((a) => [a, medium(lauf, a, `${VERSION}-${a}`)]));

  const m1 = new Maschine(lauf, 'v1-kernel-fremd-update', { ram, schicht: lauf.schicht('v1'), medium: pakete['kernel-fremd'] });
  await lauf.schritt('V1 Update mit fremd signiertem Kernel', async () => {
    await startWarten(lauf, m1, 'V1 Kaltstart');
    await installiereUeberUi(m1);
    const f = await m1.warteAuf('update_phase', (d) => d.phase === 'fertig' || d.phase === 'fehler', 900000);
    lauf.pruefe('V1 Paket selbst gültig signiert: wird geschrieben (Prüfung des Kernels erst durch U-Boot)', f.phase === 'fertig', JSON.stringify(f));
    const r = await m1.warteAuf('update', (d) => d.ereignis === 'rueckfall', 600000);
    await m1.warteAuf('bereit', () => true, 300000);
    const t = m1.text();
    lauf.pruefe('V1 U-Boot verweigert den fremd signierten Kernel auf B, Probestart abgebrochen, A läuft weiter',
      ABGEWIESEN.test(t) && startzeile('kernel_fehlt ziel=B').test(t) && r.slot === 'A' && r.art === 'probestart' && !linuxAuf(m1, 'B'),
      `U-Boot: ${ABGEWIESEN.exec(t)?.[0] ?? 'keine Abweisung'}; ${JSON.stringify(r)}`);
  });
  await m1.beenden();

  for (const [kennung, art, zustand, erwartet] of [
    ['V2', 'kernel-manipuliert', 'probe=B probe_rest=3 rueckfall=0 aktiv=A gut_A=1', 'probestart'],
    ['V3', 'kernel-unsigniert', 'probe=B probe_rest=3 rueckfall=0 aktiv=A gut_A=1', 'probestart'],
    ['V4', 'kernel-fremd', 'aktiv=B gut_A=1 gut_B=1 zaehler=0', 'fehlstarts'],
  ]) {
    const pfad = lauf.schicht(kennung.toLowerCase());
    lauf.notiz(schicht('einspielen', pfad, B, pakete[art], MIB, 96 * MIB));
    lauf.notiz(schicht('steuerblock', pfad, P1, zustand, 'beide'));
    const m = new Maschine(lauf, `${kennung.toLowerCase()}-${art}-direkt`, { ram, schicht: pfad });
    await lauf.schritt(`${kennung} ${art} direkt auf B`, async () => {
      await m.start();
      const st = await m.warteAuf('update', (d) => d.ereignis === 'start', 600000);
      const r = await m.warteAuf('update', (d) => d.ereignis === 'rueckfall', 60000);
      await m.warteAuf('bereit', () => true, 300000);
      const t = m.text();
      const z = grubZeilen(m);
      lauf.pruefe(`${kennung} ${art} auf B (${zustand.split(' ')[0]}): U-Boot startet ihn nicht, startet das gültige A`,
        ABGEWIESEN.test(t) && startzeile('kernel_fehlt ziel=B').test(t) && z[z.length - 1]?.ziel === 'A' && !linuxAuf(m, 'B') && st.slot === 'A' && st.version === VERSION && r.art === erwartet,
        `Startzeilen ${z.map((x) => x.ziel).join(',')}; U-Boot: ${ABGEWIESEN.exec(t)?.[0] ?? 'keine Abweisung'}; ${JSON.stringify(r)}`);
      lauf.pruefe(`${kennung}: B gilt danach nicht mehr als gut`, st.gut_B === '', JSON.stringify(st));
    });
    await m.beenden();
  }
}

// ---------- Härtung (0.9.0-Entwicklung): dm-verity, signierter Devicetree und Angaben, Anti-Rollback ----------
// Jeder Fall greift an wie jemand mit Schreibzugriff auf den Datenträger (direkt auf B bzw. A geschrieben, Bootsteuerung
// gesetzt). Der Zählerspeicher gehört zur Maschine; er bleibt über Neustarts derselben Schreibschicht erhalten.
const sicherPfad = (pfad) => pfad.replace(/\.qcow2$/, '-sicher.qcow2');
async function ersterStart(m, bezeichnung) {
  // Bestätigter Start von A: hebt den Mindestzähler auf 799 (Folge 800, N-1).
  await startWarten(lauf, m, bezeichnung);
  await m.beenden();
}
async function teilHaertung() {
  const A = partitionOrt(2), B = partitionOrt(3), P1 = partitionOrt(1);
  const paket = (art, folge) => medium(lauf, art, `0.9.0-${art}`, folge);
  const pakete = {
    'system-manipuliert': paket('system-manipuliert'), 'dtb-manipuliert': paket('dtb-manipuliert'),
    'angabe-manipuliert': paket('angabe-manipuliert'), veraltet: paket('veraltet', 790), gut: paket('gut', 801), 'veraltet-799': paket('veraltet', 799),
  };
  for (const [kennung, art, zustand, muster, text, erwartet, ziehe] of [
    ['H1', 'system-manipuliert', 'probe=B probe_rest=3 rueckfall=0 aktiv=A gut_A=1', VERITY_FEHLER,
      'Dateisystem nach dem Signieren verändert: Kernel startet, dm-verity erkennt den Block, B kommt nicht bis zum System, Rückfall auf A', 'probestart', false],
    ['H2', 'dtb-manipuliert', 'probe=B probe_rest=3 rueckfall=0 aktiv=A gut_A=1', /Bad hash value for 'hash-1' hash node in 'fdt'/,
      'Devicetree im signierten FIT verändert: U-Boot startet B nicht', 'probestart', true],
    ['H3', 'angabe-manipuliert', 'probe=B probe_rest=3 rueckfall=0 aktiv=A gut_A=1', /Failed to verify required signature 'key-tvs-start'/,
      'signierte Angabe tvs,folge verändert: U-Boot startet B nicht', 'probestart', true],
    ['H4', 'veraltet', 'aktiv=B gut_A=1 gut_B=1 zaehler=0', startzeile('veraltet ziel=B folge=790 min=799'),
      'älteres, gültig signiertes System (Folge 790) als aktiv gesetzt: Anti-Rollback, U-Boot startet es nicht, Wechsel auf A', 'fehlstarts', true],
  ]) {
    const pfad = lauf.schicht(`haertung-${kennung.toLowerCase()}`);
    const m0 = new Maschine(lauf, `${kennung.toLowerCase()}-erststart`, { ram, schicht: pfad });
    await lauf.schritt(`${kennung} Vorbereitung`, () => ersterStart(m0, `${kennung} erster Start (Zähler)`));
    lauf.notiz(schicht('einspielen', pfad, B, pakete[art], MIB, 96 * MIB));
    lauf.notiz(schicht('steuerblock', pfad, P1, zustand, 'beide'));
    const m = new Maschine(lauf, `${kennung.toLowerCase()}-${art}`, { ram, schicht: pfad });
    await lauf.schritt(`${kennung} ${art}`, async () => {
      await m.start();
      const st = await m.warteAuf('update', (d) => d.ereignis === 'start', 900000);
      const r = await m.warteAuf('update', (d) => d.ereignis === 'rueckfall', 60000);
      await m.warteAuf('bereit', () => true, 300000);
      const t = m.text();
      const z = grubZeilen(m);
      const ubootAbweisung = ziehe ? startzeile('kernel_fehlt ziel=B').test(t) : true;
      lauf.pruefe(`${kennung} ${text}`,
        muster.test(t) && ubootAbweisung && z[z.length - 1]?.ziel === 'A' && !linuxAuf(m, 'B') && st.slot === 'A' && r.art === erwartet,
        `Startzeilen ${z.map((x) => `${x.ziel}(${x.folge ?? '-'}/${x.min ?? '-'})`).join(',')}; Befund: ${muster.exec(t)?.[0] ?? 'keiner'}; ${JSON.stringify(r)}`);
      lauf.pruefe(`${kennung}: B gilt danach nicht mehr als gut`, st.gut_B === '', JSON.stringify(st));
    });
    await m.beenden();
  }

  // H5: Mindestzähler steigt erst nach bestätigtem Betrieb einer neuen Version (N-1), danach ist das Ältere gesperrt.
  const p5 = lauf.schicht('haertung-h5');
  const m5 = new Maschine(lauf, 'h5-zaehler-update', { ram, schicht: p5, medium: pakete.gut });
  await lauf.schritt('H5 Zähler über ein Update', async () => {
    await startWarten(lauf, m5, 'H5 Kaltstart');
    await installiereUeberUi(m5);
    const f = await m5.warteAuf('update_phase', (d) => d.phase === 'fertig' || d.phase === 'fehler', 900000);
    const ab = m5.text().length;
    await m5.warteText(startzeile('ziel=B probe=B'), 300000, ab);
    const be = await m5.warteAuf('update', (d) => d.ereignis === 'bestaetigt', 300000);
    const probe = grubZeilen(m5).filter((x) => x.ziel === 'B').pop();
    lauf.pruefe('H5 während des Probestarts von 801 bleibt der Zähler bei 799 (Rückfall auf 800 möglich)',
      f.phase === 'fertig' && probe?.folge === '801' && probe?.min === '799' && be.slot === 'B', `Probestart folge=${probe?.folge} min=${probe?.min}`);
    // Bestätigung ist geschrieben (Ereignis nach dem Schreiben der Bootsteuerung); harter Neustart wie Stromausfall
    await warte(3000);
    const ab2 = m5.text().length;
    await m5.befehl('system_reset');
    // Auf die vollständige Startzeile warten (bis min=… und Zeilenende). Bis rel-arm64-1 (0.9.0-beta.1) wurde schon nach
    // "ziel=B probe= " ausgewertet; die Zeile war dann noch nicht ganz übertragen und grubZeilen() lieferte die vorige
    // Startzeile (min=799), obwohl U-Boot min=800 meldete (Wettlauf im Prüfverfahren, wie W4 in abnahme-p4-03).
    await m5.warteText(new RegExp(`${startzeile('ziel=B probe= ').source}[^\\n]*min=\\d+\\s*\\n`), 300000, ab2);
    const neu = m5.text().slice(ab2);
    const z = grubZeilen(m5).pop();
    lauf.pruefe('H5 nach Bestätigung hebt U-Boot den Zähler auf 800 (Vorgänger 800 bleibt startbar)',
      startzeile('zaehler alt=799 neu=800').test(neu) && z?.folge === '801' && z?.min === '800', `${/TVS-UBOOT zaehler[^\n]*/.exec(neu)?.[0] ?? 'keine Anhebung'}; folge=${z?.folge} min=${z?.min}`);
    await m5.warteAuf('bereit', () => true, 300000);
  });
  await m5.beenden();
  lauf.notiz(schicht('einspielen', p5, A, pakete['veraltet-799'], MIB, 96 * MIB));
  lauf.notiz(schicht('steuerblock', p5, P1, 'aktiv=A gut_A=1 gut_B=1 zaehler=0', 'beide'));
  const m5b = new Maschine(lauf, 'h5-veraltet-auf-a', { ram, schicht: p5 });
  await lauf.schritt('H5 älteres System nach dem Anheben', async () => {
    await m5b.start();
    const st = await m5b.warteAuf('update', (d) => d.ereignis === 'start', 900000);
    await m5b.warteAuf('bereit', () => true, 300000);
    const t = m5b.text();
    lauf.pruefe('H5 System mit Folge 799 auf A als aktiv gesetzt: nach dem Anheben gesperrt, U-Boot startet B (801)',
      startzeile('veraltet ziel=A folge=799 min=800').test(t) && st.slot === 'B' && !linuxAuf(m5b, 'A'),
      `${/TVS-UBOOT veraltet[^\n]*/.exec(t)?.[0] ?? 'keine Sperre'}; ${JSON.stringify(st)}`);
  });
  await m5b.beenden();

  // H6: beide Kopien des Zählerspeichers beschädigt: sicherer Halt, keine Schleife, kein Start ohne Zähler.
  const p6 = lauf.schicht('haertung-h6');
  lauf.notiz(schicht('sicher', sicherPfad(p6), wslPfad(SICHER), 'beschaedigt'));
  const m6 = new Maschine(lauf, 'h6-zaehlerspeicher-kaputt', { ram, schicht: p6 });
  await lauf.schritt('H6 Zählerspeicher beschädigt', async () => {
    await m6.start();
    await m6.warteText(startzeile('zaehlerspeicher_ungueltig'), 300000);
    await m6.warteText(startzeile('kein_system'), 60000);
    const vorher = (m6.text().match(/TVS-UBOOT /g) ?? []).length;
    await warte(60000);
    const nachher = (m6.text().match(/TVS-UBOOT /g) ?? []).length;
    lauf.pruefe('H6 beide Kopien des Mindestzählers ungültig: U-Boot startet nichts und hält ohne Schleife an',
      vorher === nachher && !/Linux version|TVS:start /.test(m6.text()) && m6.code === undefined, `${vorher} U-Boot-Zeilen vor, ${nachher} nach 60 s`);
  });
  await m6.beenden();
}

// ---------- S3: Installation, Wiederherstellungssystem, Werkseinstellungen ----------
// Installationsmedium (installation.img, os/bauhost/installation-medium.sh) als zweites virtio-Laufwerk. Leerer
// Datenträger: 256 MiB Nullen als Grundabbild der Schreibschicht. Bedienung nur über simulierte Tasten.
const MEDIEN_ORT = process.env.TVS_MEDIEN_ORT || '/opt/tvsmart/laeufe';
const WH = { teil: 6, fit: 10 * MIB };
function installationsmedium(art) {
  const pfad = `${MEDIEN_ORT}/${lauf.name}/installation-${art}.img`;
  lauf.notiz(wslSkript('installation-medium.sh', [wslPfad(DIST), pfad, VERSION, '800', art]).trim());
  return pfad;
}
function leereSchicht(name) {
  const pfad = lauf.schicht(name);
  const basis = pfad.replace(/[^/]+$/, 'leer-256m.img');
  lauf.notiz(schicht('leer', basis, 256 * MIB));
  lauf.notiz(wslSkript('overlay.sh', [basis, pfad]).trim());
  return pfad;
}
const shaBereich = (datei, ort, laenge) => {
  const b = Buffer.alloc(laenge);
  const fd = openSync(datei, 'r'); readSync(fd, b, 0, laenge, ort); closeSync(fd);
  return createHash('sha256').update(b).digest('hex');
};
// Menüpunkt wählen (hoch/runter) und mit OK öffnen
async function whWaehle(m, punkt) {
  let menue = await m.warteAuf('wh_menue', () => true, 900000);
  for (let i = 0; i < 4 && menue.auswahl !== punkt; i++) {
    await m.taste('down', 'runter');
    menue = await m.warteAuf('wh_menue', () => true, 20000);
  }
  if (menue.auswahl !== punkt) throw new Error(`Menüpunkt ${punkt} nicht erreichbar (${menue.punkte})`);
  await m.taste('ret', 'ok');
}
// Frage beantworten: ja = einmal rechts (Vorgabe ist "nein"), dann OK
async function whAntworte(m, ja) {
  await m.warteAuf('wh_frage', () => true, 20000);
  if (ja) {
    await m.taste('right', 'rechts');
    await m.warteAuf('wh_frage', (d) => d.wahl === 'ja', 20000);
  }
  await m.taste('ret', 'ok');
  return m.warteAuf('wh_antwort', () => true, 20000);
}
const whErgebnis = (m, aktion, ms = 900000) => m.warteAuf('wh_ergebnis', (d) => d.aktion === aktion && d.ergebnis !== 'geprueft', ms);
const keinLinux = (m) => !/Linux version|TVS:start |TVS:wiederherstellung /.test(m.text());

async function teilInstallation() {
  const A = partitionOrt(2), P6 = partitionOrt(WH.teil), P5 = partitionOrt(5);
  const werk = shaBereich(ABBILD, P5, 16 * MIB);
  lauf.messungen.daten_ab_werk = werk;
  const med = Object.fromEntries(['gut', 'wh-unsigniert', 'paket-pruefsumme', 'paket-fremd', 'vorlage-manipuliert', 'rueckschritt'].map((a) => [a, installationsmedium(a)]));

  // WH1, F1, F2, WH2: ein Gerät mit Einstellungen; A und B unbrauchbar, Wiederherstellung auf Partition 6 gültig.
  const p = lauf.schicht('wh-geraet');
  const m0 = new Maschine(lauf, 'wh0-vorbereitung', { ram, schicht: p });
  let sprache;
  await lauf.schritt('WH Vorbereitung', async () => {
    await startWarten(lauf, m0, 'WH Kaltstart');
    await oeffneEinstellungen(m0);
    await m0.taste('right', 'rechts');
    sprache = await m0.warteAuf('einstellung', (d) => d.schluessel === 'sprache');
    await zurStartseite(m0);
  });
  await m0.beenden();
  lauf.notiz(schicht('schreibe', p, A + 82 * MIB, 2 * MIB, 'null'));
  const m1 = new Maschine(lauf, 'wh1-wiederherstellung', { ram, schicht: p, medium: med.gut });
  let z0;
  await lauf.schritt('WH1 Start der Wiederherstellung', async () => {
    await m1.start();
    z0 = await m1.warteAuf('wiederherstellung', (d) => d.ereignis === 'zustand', 900000);
    const t = m1.text();
    lauf.pruefe('WH1 A und B nicht startfähig: U-Boot startet die signierte Wiederherstellung von Partition 6 (quelle=intern)',
      startzeile('kernel_fehlt ziel=A').test(t) && startzeile('wiederherstellung quelle=intern').test(t) && SIGNATUR_OK.test(t.slice(t.search(startzeile('kernel_fehlt ziel=A'))))
        && z0.quelle === 'intern' && !/TVS:start /.test(t), `${/TVS-UBOOT wiederherstellung[^\n]*/.exec(t)?.[0] ?? 'keine Startzeile'}`);
    lauf.pruefe('WH1 Wiederherstellung meldet den Zustand (Medium erkannt, Tabelle wie Vorlage, A nicht mehr gut)',
      z0.medium === 1 && z0.tabelle === 'gleich' && z0.gut_A === '' && z0.minfolge === 799 && /^[0-9a-f]{64}$/.test(z0.daten_sha), JSON.stringify(z0));
  });
  await lauf.schritt('F1 Werkseinstellungen ohne Bestätigung', async () => {
    await whWaehle(m1, 'werkseinstellungen');
    const a = await whAntworte(m1, false);
    const e = await whErgebnis(m1, 'werkseinstellungen', 60000);
    lauf.pruefe('F1 Werkseinstellungen abgelehnt (Vorgabe "nein"): Datenpartition unverändert',
      a.wahl === 'nein' && e.ergebnis === 'abgebrochen' && e.daten_sha === z0.daten_sha && z0.daten_sha !== werk, `vorher ${z0.daten_sha.slice(0, 12)}, nachher ${e.daten_sha.slice(0, 12)}`);
  });
  let f2;
  await lauf.schritt('F2 Werkseinstellungen mit Bestätigung', async () => {
    await whWaehle(m1, 'werkseinstellungen');
    const a = await whAntworte(m1, true);
    f2 = await whErgebnis(m1, 'werkseinstellungen', 120000);
    lauf.pruefe('F2 Werkseinstellungen bestätigt: Datenpartition wieder im Zustand ab Werk',
      a.wahl === 'ja' && f2.ergebnis === 'fertig' && f2.daten_sha === werk, `ab Werk ${werk.slice(0, 12)}, jetzt ${f2.daten_sha?.slice(0, 12)}`);
  });
  await lauf.schritt('WH2 Installieren vom Medium', async () => {
    await whWaehle(m1, 'installieren');
    const a = await whAntworte(m1, true);
    const e = await whErgebnis(m1, 'installieren');
    const ab = m1.text().length;
    await m1.warteText(startzeile('ziel=A probe='), 600000, ab);
    const st = await m1.warteAuf('update', (d) => d.ereignis === 'start', 600000);
    const g = await m1.warteAuf('einstellungen', () => true, 300000);
    await m1.warteAuf('bereit', () => true, 300000);
    lauf.pruefe('WH2 Installieren bestätigt: A neu geschrieben und gegen die Signatur kontrolliert, Datenpartition dabei unverändert',
      a.frage === 'installieren' && e.ergebnis === 'fertig' && e.daten_sha === f2?.daten_sha, JSON.stringify(e));
    lauf.pruefe('WH2 danach startet U-Boot A normal, System bereit; Einstellungen auf Vorgabe (nach F2)',
      st.slot === 'A' && st.modus === 'normal' && st.gut_A === '1' && grubZeilen(m1).pop()?.modus === 'normal' && g.quelle !== 'datei' && g.werte?.sprache !== sprache?.wert,
      `${JSON.stringify(st)}; Einstellungen ${JSON.stringify(g)}`);
  });
  await m1.beenden();

  // WH3: Wiederherstellung nach dem Signieren verändert (erster Block des ext4), A unbrauchbar: dm-verity hält an.
  const p3 = lauf.schicht('wh3-manipuliert');
  lauf.notiz(schicht('schreibe', p3, A + 82 * MIB, 2 * MIB, 'null'));
  lauf.notiz(schicht('schreibe', p3, P6, 512, 'muster'));
  const m3 = new Maschine(lauf, 'wh3-manipuliert', { ram, schicht: p3 });
  await lauf.schritt('WH3 Wiederherstellung manipuliert', async () => {
    await m3.start();
    await m3.warteText(startzeile('wiederherstellung quelle=intern'), 900000);
    await m3.warteText(VERITY_FEHLER, 300000);
    await warte(5000);
    const vorher = (m3.text().match(/TVS-UBOOT /g) ?? []).length;
    await warte(60000);
    const t = m3.text();
    const nachher = (t.match(/TVS-UBOOT /g) ?? []).length;
    lauf.pruefe('WH3 Byte im Dateisystem der Wiederherstellung verändert: dm-verity erkennt es, Halt ohne Neustart-Schleife',
      VERITY_FEHLER.test(t) && !/TVS:wiederherstellung /.test(t) && vorher === nachher && m3.code === undefined,
      `${VERITY_FEHLER.exec(t)?.[0] ?? 'kein Befund'}; U-Boot-Zeilen ${vorher}/${nachher}`);
  });
  await m3.beenden();

  // WH4: Wiederherstellung mit unsigniertem FIT, kein Medium: nichts startet.
  const p4 = lauf.schicht('wh4-unsigniert');
  lauf.notiz(schicht('schreibe', p4, A + 82 * MIB, 2 * MIB, 'null'));
  lauf.notiz(schicht('einspielen', p4, P6, med['wh-unsigniert'], MIB, 24 * MIB));
  const m4 = new Maschine(lauf, 'wh4-unsigniert', { ram, schicht: p4 });
  await lauf.schritt('WH4 Wiederherstellung unsigniert', async () => {
    await m4.start();
    await m4.warteText(startzeile('kein_system'), 900000);
    await warte(30000);
    const t = m4.text();
    lauf.pruefe('WH4 unsignierte Wiederherstellung ohne Medium: U-Boot verweigert sie, kein_system, kein Linux',
      startzeile('wh_fehlt quelle=intern').test(t) && startzeile('wh_fehlt quelle=medium').test(t) && /Failed to verify required signature|Bad hash value|required signature/.test(t) && keinLinux(m4),
      `${(t.match(/TVS-UBOOT [^\n]*/g) ?? []).slice(-4).join(' | ')}`);
  });
  await m4.beenden();

  // I1: Erstinstallation auf einen leeren Datenträger
  const pi1 = leereSchicht('i1-leer');
  const mi1 = new Maschine(lauf, 'i1-erstinstallation', { ram, schicht: pi1, medium: med.gut });
  await lauf.schritt('I1 Erstinstallation', async () => {
    await mi1.start();
    const z = await mi1.warteAuf('wiederherstellung', (d) => d.ereignis === 'zustand', 900000);
    lauf.pruefe('I1 leerer Datenträger: U-Boot startet die Wiederherstellung vom Medium (quelle=medium)',
      z.quelle === 'medium' && z.tabelle === 'keine' && z.medium === 1 && startzeile('wh_fehlt quelle=intern').test(mi1.text()), JSON.stringify(z));
    await whWaehle(mi1, 'installieren');
    const a = await whAntworte(mi1, true);
    const e = await whErgebnis(mi1, 'erstinstallation');
    const ab = mi1.text().length;
    await mi1.warteText(startzeile('ziel=A probe='), 600000, ab);
    const st = await mi1.warteAuf('update', (d) => d.ereignis === 'start', 600000);
    await mi1.warteAuf('bereit', () => true, 300000);
    const t = mi1.text().slice(ab);
    lauf.pruefe('I1 nach Bestätigung eingerichtet (Tabelle, Steuerung, Wiederherstellung, A, Daten); A startet normal, Daten auf Partition 5',
      a.frage === 'erstinstallation' && e.ergebnis === 'fertig' && e.daten_sha === werk && st.slot === 'A' && st.modus === 'normal'
        && /TVS:daten \{"geraet":"\/dev\/vda5"/.test(t) && startzeile('zaehler alt=0 neu=799').test(t), `${JSON.stringify(e)}; ${JSON.stringify(st)}`);
  });
  await mi1.beenden();
  // Nach der Installation muss die Wiederherstellung intern liegen: A unbrauchbar machen, ohne Medium starten.
  lauf.notiz(schicht('schreibe', pi1, A + 82 * MIB, 2 * MIB, 'null'));
  const mi1b = new Maschine(lauf, 'i1-wiederherstellung-intern', { ram, schicht: pi1 });
  await lauf.schritt('I1 Wiederherstellung nach der Erstinstallation', async () => {
    await mi1b.start();
    const z = await mi1b.warteAuf('wiederherstellung', (d) => d.ereignis === 'zustand', 900000);
    lauf.pruefe('I1 installierte Wiederherstellung (Partition 6) startet ohne Medium', z.quelle === 'intern' && z.medium === 0 && z.minfolge === 799, JSON.stringify(z));
  });
  await mi1b.beenden();

  // I2: leerer Datenträger, Wiederherstellung auf dem Medium unsigniert
  const pi2 = leereSchicht('i2-leer');
  const mi2 = new Maschine(lauf, 'i2-medium-unsigniert', { ram, schicht: pi2, medium: med['wh-unsigniert'] });
  await lauf.schritt('I2 Medium mit unsigniertem FIT', async () => {
    await mi2.start();
    await mi2.warteText(startzeile('kein_system'), 900000);
    await warte(30000);
    lauf.pruefe('I2 unsigniertes Wiederherstellungs-FIT auf dem Medium: U-Boot startet nichts (kein_system)',
      startzeile('wh_fehlt quelle=medium').test(mi2.text()) && keinLinux(mi2) && mi2.code === undefined);
  });
  await mi2.beenden();

  // I3–I5: Abweisung in der Wiederherstellung vor dem ersten Schreibzugriff; der Datenträger bleibt unverändert.
  for (const [kennung, art, grund, text, sicher] of [
    ['I3', 'paket-pruefsumme', 'update_pruefsumme', 'Systempaket nach dem Signieren verändert', null],
    ['I3b', 'paket-fremd', 'update_schluessel', 'Systempaket mit fremdem Schlüssel signiert', null],
    ['I4', 'vorlage-manipuliert', 'update_pruefsumme', 'Tabellenvorlage nach dem Signieren verändert', null],
    ['I5', 'rueckschritt', 'update_rueckschritt', 'Systempaket mit Folge 700 unter dem Mindestzähler 799', 799],
  ]) {
    const pf = leereSchicht(`${kennung.toLowerCase()}-leer`);
    if (sicher) lauf.notiz(schicht('sicher', sicherPfad(pf), wslPfad(SICHER), 'zaehler', sicher));
    const mf = new Maschine(lauf, `${kennung.toLowerCase()}-${art}`, { ram, schicht: pf, medium: med[art] });
    await lauf.schritt(`${kennung} ${art}`, async () => {
      await mf.start();
      const z = await mf.warteAuf('wiederherstellung', (d) => d.ereignis === 'zustand', 900000);
      await whWaehle(mf, 'installieren');
      await whAntworte(mf, true);
      const e = await whErgebnis(mf, 'erstinstallation');
      await warte(2000);
      lauf.pruefe(`${kennung} ${text}: abgewiesen (${grund})`, e.ergebnis === 'abgewiesen' && e.grund === grund && z.minfolge === (sicher ?? 0), JSON.stringify(e));
    });
    await mf.beenden();
    const b = schicht('belegt', pf, 0, 256 * MIB);
    lauf.pruefe(`${kennung}: nichts auf den Datenträger geschrieben`, b === '0', `${b} Bytes in der Schreibschicht`);
  }
}

const teile = { grund: teilGrund, startkette: teilStartkette, haertung: teilHaertung, update: (l, r) => teilUpdate(l, r), sicherheit: (l, r) => teilSicherheit(l, r), wache: (l, r) => teilWache(l, r), installation: teilInstallation };
const gewaehlt = values.nur ? values.nur.split(',') : Object.keys(teile);
for (const t of gewaehlt) {
  if (!teile[t]) throw new Error(`unbekannter Teil ${t}`);
  console.log(`\n== Teil ${t}`);
  await teile[t](lauf, ram);
}

const bestanden = lauf.pruefungen.filter((p) => p.ergebnis === 'PASS').length;
const ergebnis = {
  lauf: lauf.name, profil: ZIEL.profil, umgebung: 'emulator', geraeteerfolg: false, teile: gewaehlt,
  hinweis: 'QEMU virt aarch64 per TCG auf x86-Wirt, Firmware U-Boot 2026.01. Kein Nachweis für Fernsehgeräte oder TV-SoCs.',
  ram_mb: ram, dauer_s: Math.round((Date.now() - beginn) / 1000), bestanden, gescheitert: lauf.pruefungen.length - bestanden,
  pruefungen: lauf.pruefungen, messungen: lauf.messungen,
};
writeFileSync(join(lauf.ordner, 'protokoll.json'), `${JSON.stringify(ergebnis, null, 2)}\n`);
console.log(`\n${bestanden} PASS, ${ergebnis.gescheitert} FAIL, ${ergebnis.dauer_s} s`);
process.exitCode = ergebnis.gescheitert ? 1 : 0;
