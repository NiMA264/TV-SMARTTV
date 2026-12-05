import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { dateiname, erstelleAuftrag } from './auftrag.js';
import { installationsablauf, usbVorbereiten, zeigeUsb, zeigeZiele } from './cli-installation.js';
import { nachruestung } from './cli-nachruestung.js';
import { sucheGeraete as suche } from './assistent/geraetesuche.js';
import { ordneEin } from './assistent/einordnung.js';
import { erstelleServer } from './assistent/server.js';
import { analysiereDateien, signaleAus } from './erkennung/dateien.js';
import { plattformHinweise } from './erkennung/hinweise.js';
import { analysiereFirmware } from './firmware/analysator.js';
import { klassifiziere } from './kern/generisch.js';
import { WURZEL, ladeKatalog } from './kern/katalog.js';
import { bewerte } from './kern/kompatibilitaet.js';
import { rechtstext } from './kern/rechtliches.js';
import { MODI, STARTBILDSCHIRM } from './kern/schema.js';
import { druckbar } from './kern/text.js';

const VERSION = '0.9.0';
const env = process.env;
const AUSGABE = env.TV_SMARTTV_AUSGABE ?? join(WURZEL, 'auftraege');
const zeige = (text = '') => console.log(druckbar(text));

const HILFE = `TV-SMARTTV ${VERSION}

  (ohne Befehl)   Menü
  pruefen         --marke --modell [--board --firmware --plattform --json]
  suchen          Fernseher am PC und im Netz suchen, nur lesend [--json]
  plattformen     Geladene Adapter anzeigen
  validieren      Adapter und Datenbank prüfen
  assistent       Installationsassistent im Browser [--oeffnen]
  analyse DATEI   Firmwaredatei untersuchen, nur lesend [--json]
  ziele           Installationsziele anzeigen, nur lesend
  installieren    --plattform --ziel --paket   (nur Emulator, mit Bestätigung)
  aktualisieren   --plattform --ziel --paket   (nur Emulator, mit Bestätigung)
  entfernen       --plattform --ziel           (nur Emulator, mit Bestätigung)
  usb             --plattform [--paket --nach] USB-Wege bewerten, Datenträger vorbereiten
  nachruestung    [liste | pruefen ID | erkennen --modell|--board | usb-wege | adapter | export [--nach DATEI] | installieren ID]  USB-Nachrüstung, nur lesend
  impressum       Anbieter und Datenschutzhinweis`;

let rl;
let zeilen;
async function frage(text) {
  if (!rl) {
    rl = createInterface({ input: process.stdin });
    zeilen = rl[Symbol.asyncIterator]();
  }
  process.stdout.write(`${text}: `);
  const { value, done } = await zeilen.next();
  if (done) throw new Error('Eingabe abgebrochen.');
  return value.trim();
}

async function frageAuswahl(text, werte) {
  for (;;) {
    const antwort = (await frage(text)).toLowerCase();
    if (!antwort) return undefined;
    if (Object.hasOwn(werte, antwort)) return werte[antwort];
    zeige('Ungültige Eingabe.');
  }
}

function zeigeFunde(katalog, { funde, warnungen }) {
  for (const w of warnungen) zeige(`Hinweis: ${w}`);
  if (!funde.length) zeige('Nichts gefunden. Das heißt nicht, dass kein Fernseher da ist.');
  funde.forEach(({ art, zusatz, beobachtung: b }, i) => {
    const plattformen = b.hinweise.map((h) => katalog.adapter.get(h.plattform)?.name).join(', ');
    const k = klassifiziere(katalog, b, bewerte(katalog, b).profil);
    const klasse = k.extern ? `${k.name}, EXTERNES GERÄT` : k.name;
    zeige(`  ${i + 1} = ${`${b.marke} ${b.modell}`.trim() || 'Gerät ohne Namen'} [${art}${zusatz ? `, ${zusatz}` : ''}]${plattformen ? ` Hinweis: ${plattformen}` : ''}`);
    zeige(`      Klasse: ${klasse} (${k.herkunft})`);
  });
  if (funde.length) zeige('Auch Monitore, Boxen, Sticks und Router antworten. Bitte selbst den Fernseher wählen.');
}

