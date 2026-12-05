// Universeller USB-Installationsmanager: der gewünschte Ablauf in acht Schritten, jeder nur mit Nachweis.
//   1 USB-Stick eingesteckt (Medium geprüft)   2 Fernseher erkennt das Medium   3 Installationsmenü erscheint
//   4 Hardware und Firmware geprüft            5 Bestätigung                    6 Installation
//   7 Neustart                                 8 TV-SMARTTV-Oberfläche
// Grundsätze: keine Freigabe ohne nachgewiesenen Installationsweg, kein Schreiben bei unbekannter Recovery, kein
// behaupteter Autostart. Für echte Geräte gibt es keinen Schreibadapter: Schritt 6 bleibt dort immer gesperrt.
// Durchlaufen werden alle Schritte nur mit einem Prüfeintrag (simulation: true) im Simulationsmodus.
import { createHash, verify } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { bewerteNachruestung, geraetetestNachweis } from './bewertung.js';
import { MELDUNG_NICHT_UNTERSTUETZT } from './felder.js';
import { adapterNach, aktivierbar } from './adapter.js';

// Automatische Profilwahl nur bei sicherer Identifikation: exakte Modellnummer (Modell, Testgerät) oder exakter
// Mainboard-Code (Familie). Keine Ähnlichkeitssuche, keine Plattform als Profil, Mehrdeutigkeit ergibt kein Profil.
const norm = (x) => String(x ?? '').toUpperCase().replace(/[\s_]/g, '');
export function waehleProfil(db, { modell = null, mainboard = null } = {}) {
  const eintraege = [...db.eintraege.values()];
  const treffer = (feld, wert) => (wert ? eintraege.filter((e) => (e.kennung?.[feld] ?? []).some((k) => norm(k) === norm(wert))) : []);
  const nachModell = treffer('modelle', modell);
  if (nachModell.length === 1) return { eintrag: nachModell[0], art: 'modell', grund: `Modellnummer ${modell} eindeutig erkannt` };
  if (nachModell.length > 1) return { eintrag: null, art: null, grund: `Modellnummer ${modell} mehrdeutig (${nachModell.map((e) => e.id).join(', ')})` };
  const nachBoard = treffer('mainboards', mainboard).filter((e) => e.rolle === 'familie');
  if (nachBoard.length === 1) return { eintrag: nachBoard[0], art: 'familie', grund: `Mainboard ${mainboard} gehört zur Familie ${nachBoard[0].id}; gilt nur für dieses Mainboard, nicht für ähnlich benannte` };
  if (nachBoard.length > 1) return { eintrag: null, art: null, grund: `Mainboard ${mainboard} mehrdeutig` };
  return { eintrag: null, art: null, grund: 'Kein Geräteprofil sicher zuzuordnen: UNGEPRÜFT' };
}

// Wiederherstellbarkeit: Recovery-Feld belastbar erfüllt und Wiederherstellungsweg des Adapters mit Herstellerdokument
export function pruefeWiederherstellung(bewertung, adapter) {
  const gruende = [];
  if (bewertung.software.felder.find((f) => f.feld === 'recovery').stand !== 'erfuellt') gruende.push('Recovery-Möglichkeit des Geräts nicht belegt');
  const q = adapter?.wiederherstellung?.quelle;
  if (!(q && q.guete === 'A')) gruende.push('Wiederherstellungsweg des Installationsverfahrens nicht mit Herstellerdokument belegt');
  return { ok: gruende.length === 0, gruende };
}

// Bestätigungsdialog: was geschieht, wie es rückgängig gemacht wird, welcher Text zu tippen ist
export function bestaetigungsdialog(eintrag, adapter) {
  return [
    `Gerät: ${eintrag.bezeichnung ?? eintrag.id}`,
    `Verfahren: ${adapter?.name ?? 'keins'}`,
    'Die vorhandene Firmware des Fernsehers wird durch TV-SMARTTV ersetzt.',
    `Rückweg: ${adapter?.wiederherstellung?.text ?? 'nicht belegt'}`,
    `Zum Bestätigen genau eintippen: ${bestaetigungstext(eintrag.id)}`,
  ];
}

