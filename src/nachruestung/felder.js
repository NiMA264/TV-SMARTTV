// Kompatibilitätsdatenbank für die USB-Nachrüstung vorhandener Fernseher: Pflichtfelder, Prüfregeln, Ermittlung.
// Hier stehen weder Marken noch Modelle (die gehören nach data/nachruestung/). Ein Feld gilt nur als erfüllt, wenn
// ein belastbarer Beleg es trägt; fehlt etwas, ist es UNGEPRÜFT, nie automatisch kompatibel.
import { BELASTBAR } from '../kern/schema.js';

export const MELDUNG_NICHT_UNTERSTUETZT = 'Dieser Fernseher wird von TV-SMARTTV derzeit nicht unterstützt.';

// Begründungen für nicht unterstützte Geräte (Reihenfolge der Anzeige)
export const GRUENDE = {
  kein_installationsweg: 'Kein unterstützter Installationsweg',
  signatur: 'Firmware-Signatur verhindert Installation',
  hardware_unbekannt: 'Hardware oder Treiber unbekannt',
  speicher: 'Speicher nicht ausreichend',
  recovery: 'Wiederherstellung nicht gewährleistet',
  usb_erkennung: 'Erkennung des TV-SMARTTV-Installationsmediums nicht nachgewiesen',
};

// Wie sich ein Feld ermitteln lässt, ohne das Gerät zu verändern (nur lesend)
export const ERMITTLUNG = {
  typenschild: 'Typenschild und Aufkleber auf der Rückwand ablesen (Modell, Seriennummer, Chassis)',
  datenblatt: 'Datenblatt oder Bedienungsanleitung des Herstellers',
  servicemenue: 'Service- oder Infomenü nur ansehen, nichts ändern (Softwareversion, Board, Panel)',
  edid: 'Bildschirmkennung (EDID) über HDMI auslesen',
  firmwaredatei: 'Offizielle Updatedatei des Herstellers nur lesend analysieren (node src/cli.js analyse DATEI)',
  bootloader: 'Bootloader-Quelltext oder -Abbild nur lesend analysieren (USB-Start, Skriptausführung, Prüfungen, Rückfallweg)',
  quellcode: 'GPL-Quellcodeangebot des Herstellers (Kernel, Treiber, Bootloader)',
  geraetetest: 'Gerätetest mit gesonderter Freigabe des Besitzers (nichts schreiben, solange der Rückweg nicht belegt ist)',
};

// Die dreizehn Pflichtfelder. gruppe: hardware oder software, getrennt geprüft.
export const FELDER = {
  hersteller_modell: { gruppe: 'hardware', titel: 'Hersteller und genaue Modellbezeichnung', grund: 'hardware_unbekannt', ermittlung: ['typenschild', 'datenblatt'] },
  mainboard_soc: { gruppe: 'hardware', titel: 'Mainboard und SoC', grund: 'hardware_unbekannt', ermittlung: ['servicemenue', 'firmwaredatei', 'datenblatt'] },
  speicher: { gruppe: 'hardware', titel: 'Arbeitsspeicher und interner Flash', grund: 'speicher', grund_ungeprueft: 'hardware_unbekannt', ermittlung: ['datenblatt', 'firmwaredatei', 'quellcode'] },
  anzeige_audio: { gruppe: 'hardware', titel: 'Display- und Audiotreiber', grund: 'hardware_unbekannt', ermittlung: ['quellcode', 'firmwaredatei', 'edid'] },
  netzwerk: { gruppe: 'hardware', titel: 'Netzwerk (LAN/WLAN-Baustein und Treiber)', grund: 'hardware_unbekannt', ermittlung: ['datenblatt', 'quellcode', 'servicemenue'] },
  fernbedienung: { gruppe: 'hardware', titel: 'Fernbedienung und HDMI-CEC (Empfänger, Protokoll)', grund: 'hardware_unbekannt', ermittlung: ['quellcode', 'geraetetest'] },
  dvb_tuner: { gruppe: 'hardware', titel: 'Vorhandene DVB-Tuner', grund: 'hardware_unbekannt', ermittlung: ['datenblatt', 'servicemenue'] },
  tuner_treiber: { gruppe: 'hardware', titel: 'Tuner- und Demodulatortreiber', grund: 'hardware_unbekannt', ermittlung: ['quellcode', 'firmwaredatei'] },
  betriebssystem: { gruppe: 'software', titel: 'Installiertes Betriebssystem', grund: 'hardware_unbekannt', ermittlung: ['servicemenue', 'firmwaredatei'] },
  installationsweg: { gruppe: 'software', titel: 'Bootloader und Installation eines fremden Systems per USB', grund: 'kein_installationsweg', ermittlung: ['bootloader', 'firmwaredatei', 'quellcode'] },
  usb_update: { gruppe: 'software', titel: 'Offizielle Firmwareaktualisierung per USB (nur Herstellersoftware)', grund: 'kein_installationsweg', ermittlung: ['datenblatt', 'bootloader'] },
  signatur: { gruppe: 'software', titel: 'Signaturanforderungen', grund: 'signatur', grund_ungeprueft: 'kein_installationsweg', ermittlung: ['firmwaredatei', 'bootloader'] },
  recovery: { gruppe: 'software', titel: 'Recovery-Möglichkeit', grund: 'recovery', ermittlung: ['bootloader', 'datenblatt', 'geraetetest'] },
};