function zeigeWege(e) {
  zeige(`\nPlattform: ${e.plattform.name} (${e.plattform.herkunft})`);
  if (e.plattform.konflikt) zeige('Achtung: Plattformangaben widersprechen sich.');
  for (const w of e.wege) {
    zeige(`\n${w.name.padEnd(5)} ${w.technisch} (Anschluss ${w.anschluss.status}, ${w.anschluss.herkunft})`);
    if (w.methode) zeige(`      ${w.methodenname}: ${MODI[w.modus]}, ${STARTBILDSCHIRM[w.startbildschirm]}`);
    zeige(`      ${w.grund}`);
    zeige(`      Implementierung: ${w.implementierung} | Test: ${w.test} | Freigabe: ${w.freigabe ? 'JA' : 'NEIN'}`);
  }
  const v = e.vorschlag;
  zeige(v ? `\nGeeignetster Weg: ${v.name}, ${v.methodenname} (${v.freigabe ? 'freigegeben' : 'gesperrt'})` : '\nKein geeigneter Weg belegt.');
  for (const x of e.erprobung) zeige(`Adapter erprobt: ${x.version ?? `${x.umgebung} API ${x.api}`}, ${x.ergebnis}. Das ist kein Test an diesem Gerät.`);
  zeige(`Smart-TV-Runtime: ${e.runtime.art}. ${e.runtime.grund}`);
  zeige('Ein dokumentierter Weg ist keine Freigabe.');
}

async function frageKlasse(katalog, b) {
  const ids = [...katalog.geraeteklassen.klassen.keys()].filter((id) => id !== 'emulator');
  ids.forEach((id, i) => zeige(`  ${i + 1} = ${katalog.geraeteklassen.klassen.get(id).name}`));
  const wahl = await frageAuswahl('Nummer (leer = behalten)', Object.fromEntries(ids.map((id, i) => [String(i + 1), id])));
  if (wahl) Object.assign(b, { klasse: wahl, klassenherkunft: 'eigene Angabe' });
}

async function frageInstallation(katalog, e) {
  const adapter = katalog.adapter.get(e.plattform.id);
  if (!adapter?.methoden.some((m) => m.installer)) {
    zeige('Installation nicht möglich: Für diese Plattform gibt es keinen freigegebenen Installer.');
    return;
  }
  const erlaubt = (await zeigeZiele(katalog)).filter((z) => z.plattform === adapter.id && z.schreibzugriff === 'testinstallation');
  if (!erlaubt.length) {
    zeige('Installation nicht möglich: Reale Hardware ist gesperrt, und kein Emulator ist verbunden.');
    return;
  }
  erlaubt.forEach((z, i) => zeige(`  [${i + 1}] Testinstallation auf ${z.ziel}`));
  const ziel = await frageAuswahl('Nummer (leer = abbrechen)', Object.fromEntries(erlaubt.map((z, i) => [String(i + 1), z.ziel])));
  if (!ziel) return;
  const aktion = await frageAuswahl('i = installieren, a = aktualisieren, e = entfernen', { i: 'installieren', a: 'aktualisieren', e: 'entfernen' });
  if (!aktion) return;
  const paketdatei = aktion !== 'entfernen' ? (await frage('Paketdatei')).replace(/^"|"$/g, '') : undefined;
  if (aktion !== 'entfernen' && !paketdatei) return;
  await installationsablauf(katalog, { plattform: adapter.id, ziel, aktion, paketdatei, frage });
}