// Installationsmedium aus einem Ordner (USB-Stick): tvs-installation.json und das darin genannte Abbild
export const MANIFEST_DATEI = 'tvs-installation.json';
export function ladeMediumOrdner(ordner, { hoechstens = 1024 * 1024 * 1024 } = {}) {
  const mp = join(ordner, MANIFEST_DATEI);
  if (!existsSync(mp)) return { manifest: null, abbild: null, fehler: `${MANIFEST_DATEI} fehlt im Medium` };
  let manifest;
  try { manifest = JSON.parse(readFileSync(mp, 'utf8')); } catch { return { manifest: null, abbild: null, fehler: `${MANIFEST_DATEI} ist kein gültiges JSON` }; }
  const name = typeof manifest.abbild === 'string' ? basename(manifest.abbild) : 'system.img';
  const ap = join(ordner, name);
  if (!existsSync(ap)) return { manifest, abbild: null, fehler: `Abbild ${name} fehlt im Medium` };
  if (statSync(ap).size > hoechstens) return { manifest, abbild: null, fehler: `Abbild ${name} größer als erlaubt` };
  return { manifest, abbild: readFileSync(ap), fehler: null };
}

export const SCHRITTE = [
  { nr: 1, id: 'medium', titel: 'USB-Stick wird eingesteckt' },
  { nr: 2, id: 'erkennung', titel: 'Der Fernseher erkennt ein kompatibles Installationsmedium' },
  { nr: 3, id: 'menue', titel: 'Das Installationsmenü erscheint' },
  { nr: 4, id: 'pruefung', titel: 'Hardware- und Firmwarekompatibilität werden geprüft' },
  { nr: 5, id: 'bestaetigung', titel: 'Der Benutzer bestätigt die Installation' },
  { nr: 6, id: 'installation', titel: 'Das Smart-TV-System wird installiert' },
  { nr: 7, id: 'neustart', titel: 'Der Fernseher startet neu' },
  { nr: 8, id: 'oberflaeche', titel: 'TV-SMARTTV öffnet seine eigene Oberfläche' },
];

export const bestaetigungstext = (id) => `INSTALLIEREN ${id}`;

// Signierter Text eines Installationsmediums
export const mediumText = (m) => ['tvs-installation', m.system_version, [...m.geraete].sort().join(','), m.sha256].join('\n');

export function pruefeMedium(medium, eintrag, schluessel) {
  if (!medium) return 'Kein Installationsmedium angegeben';
  const m = medium.manifest;
  if (!m || m.format !== 'tvs-installation' || m.version !== 1) return 'Kein TV-SMARTTV-Installationsmedium (Manifest fehlt oder falsches Format)';
  if (!Array.isArray(m.geraete) || !m.geraete.includes(eintrag.id)) return 'Medium ist nicht für dieses Gerät bestimmt';
  if (!Buffer.isBuffer(medium.abbild)) return 'Systemabbild fehlt auf dem Medium';
  if (createHash('sha256').update(medium.abbild).digest('hex') !== m.sha256) return 'Prüfsumme des Systemabbilds stimmt nicht';
  if (!schluessel) return 'Kein Prüfschlüssel für Installationsmedien hinterlegt';
  let ok = false;
  try {
    ok = verify(null, Buffer.from(mediumText(m)), schluessel, Buffer.from(String(m.signatur ?? ''), 'base64'));
  } catch {
    ok = false;
  }
  return ok ? null : 'Signatur des Mediums ungültig';
}

const nachgewiesen = geraetetestNachweis;

