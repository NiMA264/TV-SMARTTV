// Befehle zur USB-Nachrüstung: Datenbank, Prüfung je Gerät, USB-Wege je Plattform, Installationsablauf.
// Alles nur lesend: kein Befehl schreibt auf einen Fernseher oder einen Datenträger.
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { ladeDatenbank } from './nachruestung/datenbank.js';
import { bewerteNachruestung } from './nachruestung/bewertung.js';
import { kompatibilitaetTabelle, kompatibilitaetsExport } from './nachruestung/export.js';
import { projektversion } from './runtime-bauen.js';
import { installationsablauf, ladeMediumOrdner, waehleProfil } from './nachruestung/installer.js';
import { usbWege } from './nachruestung/usb-wege.js';
import { ARTEN, STARTARTEN, aktivierbar, ladeAdapter } from './nachruestung/adapter.js';
import { BEFUNDARTEN, BEFUNDSTAENDE, EINSTUFUNGEN, ENTSCHEIDUNGEN, SYSTEMPROFIL } from './nachruestung/felder.js';

const STAND = { erfuellt: 'erfüllt', nicht_erfuellt: 'NICHT ERFÜLLT', ungeprueft: 'UNGEPRÜFT' };
const abc = (b) => Object.values(b.bewertungen).map((x) => `${x.kurz} ${x.status}`).join(', ');

function eintragOder(db, id) {
  const e = db.eintraege.get(id ?? '');
  if (!e) throw new Error(`Kein Eintrag "${id ?? ''}". Vorhanden: ${[...db.eintraege.keys()].join(', ') || 'keine'}`);
  return e;
}