async function frageWege(katalog, b) {
  const ids = [null, ...katalog.adapter.keys()];
  zeige('\nBetriebssystem des Fernsehers:');
  ids.forEach((id, i) => zeige(`  ${i + 1} = ${id ? katalog.adapter.get(id).name : 'Unbekannt'}`));
  const nummern = Object.fromEntries(ids.map((id, i) => [String(i + 1), id]));
  const wahl = await frageAuswahl('Nummer (leer = bisherigen Wert behalten)', nummern);
  if (wahl !== undefined) b.plattform = wahl;

  b.anschluesse ??= {};
  for (const { id, name } of katalog.transporte.values()) {
    const wert = await frageAuswahl(`${name} vorhanden? j/n/? (leer = behalten)`, {
      j: 'vorhanden', n: 'fehlt', '?': 'unbekannt',
    });
    if (wert) b.anschluesse[id] = wert;
  }
  const e = bewerte(katalog, b);
  zeigeWege(e);
  zeigeStufen(katalog, e);
}

async function frageFund(katalog) {
  zeige('Suche am PC und im Netzwerk (nur lesend) ...');
  const ergebnis = await suche(katalog);
  zeigeFunde(katalog, ergebnis);
  if (!ergebnis.funde.length) return undefined;
  const nummern = Object.fromEntries(ergebnis.funde.map((f, i) => [String(i + 1), f.beobachtung]));
  return frageAuswahl('Nummer übernehmen (leer = keine)', nummern);
}

const installerDa = (katalog, e) => Boolean(katalog.adapter.get(e.plattform.id)?.methoden.some((m) => m.installer));

function zeigeStufen(katalog, e) {
  zeige('\nApp, Launcher oder Betriebssystem:');
  for (const s of ordneEin(e, katalog.adapter.get(e.plattform.id) ?? null)) {
    zeige(`  ${s.name}: ${s.freigegeben ? 'FREIGEGEBEN' : 'GESPERRT'}. ${s.aussage}. Risiko ${s.risiko.stufe}.`);
    zeige(`     Simulation: ${s.nachweis.simulation}, echtes Gerät: ${s.nachweis.geraet}`);
  }
}

