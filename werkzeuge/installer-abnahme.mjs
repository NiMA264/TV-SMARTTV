// Abnahme des USB-Installationsmediums im Emulator (qemu-x86_64): bootet das Installer-Abbild direkt, bedient das
// Menue nur ueber simulierte Fernbedienungstasten (QMP send-key) und wertet die Ereigniszeilen "TVS:..." der
// seriellen Konsole aus. Ein Erfolg hier ist ein Emulatorerfolg, kein Nachweis fuer einen echten Fernseher.
//   node werkzeuge/installer-abnahme.mjs --abbild PFAD\installer-x86_64.img [--lauf NAME] [--ram 512]
//   node werkzeuge/installer-abnahme.mjs --abbild PFAD\disk.img --firmware PFAD\firmware [--lauf NAME]   (ARM64, U-Boot)
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { Lauf, Maschine, kaltstart } from './os-abnahme.mjs';

const { values } = parseArgs({ options: {
  abbild: { type: 'string' }, lauf: { type: 'string' }, ram: { type: 'string' }, firmware: { type: 'string' },
} });
if (!values.abbild) { console.error('--abbild PFAD erforderlich'); process.exit(2); }
const name = values.lauf ?? 'usb-installer-x86';
const ram = Number(values.ram ?? 512);

const lauf = new Lauf(name, { version: '0.10.0', abbild: values.abbild });
const schicht = lauf.schicht('installer');
const m = new Maschine(lauf, 'installer', { ram, schicht, firmware: values.firmware ?? '' });

const istInstallerAnsicht = () => m.ereignisse().some((e) => e.name === 'ansicht' && e.daten && e.daten.name === 'installer');

// Fokus in der senkrechten Menueliste auf einen Index bringen (vom aktuellen Fokus aus).
async function fokusAuf(ziel) {
  let fokus = m.ereignisse().filter((e) => e.name === 'fokus' && e.daten && e.daten.ansicht === 'installer').pop()?.daten.index ?? 0;
  while (fokus < ziel) { await m.taste('down', 'runter'); fokus = (await m.warteAuf('fokus', (d) => d.ansicht === 'installer')).index; }
  while (fokus > ziel) { await m.taste('up', 'hoch'); fokus = (await m.warteAuf('fokus', (d) => d.ansicht === 'installer')).index; }
  return fokus;
}
async function zumMenue() {
  await m.taste('esc', 'zurueck');
  await m.warteAuf('ansicht', (d) => d.name === 'installer');
}

try {
  // 1. Bootet vom Medium, Oberflaeche bereit, Installer-Menue erscheint
  const k = await kaltstart(lauf, m, 'Installer-Medium bootet');
  const menue = m.ereignisse().find((e) => e.name === 'ansicht' && e.daten && e.daten.name === 'installer')?.daten;
  lauf.pruefe('Installationsmenue erscheint direkt im gebooteten System', istInstallerAnsicht() && menue?.elemente === 6,
    menue ? `${menue.elemente} Menuepunkte` : 'keine Installer-Ansicht');
  await m.foto('i01-menue');

  // 2. Fernbedienungsnavigation
  await fokusAuf(1);
  const f1 = m.ereignisse().filter((e) => e.name === 'fokus' && e.daten.ansicht === 'installer').pop()?.daten;
  await fokusAuf(0);
  lauf.pruefe('Fernbedienungsnavigation bewegt den Fokus', f1?.index === 1, `Fokus erreichte Index ${f1?.index}`);

  // 3. Fernseher erkennen (Geraeteidentifikation). Hinweis: baue() loggt das Ereignis vor dem "ansicht"-Ereignis,
  // darum zuerst auf installer_erkennung warten.
  await fokusAuf(0);
  await m.taste('ret', 'ok');
  const erk = await m.warteAuf('installer_erkennung', () => true, 15000);
  lauf.pruefe('Geraeteidentifikation liest Board und Prozessor', Boolean(erk.board) && Boolean(erk.prozessor), JSON.stringify(erk));
  await m.foto('i02-erkennen');
  await zumMenue();

  // 4. Hardware und Kompatibilitaet pruefen (Bewertung)
  await fokusAuf(1);
  await m.taste('ret', 'ok');
  const kmp = await m.warteAuf('installer_kompat', () => true, 15000);
  // Beim Betreten der Pruefung wurde die Tabelle vom Medium geladen
  const daten = m.ereignisse().find((e) => e.name === 'installer_daten' && e.daten)?.daten;
  lauf.pruefe('Kompatibilitaetsdaten vom Medium geladen', Boolean(daten) && daten.geraete > 0, JSON.stringify(daten ?? {}));
  // Emulator ist kein Geraet der Datenbank -> unbekannt, Entscheidung GESPERRT_UNBEKANNT (0)
  lauf.pruefe('Kompatibilitaetsbewertung laeuft', typeof kmp.entscheidung === 'number', JSON.stringify(kmp));
  lauf.pruefe('Unbekanntes Geraet: Entscheidung gesperrt (nicht erlaubt)', kmp.entscheidung !== 3, `entscheidung=${kmp.entscheidung}`);
  await m.foto('i03-kompat');
  await zumMenue();

  // 5. Installation auf unbekanntem Geraet bleibt gesperrt
  await fokusAuf(3);
  await m.taste('ret', 'ok');
  const pr = await m.warteAuf('installer_install_pruefung', () => true, 15000);
  lauf.pruefe('Installation auf unbekanntem Geraet bleibt gesperrt', pr.entscheidung !== 3 && pr.testumgebung === 0, JSON.stringify(pr));
  const simuliert = m.ereignisse().some((e) => e.name === 'installer_install' && e.daten && e.daten.status === 'simulation');
  lauf.pruefe('Keine (auch keine simulierte) Installation ausgeloest', simuliert === false);
  await m.foto('i04-gesperrt');

  // 6. Diagnosebericht speichern (nach der Sperre bleibt die Ansicht das Menue, Fokus steht auf Punkt 4)
  await fokusAuf(4);
  await m.taste('ret', 'ok');
  const diag = await m.warteAuf('installer_diagnose', () => true, 15000);
  lauf.pruefe('Diagnosebericht wird gespeichert', diag.ok === 1, JSON.stringify(diag));
  await m.foto('i05-diagnose');

  lauf.notiz(`Installer-Lauf fertig; Gast bereit nach ${k.bereit.uptime_ms} ms`);
} catch (e) {
  lauf.pruefe('Installer-Lauf ohne Abbruch', false, e.message);
} finally {
  await m.beenden().catch(() => {});
}

const fehler = lauf.pruefungen.filter((p) => p.ergebnis === 'FAIL');
writeFileSync(join(lauf.ordner, 'protokoll.json'), JSON.stringify({
  lauf: name, abbild: values.abbild, pruefungen: lauf.pruefungen, notizen: lauf.messungen.prozesse,
}, null, 2));
console.log(`\nERGEBNIS: ${lauf.pruefungen.length - fehler.length}/${lauf.pruefungen.length} bestanden`);
process.exit(fehler.length ? 1 : 0);