// Drei getrennte Bewertungen je Gerät. Freigegeben wird eine Installation nur, wenn alle drei ERFÜLLT sind.
//   A: Erkennt die vorhandene Firmware das TV-SMARTTV-Medium? Ein belegtes Herstellerupdate per USB zeigt nur, dass die
//      Firmware eigene Originalpakete liest; erfüllt ist A erst mit einem Gerätetest des TV-SMARTTV-Mediums.
//   B: Nimmt das Gerät nachweislich ein eigenes System an (Weg, Signatur, Wiederherstellung)?
//   C: Kann TV-SMARTTV danach Bildschirm, Ton, Netzwerk, Fernbedienung und Empfangshardware verwenden?
export const BEWERTUNGEN = {
  usb_erkennung: { kurz: 'A', titel: 'USB-Erkennung des Installationsmediums', felder: ['usb_update'], geraetetest: 'erkennung' },
  installation: { kurz: 'B', titel: 'Installationsfähigkeit (eigenes System)', felder: ['betriebssystem', 'installationsweg', 'signatur', 'recovery'] },
  funktion: { kurz: 'C', titel: 'Funktionsfähigkeit (Bildschirm, Ton, Netzwerk, Fernbedienung, Empfang)',
    felder: ['hersteller_modell', 'mainboard_soc', 'speicher', 'anzeige_audio', 'netzwerk', 'fernbedienung', 'dvb_tuner', 'tuner_treiber'] },
};

// Technische Befunde: interne Ergebnisse (z. B. eine analysierte Herstellerdatei, ein angebotenes Quellpaket). Sie
// werden angezeigt, aendern aber nie Felder, Bewertungen oder die Freigabe. Eine Firmwaredatei kann "analysiert" sein,
// auch wenn eine Installation durch TV-SMARTTV unmoeglich oder nicht nachgewiesen ist.
export const BEFUNDARTEN = {
  firmwareanalyse: 'Analyse einer offiziellen Firmwaredatei (nur lesend)',
  quellcode_angebot: 'Quellcodeangebot des Herstellers (GPL/LGPL)',
  dokumentation: 'Technische Herstellerdokumentation (Servicehandbuch, Datenblatt)',
};
// Entscheidung ueber die weitere Untersuchung einer Familie (Machbarkeitsentscheidung). "zurueckgestellt" heisst:
// weder ein dokumentierter Weg zur Installation eigener Software noch ausreichende Treiber sind verfuegbar. Das ist ein
// fehlender Nachweis, keine allgemeine technische Unmoeglichkeit. Ohne Einfluss auf Felder, Bewertungen und Freigabe.
export const ENTSCHEIDUNGEN = {
  weiter_untersuchen: 'weiter untersuchen',
  zurueckgestellt: 'zurückgestellt (fehlender Nachweis, keine allgemeine Unmöglichkeit)',
  offen: 'noch nicht entschieden',
};
// Die drei Einstufungen der Datenbank (Anzeige und Auswertung). "kompatibel" nur bei Freigabe (A, B und C erfuellt);
// ein Herstellerupdate allein genuegt nie. "ungeeignet" heisst: belegte Hardwaredaten unterschreiten den gemessenen
// Bedarf des aktuellen Systemprofils, oder ein Pflichtfeld ist belegt nicht erfuellt. Das ist kein allgemeiner
// Ausschluss: Fuer ein anderes, kleineres Profil wird neu geprueft.
export const EINSTUFUNGEN = {
  kompatibel: 'Technisch nachgewiesen kompatibel',
  ungeprueft: 'Ungeprüft',
  ungeeignet: 'Für das aktuelle Systemprofil nachweislich ungeeignet',
};