async function menue(katalog) {
  zeige(`\nTV-SMARTTV Universal Installer ${VERSION}`);
  zeige('Dieses Programm liest nur. Es verändert keinen Fernseher.\n');

  let b = { marke: await frage('Marke (leer = automatisch suchen)'), modell: '', hinweise: [] };
  if (b.marke) {
    b.modell = await frage('Modell laut Typenschild');
  } else {
    const fund = await frageFund(katalog);
    if (fund) b = { ...fund };
    if (!b.marke) b.marke = await frage('Marke (leer = unbekannt)');
    if (!b.modell) b.modell = await frage('Modell laut Typenschild (leer = unbekannt)');
  }
  b.board = await frage('Mainboard (leer, wenn unbekannt)');
  b.firmware = await frage('Softwareversion (leer, wenn unbekannt)');

  let analyse = null;
  for (;;) {
    const e = bewerte(katalog, b);
    zeige(`\nGerät:          ${b.marke || 'unbekannt'} ${b.modell || ''}`);
    zeige(`Plattform:      ${e.plattform.name}`);
    const k = e.geraet.klasse;
    zeige(`Geräteklasse:   ${k.name}${k.extern ? ' (EXTERNES GERÄT)' : ''}`);
    zeige(`Kompatibilität: ${e.status}`);
    zeige(`                ${e.grund}\n`);
    zeige(`[1] Smart-TV-App installieren, kein Betriebssystem (${installerDa(katalog, e) ? 'nur Emulator, reale Geräte gesperrt' : 'gesperrt'})`);
    zeige('[2] Firmware- oder Exportdateien untersuchen');
    zeige('[3] Entwicklungsauftrag erstellen');
    zeige(`[4] Installationswege prüfen: ${[...katalog.transporte.values()].map((t) => t.name).join(', ')}`);
    zeige('[5] Fernseher automatisch suchen');
    zeige('[6] USB-Installationsmanager');
    zeige('[7] Geräteklasse festlegen');
    zeige('[8] Fähigkeiten und sichere Diagnose');
    zeige('[0] Beenden');

    const wahl = await frage('Auswahl');
    if (wahl === '0') return;
    if (wahl === '1') {
      await frageInstallation(katalog, e);
    } else if (wahl === '2') {
      const pfad = (await frage('Datei oder Ordner')).replace(/^"|"$/g, '');
      try {
        analyse = analysiereDateien(pfad, katalog);
        zeige(`${analyse.dateien.length} Dateien gelesen, ${analyse.ausgelassen.length} ausgelassen.`);
        for (const d of analyse.dateien) {
          for (const k of d.kennungen) zeige(`  ${k.art}: ${k.wert} (in ${d.name})`);
        }
        const neu = plattformHinweise(katalog.adapter, signaleAus(analyse));
        for (const h of neu) zeige(`  Plattformhinweis: ${katalog.adapter.get(h.plattform).name}`);
        b.hinweise = [...(b.hinweise ?? []).filter((h) => h.kanal !== 'dateien'), ...neu];
      } catch (fehler) {
        zeige(`Nicht lesbar: ${fehler.message}`);
      }
    } else if (wahl === '3') {
      const datum = new Date();
      try {
        mkdirSync(AUSGABE, { recursive: true });
        const ziel = join(AUSGABE, dateiname(b, datum));
        writeFileSync(ziel, erstelleAuftrag({ beobachtung: b, ergebnis: e, analyse, datum }), { flag: 'wx' });
        zeige(`Gespeichert: ${ziel}`);
      } catch (fehler) {
        zeige(`Nicht gespeichert: ${fehler.message}`);
      }
    } else if (wahl === '4') {
      await frageWege(katalog, b);
    } else if (wahl === '5') {
      const fund = await frageFund(katalog);
      // Ein anderes Gerät erbt weder Mainboard noch Firmware noch Anschlüsse.
      if (fund) {
        b = { ...fund, board: '', firmware: '' };
        analyse = null;
      }
    } else if (wahl === '6') {
      zeigeUsb(katalog, e.plattform.id, e.wege.find((w) => w.transport === 'usb')?.anschluss.status);
    } else if (wahl === '7') {
      await frageKlasse(katalog, b);
    } else if (wahl === '8') {
      for (const f of e.geraet.faehigkeiten) zeige(`  erkannt: ${f.name}`);
      if (!e.geraet.faehigkeiten.length) zeige('  Keine Fähigkeiten erkannt.');
      for (const d of e.geraet.diagnose) zeige(`  Diagnose: ${d.text}`);
    } else {
      zeige('Bitte eine Zahl von 0 bis 8 eingeben.');
    }
  }
}