export function nachruestung(katalog, unter, argument, werte, zeige) {
  const db = ladeDatenbank();
  for (const f of db.fehler) zeige(`Ausgeschlossen: ${f.datei}: ${f.gruende.join('; ')}`);
  if (!unter || unter === 'liste') {
    const zeilen = [...db.eintraege.values()].map((e) => ({ e, b: bewerteNachruestung(e) }));
    if (werte.json) return console.log(JSON.stringify(zeilen.map(({ e, b }) => ({ id: e.id, bezeichnung: e.bezeichnung, ...b })), null, 2));
    zeige(`Kompatibilitätsdatenbank: ${zeilen.length} Geräte, ${db.fehler.length} ausgeschlossen`);
    for (const { e, b } of zeilen) {
      const ana = b.befunde.filter((x) => x.stand === 'analysiert').length;
      zeige(`  ${e.id.padEnd(24)} ${b.status.padEnd(14)} [${b.einstufung_text}] Boot: ${b.boot.text}; ${abc(b)}${ana ? `; ${ana} Befund(e) analysiert` : ''}; ${ENTSCHEIDUNGEN[b.entscheidung.stand].split(' (')[0]}  (${e.bezeichnung ?? ''})`);
    }
    zeige(`Freigegeben: ${zeilen.filter(({ b }) => b.freigabe).length}`);
    zeige(Object.entries(EINSTUFUNGEN).map(([k, t]) => `${t}: ${zeilen.filter(({ b }) => b.einstufung === k).length}`).join('; '));
    zeige(`Systemprofil: ${SYSTEMPROFIL.titel}`);
    return undefined;
  }
  if (unter === 'export') {
    // Kompatibilitätsdaten für das Installationsmenü auf dem Gerät (kompatibilitaet.json).
    const daten = kompatibilitaetsExport(db, { version: projektversion() });
    const text = JSON.stringify(daten, null, 2);
    if (werte.tabelle) {
      // Flaches Format für das Gerätemenü (kompatibilitaet.tsv).
      writeFileSync(werte.tabelle, kompatibilitaetTabelle(daten));
      zeige(`Gerätetabelle geschrieben: ${werte.tabelle} (${daten.geraete.length} Geräte)`);
    }
    if (werte.nach) {
      writeFileSync(werte.nach, text);
      zeige(`Kompatibilitätsdaten geschrieben: ${werte.nach} (${daten.geraete.length} Geräte, Schema ${daten.schema}, Systemprofil ${daten.systemprofil.flash_bytes} Byte Flash / ${daten.systemprofil.ram_bytes} Byte RAM)`);
      return undefined;
    }
    if (!werte.tabelle) console.log(text);
    return undefined;
  }
  if (unter === 'erkennen') {
    const p = waehleProfil(db, { modell: werte.modell ?? null, mainboard: werte.board ?? null });
    if (werte.json) return console.log(JSON.stringify({ ...p, eintrag: p.eintrag?.id ?? null }, null, 2));
    zeige(p.grund);
    if (p.eintrag) {
      const b = bewerteNachruestung(p.eintrag);
      zeige(`Profil ${p.eintrag.id}: ${b.status}; ${abc(b)}`);
      if (b.meldung) zeige(`${b.meldung}\nBegründung: ${b.begruendung.join('; ')}`);
    } else zeige('Ohne sicher erkanntes Profil wird nichts installiert.');
    return undefined;
  }
  if (unter === 'pruefen') {
    const b = bewerteNachruestung(eintragOder(db, argument));
    if (werte.json) return console.log(JSON.stringify(b, null, 2));
    zeige(`${argument}: ${b.status}`);
    zeige(`Einstufung: ${b.einstufung_text}`);
    const pz = [...b.profil.unterschritten, ...b.profil.ausreichend];
    zeige(`Systemprofil ${b.profil.profil}: ${pz.join('; ') || 'keine belegten Kennzahlen'}${b.profil.offen.length ? ` (offen: ${b.profil.offen.join(', ')})` : ''}`);
    if (b.meldung) zeige(`\n${b.meldung}\nBegründung: ${b.begruendung.join('; ')}`);
    zeige('');
    for (const x of Object.values(b.bewertungen)) {
      zeige(`${x.kurz}. ${x.titel}: ${x.status}${x.hinweis ? ` (${x.hinweis})` : ''}`);
      if (x.offen.length) zeige(`   offen: ${x.offen.join('; ')}`);
    }
    zeige(`\nBootfähigkeit: ${b.boot.text}${b.boot.status !== b.boot.gespeichert ? ` (technisch: ${b.boot.gespeichert_text})` : ''}`);
    if (b.boot.merkmale.length) zeige(`  Gleichzeitige Merkmale: ${b.boot.merkmale.map((x) => x.text).join('; ')}`);
    for (const x of b.boot.felder) {
      if (!x.implementierung && !x.konfiguration) continue;
      zeige(`  ${x.titel}:`);
      if (x.implementierung) zeige(`     Implementierung (Quelle): ${x.implementierung}`);
      if (x.konfiguration) zeige(`     Konfiguration (Gerät): ${x.konfiguration}`);
    }
    const el = b.entscheidungslogik;
    zeige('\nEntscheidungslogik:');
    zeige(`  1. Nachgewiesen: ${el.nachgewiesen.join('; ') || 'nichts belastbar belegt'}`);
    zeige(`  2. Unbekannt: ${el.unbekannt.join('; ') || 'keine offenen Felder'}`);
    zeige(`  3. Für das Systemprofil nicht erfüllt: ${el.nicht_erfuellt_profil.join('; ') || 'keine belegte Unterschreitung'}`);
    zeige(`  4. Auslösender neuer Beleg: ${el.ausloeser}`);
    zeige(`\nWeitere Untersuchung: ${ENTSCHEIDUNGEN[b.entscheidung.stand]}. ${b.entscheidung.grund}`);
    if (b.befunde.length) {
      zeige('\nTechnische Befunde (intern, ohne Einfluss auf die Freigabe):');
      for (const x of b.befunde) zeige(`  ${BEFUNDARTEN[x.art]} – ${BEFUNDSTAENDE[x.stand]}: ${x.gegenstand}\n    ${x.ergebnis}`);
    }
    for (const g of ['hardware', 'software']) {
      zeige(`\n${g === 'hardware' ? 'Hardware' : 'Software'}: ${b[g].status}`);
      for (const f of b[g].felder) zeige(`  ${STAND[f.stand].padEnd(14)} ${f.titel}${f.wert ? `: ${f.wert}` : ''}${f.hinweis ? ` (${f.hinweis})` : ''}`);
    }
    if (b.naechste.length) {
      zeige('\nNächste Schritte zur Klärung (nur lesend):');
      for (const n of b.naechste) zeige(`  ${n.titel}: ${n.wege.join(' | ')}`);
    }
    return undefined;
  }
  if (unter === 'usb-wege') {
    const z = usbWege(katalog);
    if (werte.json) return console.log(JSON.stringify(z, null, 2));
    for (const p of z) {
      zeige(`\n${p.name}`);
      zeige(`  Herstellerupdate per USB: ${p.herstellerupdate.stand}. ${p.herstellerupdate.grund}`);
      zeige(`  App per USB-Stick:        ${p.app.stand}. ${p.app.grund}`);
      zeige(`  Installationsweg (USB):   ${p.installationsweg.stand}. ${p.installationsweg.grund}`);
      zeige(`  Eigenes System per USB:   ${p.eigenes_system.stand}. ${p.eigenes_system.grund}`);
    }
    return undefined;
  }
  if (unter === 'adapter') {
    const { adapter, fehler } = ladeAdapter();
    for (const f of fehler) zeige(`Ausgeschlossen: ${f}`);
    if (werte.json) return console.log(JSON.stringify(adapter.map((a) => ({ ...a, pruefung: aktivierbar(a) })), null, 2));
    for (const a of adapter) {
      const r = aktivierbar(a);
      zeige(`\n${a.name} [${a.id}]\n  ${ARTEN[a.art]}; ${STARTARTEN[a.start]}\n  Aufruf: ${a.aufruf.text}\n  Paket: ${a.paket.text}\n  Wiederherstellung: ${a.wiederherstellung.text}`);
      zeige(`  Aktivierbar: ${r.ok ? 'ja' : `nein (${r.gruende.join('; ')})`}`);
    }
    return undefined;
  }
  if (unter === 'installieren') {
    const e = eintragOder(db, argument);
    let medium = null;
    if (werte.medium && statSync(werte.medium).isDirectory()) {
      const m = ladeMediumOrdner(werte.medium);
      if (m.fehler) zeige(`Medium: ${m.fehler}`);
      medium = m.manifest ? m : null;
    } else if (werte.medium) {
      medium = { manifest: JSON.parse(readFileSync(werte.medium, 'utf8')), abbild: werte.abbild ? readFileSync(werte.abbild) : null };
    }
    const schluessel = werte.schluessel ? readFileSync(werte.schluessel, 'utf8') : null;
    const r = installationsablauf(e, { medium, schluessel, bestaetigung: werte.bestaetigen ?? null });
    if (werte.json) return console.log(JSON.stringify(r, null, 2));
    zeige(`${argument}: ${r.status}${r.meldung ? `\n${r.meldung}\nBegründung: ${r.begruendung.join('; ')}` : ''}`);
    zeige(`Kompatibilität: ${Object.values(r.bewertungen).map((x) => `${x.kurz} ${x.titel}: ${x.status}`).join(' | ')}`);
    for (const s of r.schritte) zeige(`  ${s.nr}. ${s.titel}: ${s.stand}${s.grund ? ` (${s.grund})` : ''}`);
    if (r.dialog) zeige(`\nBestätigung:\n  ${r.dialog.join('\n  ')}`);
    zeige('Nichts wurde geschrieben.');
    if (r.status !== 'SIMULATION BESTANDEN') process.exitCode = 1;
    return undefined;
  }
  throw new Error('nachruestung [liste | pruefen ID | erkennen --modell M | --board B | usb-wege | adapter | export [--nach DATEI] | installieren ID --medium ORDNER|MANIFEST [--abbild DATEI] --schluessel PEM --bestaetigen TEXT]');
}