// Aktuelles Systemprofil: gemessener Bedarf der heutigen Fassung (Emulatorprofil, ohne Treiber echter Hardware).
// Flash: Datentraeger mit A/B-Slots, Daten und Wiederherstellung (247 463 936) plus U-Boot (1 448 256), ARM64 nach S3.
// RAM: hoechster gemessener Bedarf des Gesamtsystems (MemTotal - MemAvailable) bei HD-Wiedergabe, ARM64, USB-02.
// Der Mindest-RAM ist nicht gemessen; der Hoechstbedarf ist nur eine Untergrenze.
export const SYSTEMPROFIL = {
  id: 'tvsmart-0.10.0-ab',
  titel: 'TV-SMARTTV 0.10.0, A/B-Systempartitionen mit Wiederherstellung',
  flash_bytes: 248_912_192,
  ram_bytes: 121_000_000,
  quellen: {
    flash: 'docs/GROESSEN-0.9.md, Nachtrag S3 (disk.img 247 463 936 + U-Boot 1 448 256)',
    ram: 'docs/nachruestung/USB-02-BERICHT.md, RAM des Gesamtsystems, HD-Wiedergabe ARM64 121 MB',
  },
};
export const BEFUNDSTAENDE = {
  analysiert: 'analysiert',
  verfuegbar_nicht_geladen: 'verfügbar, nicht heruntergeladen',
  nicht_verfuegbar: 'nicht rechtmäßig verfügbar',
};

// Bootfaehigkeitsmatrix (USB-07): zwoelf technische Punkte je Geraetefamilie. Jeder Punkt trennt ausdruecklich die
// IMPLEMENTIERUNG (was Quelltext, Handbuch oder Updatedatei zeigen) von der KONFIGURATION (was auf einem konkreten
// Fernseher tatsaechlich aktiv ist). Eine im Quelltext vorhandene Pruefung ist kein Beweis, dass sie auf dem Geraet
// erzwungen wird, und umgekehrt. Diese Matrix beschreibt nur; sie ergibt nie eine Freigabe.
export const BOOTFELDER = {
  boot_rom: 'Boot-ROM und Bootloader',
  usb_boot: 'USB-Boot-Unterstützung (von USB starten)',
  usb_update: 'USB-Update-Unterstützung',
  paketformat: 'Paketformat',
  signaturpruefung: 'Signaturprüfung (im Quelltext/Paket implementiert?)',
  signatur_erzwingung: 'Tatsächliche Signaturerzwingung auf dem Gerät',
  kernel_start: 'Kernel-Startmöglichkeiten',
  anzeige_audio: 'Display- und Audiotreiber',
  dvb: 'DVB-Tuner und Demodulatoren',
  recovery: 'Recovery-Verfahren',
  speicher_ram: 'Vorhandener Flash- und Arbeitsspeicher',
  nachweisguete: 'Herkunft und Qualität der Nachweise',
};