async function main() {
  const text = { type: 'string' };
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      marke: text, modell: text, board: text, firmware: text, plattform: text,
      ziel: text, paket: text, nach: text, tabelle: text, medium: text, abbild: text, schluessel: text, bestaetigen: text,
      json: { type: 'boolean' },
      oeffnen: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) return zeige(HILFE);
  if (positionals[0] === 'impressum') return zeige(rechtstext());

  const katalog = ladeKatalog({ plattformen: env.TV_SMARTTV_PLATTFORMEN, daten: env.TV_SMARTTV_DATEN });
  for (const f of katalog.fehler) console.error(druckbar(`Ausgeschlossen: ${f.datei}: ${f.grund}`));
  const [befehl, argument] = positionals;

  if (!befehl) return menue(katalog);
  if (befehl === 'pruefen') {
    if (values.plattform && !katalog.adapter.has(values.plattform)) throw new Error(`Kein Adapter: ${druckbar(values.plattform)}`);
    const e = bewerte(katalog, values);
    if (values.json) return console.log(JSON.stringify(e, null, 2));
    zeige(`${values.marke ?? 'unbekannt'} ${values.modell ?? ''}: ${e.status}. ${e.grund}`);
    zeigeWege(e);
    return zeigeStufen(katalog, e);
  }
  if (befehl === 'suchen') {
    const ergebnis = await suche(katalog);
    return values.json ? console.log(JSON.stringify(ergebnis, null, 2)) : zeigeFunde(katalog, ergebnis);
  }
  if (befehl === 'ziele') {
    const ziele = await zeigeZiele(katalog);
    return ziele;
  }
  if (['installieren', 'aktualisieren', 'entfernen'].includes(befehl)) {
    const ok = await installationsablauf(katalog, {
      plattform: values.plattform, ziel: values.ziel, aktion: befehl, paketdatei: values.paket, frage,
    });
    if (!ok) process.exitCode = 1;
    return undefined;
  }
  if (befehl === 'usb') {
    if (values.paket || values.nach) {
      const ok = await usbVorbereiten(katalog, { plattform: values.plattform, paketdatei: values.paket, nach: values.nach, frage });
      if (!ok) process.exitCode = 1;
    } else {
      zeigeUsb(katalog, values.plattform);
    }
    return undefined;
  }
  if (befehl === 'assistent') {
    const { server, starte } = erstelleServer({ katalog });
    const url = await starte();
    zeige(`Installationsassistent: ${url}`);
    zeige('Zum Beenden Strg+C.');
    if (values.oeffnen && process.platform === 'win32') {
      spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore' }).unref();
    }
    await new Promise((fertig) => server.on('close', fertig));
    return undefined;
  }
  if (befehl === 'analyse') {
    if (!argument) throw new Error('Datei angeben: analyse DATEI');
    const r = await analysiereFirmware(argument, katalog);
    if (values.json) return console.log(JSON.stringify(r, null, 2));
    zeige(`SHA-256 ${r.datei.sha256}, ${r.datei.bytes} Bytes`);
    for (const b of Object.values(r.bereiche)) {
      zeige(`\n${b.titel}: ${b.stand.toUpperCase()}`);
      for (const x of b.befunde) zeige(`  [${x.guete}${x.ab === null ? '' : ` @0x${x.ab.toString(16)}`}] ${x.text}`);
    }
    zeige(`\nKlasse ${r.klasse.id}, ${r.klasse.name}: ${r.klasse.begruendung}`);
    zeige(`  SoC-Familie (Textfund):     ${r.klassifikation.soc.map((s) => s.name).join(', ') || 'nicht erkennbar'}`);
    zeige(`  App installieren:           ${r.klasse.app}`);
    zeige(`  Firmware anpassen:          ${r.klasse.anpassung}`);
    zeige(`  Betriebssystem austauschen: ${r.klasse.austausch}`);
    for (const g of [...r.warnungen, ...r.grenzen]) zeige(`Grenze: ${g}`);
    return undefined;
  }
  if (befehl === 'nachruestung') return nachruestung(katalog, argument, positionals[2], values, zeige);
  if (befehl === 'plattformen') {
    for (const a of katalog.adapter.values()) zeige(`${a.id.padEnd(14)} ${a.name} (Runtime: ${a.runtime.art})`);
    return undefined;
  }
  if (befehl === 'validieren') {
    zeige(`${katalog.adapter.size} Adapter, ${katalog.transporte.size} Transportwege, ${katalog.hersteller.length} Hersteller, ${katalog.geraete.length} Geräteprofile, ${katalog.fehler.length} Fehler`);
    if (katalog.fehler.length) process.exitCode = 1;
    return undefined;
  }
  throw new Error(`Unbekannter Befehl.\n${HILFE}`);
}

try {
  await main();
} catch (e) {
  console.error(`\n${druckbar(e.message)}`);
  process.exitCode = 1;
} finally {
  rl?.close();
}