export function installationsablauf(eintrag, { medium = null, bestaetigung = null, simulation = false, schluessel = null, adapter = null } = {}) {
  const sim = simulation && eintrag.simulation === true;
  const bewertung = bewerteNachruestung(eintrag);
  const ergebnis = SCHRITTE.map((s) => ({ ...s, stand: 'nicht_erreicht', grund: '' }));
  const setze = (id, stand, grund = '') => Object.assign(ergebnis.find((s) => s.id === id), { stand, grund });
  let gesperrt = null;
  const sperre = (id, grund) => { setze(id, 'gesperrt', grund); gesperrt = gesperrt ?? grund; };

  // 1 Medium
  const mf = pruefeMedium(medium, eintrag, schluessel);
  if (mf) sperre('medium', mf); else setze('medium', 'erfuellt');
  // 2 Erkennung durch die vorhandene Firmware: nur mit aktivierbarem Installationsadapter, belegtem Weg und Gerätetest
  const ad = sim && adapter ? adapter : adapterNach(eintrag.adapter ?? '');
  const akt = aktivierbar(ad, { geraetetest: nachgewiesen(eintrag, 'erkennung') });
  if (!gesperrt) {
    if (!eintrag.adapter && !(sim && adapter)) sperre('erkennung', 'Kein Installationsadapter für dieses Gerät');
    else if (!akt.ok) sperre('erkennung', `Installationsadapter ${ad?.name ?? eintrag.adapter} nicht aktivierbar: ${akt.gruende.join('; ')}`);
    else if (bewertung.software.felder.find((f) => f.feld === 'installationsweg').stand !== 'erfuellt') sperre('erkennung', 'Kein nachgewiesener Installationsweg für dieses Gerät');
    else setze('erkennung', sim ? 'simuliert' : 'erfuellt');
  }
  // 3 Menü: nur beim automatischen Start und mit Nachweis; beim manuellen Start gilt das belegte Verfahren
  if (!gesperrt) {
    if (ad?.start === 'automatisch' && nachgewiesen(eintrag, 'menue')) setze('menue', sim ? 'simuliert' : 'erfuellt');
    else if (ad?.start === 'manuell') setze('menue', 'manuell', `Manueller USB-Start: ${ad.aufruf.text}`);
    else setze('menue', 'nicht_nachgewiesen', 'Kein automatisches Installationsmenü nachgewiesen; Start nur über das belegte Verfahren des Geräts');
  }
  // 4 Kompatibilität (Hardware und Software getrennt)
  if (!gesperrt) {
    const abc = Object.values(bewertung.bewertungen).map((b) => `${b.kurz} ${b.status}`).join(', ');
    if (!bewertung.freigabe) sperre('pruefung', `${MELDUNG_NICHT_UNTERSTUETZT} (${abc}) ${bewertung.begruendung.join('; ')}`);
    else setze('pruefung', 'erfuellt');
  }
  // Wiederherstellbarkeit vor der Bestätigung: ohne belegten Rückweg wird nicht einmal gefragt
  const wh = pruefeWiederherstellung(bewertung, ad);
  if (!gesperrt && !wh.ok) sperre('bestaetigung', `Wiederherstellbarkeit nicht nachgewiesen: ${wh.gruende.join('; ')}`);
  // 5 Bestätigung: der Dialog erscheint nur, wenn alles davor nachgewiesen ist
  const dialogErreicht = !gesperrt;
  if (!gesperrt) {
    if (bestaetigung !== bestaetigungstext(eintrag.id)) sperre('bestaetigung', `Nicht bestätigt (erwartet: ${bestaetigungstext(eintrag.id)})`);
    else setze('bestaetigung', 'erfuellt');
  }
  // 6 bis 8: Schreiben nur mit belegter Recovery; für echte Geräte gibt es keinen Schreibadapter
  if (!gesperrt) {
    if (bewertung.software.felder.find((f) => f.feld === 'recovery').stand !== 'erfuellt') sperre('installation', 'Kein Schreiben bei unbekannter Recovery-Möglichkeit');
    else if (!sim) sperre('installation', 'Für echte Geräte ist kein Installationsadapter freigegeben');
    else for (const id of ['installation', 'neustart', 'oberflaeche']) setze(id, 'simuliert', 'Nur Simulation, nichts geschrieben');
  }

  const status = gesperrt ? 'GESPERRT' : sim ? 'SIMULATION BESTANDEN' : 'GESPERRT';
  return {
    id: eintrag.id,
    status,
    meldung: bewertung.status === 'UNTERSTÜTZT' ? null : MELDUNG_NICHT_UNTERSTUETZT,
    begruendung: bewertung.begruendung,
    grund: gesperrt,
    autostart_behauptet: ergebnis.find((s) => s.id === 'menue').stand === 'erfuellt',
    boot: bewertung.boot,   // eine der sechs Ergebnisklassen; keine Freigabe, nur Einordnung des Bootwegs
    bewertungen: bewertung.bewertungen,
    wiederherstellung: wh,
    dialog: dialogErreicht ? bestaetigungsdialog(eintrag, ad) : null,
    adapter: ad ? { id: ad.id, art: ad.art, start: ad.start, aktivierbar: akt.ok, gruende: akt.gruende } : null,
    schritte: ergebnis,
    geschrieben: false,
  };
}