// Sechs Ergebnisklassen des Installers (USB-07, Phase 4). Keine davon ist eine Freigabe: freigegeben wird nur nach
// vollstaendiger Kompatibilitaets- und Recoverypruefung (A, B und C erfuellt). Diese Klassen sagen nur, wie weit der
// Bootweg technisch belegt ist.
export const BOOTSTAND = {
  usb_start_nachgewiesen: 'USB-Start technisch nachgewiesen',
  herstellerupdate_nachgewiesen: 'Herstellerupdate per USB nachgewiesen',
  fremdsystem_nachgewiesen: 'Fremdsysteminstallation nachgewiesen',
  bootmechanismus_unbekannt: 'Bootmechanismus unbekannt',
  schutz_ungeprueft: 'Schutzmechanismus vorhanden, Aktivierung ungeprüft',
  profil_ungeeignet: 'Für das aktuelle Systemprofil ungeeignet',
};

// testgeraet: eigenes Testgeraet; modell: ein reales Modell aus Herstellerunterlagen; familie: nachweislich gleiches
// Mainboard bzw. gleiche Firmwarefamilie (gilt nie automatisch fuer aehnlich benannte Modelle); plattform: TV-Plattform
// eines Herstellers (nur, was fuer die ganze Plattform dokumentiert ist).
export const ROLLEN = ['testgeraet', 'referenz', 'meldung', 'modell', 'familie', 'plattform'];

// Guete einer Quelle (Herkunft und Qualitaet jedes Nachweises). Belastbar sind nur die Arten in BELASTBAR.
export const GUETE = {
  A: 'Herstellerdokument (Handbuch, Servicehandbuch, Supportseite, Entwicklerdoku)',
  B: 'Datenblatt oder Händlerdatenblatt mit Herstellerangaben',
  C: 'Community-Projekt oder Quellcode (nicht belastbar)',
  D: 'Forum, Suchauszug, automatisch erzeugte Antwort (nicht belastbar)',
  E: 'eigene Angabe oder Vermutung (nicht belastbar)',
};
const objekt = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = (x) => typeof x === 'string' && x.trim() !== '';

export const istBelastbar = (eintrag, beleg) =>
  text(beleg) && objekt(eintrag.quellen?.[beleg]) && BELASTBAR.includes(eintrag.quellen[beleg].art);

// Prüft einen Eintrag; liefert Fehlertexte. simulation ist nur in Prüfungen zulässig, nie in data/.
export function pruefeEintrag(e, { simulationErlaubt = false } = {}) {
  if (!objekt(e) || e.schema !== 1) return ['schema fehlt oder ungültig'];
  const f = [];
  if (typeof e.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(e.id)) f.push('id ungültig');
  if (!ROLLEN.includes(e.rolle)) f.push('rolle ungültig');
  if (e.simulation !== undefined && !(simulationErlaubt && e.simulation === true)) f.push('simulation ist in der Datenbank nicht zulässig');
  if (!objekt(e.quellen)) f.push('quellen fehlen');
  else for (const [id, q] of Object.entries(e.quellen)) {
    if (!text(q?.art) || !text(q?.fundstelle)) f.push(`quelle ${id} unvollständig`);
    if (q?.guete !== undefined && !GUETE[q.guete]) f.push(`quelle ${id}: guete unbekannt`);
    if (q?.guete && ['C', 'D', 'E'].includes(q.guete) && BELASTBAR.includes(q.art)) f.push(`quelle ${id}: Güte ${q.guete} passt nicht zur belastbaren Art ${q.art}`);
  }
  if (e.adapter !== undefined && typeof e.adapter !== 'string') f.push('adapter muss die Kennung eines Installationsadapters sein');
  if (e.entscheidung !== undefined) {
    const d = e.entscheidung;
    if (!objekt(d) || !ENTSCHEIDUNGEN[d.stand]) f.push('entscheidung.stand unbekannt');
    else if (!text(d.grund)) f.push('entscheidung braucht einen Grund');
    else if (d.stand === 'zurueckgestellt' && !/nachweis/i.test(d.grund)) f.push('Zurückstellung muss als fehlender Nachweis begründet sein');
  }
  if (e.befunde !== undefined) {
    if (!Array.isArray(e.befunde)) f.push('befunde muss eine Liste sein');
    else e.befunde.forEach((b, i) => {
      if (!BEFUNDARTEN[b?.art]) f.push(`befund ${i}: art unbekannt`);
      if (!BEFUNDSTAENDE[b?.stand]) f.push(`befund ${i}: stand unbekannt`);
      if (!text(b?.gegenstand) || !text(b?.ergebnis)) f.push(`befund ${i}: gegenstand oder ergebnis fehlt`);
      if (!(text(b?.beleg) && objekt(e.quellen?.[b.beleg]))) f.push(`befund ${i}: beleg verweist auf keine Quelle`);
    });
  }
  if (e.bootfaehigkeit !== undefined) {
    const b = e.bootfaehigkeit;
    if (!objekt(b)) f.push('bootfaehigkeit muss ein Objekt sein');
    else {
      if (!BOOTSTAND[b.status]) f.push('bootfaehigkeit.status unbekannt');
      if (!(text(b.beleg) && objekt(e.quellen?.[b.beleg]))) f.push('bootfaehigkeit.beleg verweist auf keine Quelle');
      if (b.felder !== undefined) {
        if (!objekt(b.felder)) f.push('bootfaehigkeit.felder muss ein Objekt sein');
        else for (const [k, w] of Object.entries(b.felder)) {
          if (!BOOTFELDER[k]) { f.push(`bootfaehigkeit.felder: unbekanntes Feld ${k}`); continue; }
          if (!objekt(w)) { f.push(`bootfaehigkeit.${k} muss ein Objekt sein`); continue; }
          for (const p of ['implementierung', 'konfiguration']) if (w[p] !== null && !text(w[p])) f.push(`bootfaehigkeit.${k}.${p} muss Text oder null sein`);
          if (w.beleg !== null && !(text(w.beleg) && objekt(e.quellen?.[w.beleg]))) f.push(`bootfaehigkeit.${k}.beleg verweist auf keine Quelle`);
        }
      }
    }
  }
  if (e.kennzahlen !== undefined) {
    const z = e.kennzahlen;
    if (!objekt(z)) f.push('kennzahlen muss ein Objekt sein');
    else {
      for (const k of ['flash_bytes', 'ram_bytes']) if (z[k] !== null && !(Number.isInteger(z[k]) && z[k] > 0)) f.push(`kennzahlen.${k} muss eine positive Ganzzahl oder null sein`);
      if (!(text(z.beleg) && objekt(e.quellen?.[z.beleg]))) f.push('kennzahlen.beleg verweist auf keine Quelle');
    }
  }
  if (e.kennung !== undefined) {
    const k = e.kennung;
    if (!objekt(k)) f.push('kennung muss ein Objekt sein');
    else for (const teil of ['modelle', 'mainboards']) {
      if (k[teil] !== undefined && !(Array.isArray(k[teil]) && k[teil].every(text))) f.push(`kennung.${teil} muss eine Liste von Texten sein`);
    }
    // Familie nur mit Modellnummern, die der Hersteller selbst der Familie zuordnet (z. B. gemeinsames Quellpaket)
    if (objekt(k) && k.modelle?.length && !['modell', 'testgeraet', 'referenz', 'familie'].includes(e.rolle)) f.push('kennung.modelle nur bei einem einzelnen Modell oder einer Herstellerfamilie');
    if (objekt(k) && k.mainboards?.length && e.rolle !== 'familie' && !k.modelle?.length) f.push('kennung.mainboards ohne Modell nur bei einer Familie');
  }
  if (!objekt(e.felder)) return [...f, 'felder fehlen'];
  for (const k of Object.keys(FELDER)) {
    const w = e.felder[k];
    if (!objekt(w)) { f.push(`Pflichtfeld ${k} fehlt`); continue; }
    if (![true, false, null].includes(w.erfuellt)) f.push(`${k}: erfuellt muss true, false oder null sein`);
    if (w.wert !== null && !text(w.wert)) f.push(`${k}: wert muss Text oder null sein`);
    if (w.beleg !== null && !(text(w.beleg) && objekt(e.quellen?.[w.beleg]))) f.push(`${k}: beleg verweist auf keine Quelle`);
    if (w.erfuellt !== null && w.beleg === null) f.push(`${k}: eine Bewertung braucht einen Beleg`);
  }
  for (const k of Object.keys(e.felder)) if (!FELDER[k]) f.push(`unbekanntes Feld ${k}`);
  return f;
}
