// USB-Nachrüstung: Kompatibilitätsdatenbank, getrennte Hardware-/Softwareprüfung, Installationsablauf, Empfangsschicht.
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { WURZEL, ladeKatalog } from '../src/kern/katalog.js';
import { bewerteNachruestung } from '../src/nachruestung/bewertung.js';
import { ladeDatenbank } from '../src/nachruestung/datenbank.js';
import { BOOTFELDER, BOOTSTAND, EINSTUFUNGEN, FELDER, GRUENDE, MELDUNG_NICHT_UNTERSTUETZT, SYSTEMPROFIL, pruefeEintrag } from '../src/nachruestung/felder.js';
import { bestaetigungstext, installationsablauf, ladeMediumOrdner, mediumText, waehleProfil } from '../src/nachruestung/installer.js';
import { usbWege } from '../src/nachruestung/usb-wege.js';
import { SPERRE_UNBEKANNT, kompatibilitaetTabelle, kompatibilitaetsExport } from '../src/nachruestung/export.js';

const lies = (...p) => readFileSync(join(WURZEL, ...p), 'utf8');
const ZUSATZHARDWARE = /kauf|zusatzhardware|tv-box|streaming-stick|usb-tuner|entwicklungsplatine/i;

// Prüfeintrag: alle Felder belegt erfüllt, nur für diese Prüfungen (simulation: true)
function voll({ simulation = true, ...ueber } = {}) {
  const felder = Object.fromEntries(Object.keys(FELDER).map((k) => [k, { wert: `Prüfwert ${k}`, erfuellt: true, beleg: 'test' }]));
  return {
    schema: 1, id: 'pruefgeraet', rolle: 'referenz', simulation,
    quellen: { test: { art: 'geraetetest', fundstelle: 'simulierter Gerätetest (nur Prüfung)' }, suche: { art: 'suchauszug', fundstelle: 'x' } },
    felder,
    installationsweg: { nachweise: { erkennung: 'test', menue: 'test' } },
    ...ueber,
  };
}

// Pruefadapter (nur Simulation): fremdes System, alle Teile mit Herstellerdokument belegt
const q = { art: 'herstellerdoku', guete: 'A', fundstelle: 'Prüfquelle' };
const SIM_ADAPTER = { id: 'pruef', name: 'Prüfadapter', art: 'fremdsystem', start: 'automatisch',
  aufruf: { text: 'x', quelle: q }, paket: { text: 'x', quelle: q }, wiederherstellung: { text: 'x', quelle: q } };

function medium(eintrag, schluessel, { abbild = Buffer.from('systemabbild'), geraete = [eintrag.id], falsch = false } = {}) {
  const manifest = { format: 'tvs-installation', version: 1, system_version: '0.10.0', geraete, sha256: createHash('sha256').update(abbild).digest('hex') };
  manifest.signatur = sign(null, Buffer.from(mediumText(manifest) + (falsch ? 'x' : '')), schluessel.privateKey).toString('base64');
  return { manifest, abbild };
}

test('Datenbank: echte Geräte geladen, keins freigegeben, fehlende Angaben sind UNGEPRÜFT', () => {
  const db = ladeDatenbank();
  assert.deepEqual(db.fehler, []);
  assert.ok(db.eintraege.has('orion-clb32b700') && db.eintraege.has('dyon-modell-unbekannt'));
  for (const e of db.eintraege.values()) {
    const b = bewerteNachruestung(e);
    assert.ok(['UNGEPRÜFT', 'NICHT UNTERSTÜTZT'].includes(b.status), e.id);
    assert.equal(b.meldung, MELDUNG_NICHT_UNTERSTUETZT);
    assert.equal(b.meldung, 'Dieser Fernseher wird von TV-SMARTTV derzeit nicht unterstützt.');
    assert.ok(b.begruendung.includes(GRUENDE.kein_installationsweg) && b.begruendung.includes(GRUENDE.recovery));
    assert.ok(b.naechste.length > 0 && b.naechste.every((n) => n.wege.length > 0));
    assert.equal(e.simulation, undefined);
  }
  // USB-05: Ein Ausschluss allein wegen der heutigen Systemgröße gilt nicht; 17MB82S (etwa 10 MB Flash) ist UNGEPRÜFT,
  // bleibt aber aus anderen Gründen zurückgestellt
  const mb82 = bewerteNachruestung(db.eintraege.get('vestel-17mb82s'));
  assert.equal(mb82.status, 'UNGEPRÜFT');
  assert.equal(mb82.hardware.felder.find((f) => f.feld === 'speicher').stand, 'ungeprueft');
  assert.match(mb82.hardware.felder.find((f) => f.feld === 'speicher').hinweis, /aktuellen Systemprofils.*Kein allgemeiner Ausschluss/s);
  assert.equal(mb82.entscheidung.stand, 'zurueckgestellt');
  assert.doesNotMatch(mb82.entscheidung.grund, /nachweislich zu klein/);
  for (const id of ['orion-clb32b700', 'dyon-modell-unbekannt', 'philips-43pus7505', 'sony-gn1s-fy15', 'vestel-17mb110']) {
    assert.equal(bewerteNachruestung(db.eintraege.get(id)).status, 'UNGEPRÜFT', id);
  }
  const orion = bewerteNachruestung(db.eintraege.get('orion-clb32b700'));
  assert.equal(orion.hardware.felder.find((f) => f.feld === 'hersteller_modell').stand, 'erfuellt');
  assert.equal(orion.software.felder.find((f) => f.feld === 'betriebssystem').stand, 'ungeprueft', 'Suchauszug ist kein Beleg');
});

test('Drei Einstufungen: nachgewiesen kompatibel, ungeprüft, für das aktuelle Systemprofil nachweislich ungeeignet', () => {
  const db = ladeDatenbank();
  assert.equal(db.eintraege.size, 16, 'alle 16 Einträge erhalten');
  const zahl = { kompatibel: 0, ungeprueft: 0, ungeeignet: 0 };
  for (const e of db.eintraege.values()) {
    const b = bewerteNachruestung(e);
    assert.equal(b.einstufung_text, EINSTUFUNGEN[b.einstufung]);
    zahl[b.einstufung] += 1;
  }
  assert.deepEqual(zahl, { kompatibel: 0, ungeprueft: 15, ungeeignet: 1 });
  // 17MB82S: belegt 10,5 MB Flash gegen gemessenen Profilbedarf; Status bleibt UNGEPRÜFT (kein allgemeiner Ausschluss)
  const mb82 = bewerteNachruestung(db.eintraege.get('vestel-17mb82s'));
  assert.equal(mb82.einstufung, 'ungeeignet');
  assert.equal(mb82.status, 'UNGEPRÜFT');
  assert.equal(mb82.profil.stand, 'ungeeignet');
  assert.ok(mb82.begruendung.some((g) => g.startsWith(EINSTUFUNGEN.ungeeignet)));
  // Herstellerupdate belegt, Speicher rechnerisch ausreichend: trotzdem nur ungeprüft
  const mb110 = bewerteNachruestung(db.eintraege.get('vestel-17mb110'));
  assert.equal(mb110.bewertungen.usb_erkennung.status, 'UNGEPRÜFT');
  assert.equal(mb110.profil.stand, 'rechnerisch_ausreichend');
  assert.equal(mb110.einstufung, 'ungeprueft');
  // 17MB97: 268,4 MB NAND gegen 248,9 MB ist knapp, Feld nicht mehr als erfüllt geführt
  assert.equal(bewerteNachruestung(db.eintraege.get('vestel-17mb97')).hardware.felder.find((f) => f.feld === 'speicher').stand, 'ungeprueft');
  // Profilbedarf gemessen, nicht geschätzt
  assert.equal(SYSTEMPROFIL.flash_bytes, 247_463_936 + 1_448_256);
  // Simulierter Vollnachweis: kompatibel; derselbe Eintrag mit zu kleinem belegtem Flash: ungeeignet, keine Freigabe
  const ok = bewerteNachruestung(voll());
  assert.equal(ok.einstufung, 'kompatibel');
  assert.equal(ok.freigabe, true);
  const klein = bewerteNachruestung(voll({ kennzahlen: { flash_bytes: 8_388_608, ram_bytes: null, beleg: 'test' } }));
  assert.equal(klein.einstufung, 'ungeeignet');
  assert.equal(klein.freigabe, false);
  assert.equal(klein.status, 'UNGEPRÜFT');
  // nicht belastbarer Beleg ergibt nie "ungeeignet"
  assert.equal(bewerteNachruestung(voll({ kennzahlen: { flash_bytes: 1, ram_bytes: 1, beleg: 'suche' } })).profil.stand, 'ungeprueft');
  assert.deepEqual(pruefeEintrag(voll({ kennzahlen: { flash_bytes: -1, ram_bytes: null, beleg: 'fehlt' } }), { simulationErlaubt: true }),
    ['kennzahlen.flash_bytes muss eine positive Ganzzahl oder null sein', 'kennzahlen.beleg verweist auf keine Quelle']);
});

test('Bootfähigkeitsmatrix: zwölf Felder, Implementierung getrennt von Konfiguration, sechs Ergebnisklassen, keine Freigabe', () => {
  const db = ladeDatenbank();
  // jedes Gerät hat alle zwölf Matrixfelder im Ergebnis
  for (const e of db.eintraege.values()) {
    const b = bewerteNachruestung(e);
    assert.deepEqual(b.boot.felder.map((f) => f.feld), Object.keys(BOOTFELDER), e.id);
    assert.ok(BOOTSTAND[b.boot.status], e.id);
    assert.equal(b.boot.text, BOOTSTAND[b.boot.status]);
  }
  // Sechs Klassen richtig zugeordnet
  assert.equal(bewerteNachruestung(db.eintraege.get('sony-gn1s-fy15')).boot.status, 'schutz_ungeprueft');
  assert.equal(bewerteNachruestung(db.eintraege.get('vestel-17mb110')).boot.status, 'herstellerupdate_nachgewiesen');
  assert.equal(bewerteNachruestung(db.eintraege.get('philips-43pus7505')).boot.status, 'herstellerupdate_nachgewiesen');
  assert.equal(bewerteNachruestung(db.eintraege.get('android-tv')).boot.status, 'bootmechanismus_unbekannt', 'ohne bootfaehigkeit: unbekannt');
  // Profil-Ungeeignetheit hat Vorrang vor der gespeicherten Bootfähigkeit
  assert.equal(bewerteNachruestung(db.eintraege.get('vestel-17mb82s')).boot.status, 'profil_ungeeignet');
  // Implementierung (Quelltext) und Konfiguration (Gerät) getrennt sichtbar
  const sony = bewerteNachruestung(db.eintraege.get('sony-gn1s-fy15'));
  const sonyErz = sony.boot.felder.find((f) => f.feld === 'signatur_erzwingung');
  assert.match(sonyErz.implementierung, /OTP/);
  assert.match(sonyErz.konfiguration, /NICHT nachgewiesen/i);
  // Mehrere Merkmale gleichzeitig; die zusammenfassende Klasse verdeckt keinen Befund
  const sk = sony.boot.merkmale.map((x) => x.schluessel);
  assert.ok(['signatur_implementiert', 'signatur_erzwingung_unbekannt', 'usb_boot_kernel_unbekannt', 'treiber_unvollstaendig'].every((x) => sk.includes(x)));
  assert.ok(!sk.includes('usb_update_dokumentiert'), 'Sony: Update für diese Modelle nicht dokumentiert');
  const vk = bewerteNachruestung(db.eintraege.get('vestel-17mb110')).boot.merkmale.map((x) => x.schluessel);
  assert.ok(vk.includes('usb_update_dokumentiert') && !vk.includes('signatur_implementiert'));
  // Profil-Override verdeckt die gespeicherte Bootklasse nicht
  const mb82b = bewerteNachruestung(db.eintraege.get('vestel-17mb82s')).boot;
  assert.equal(mb82b.status, 'profil_ungeeignet');
  assert.equal(mb82b.gespeichert, 'herstellerupdate_nachgewiesen');
  // Entscheidungslogik: vier Fragen beantwortet
  assert.ok(sony.entscheidungslogik.unbekannt.length > 0 && sony.entscheidungslogik.nicht_erfuellt_profil.length === 0);
  assert.match(sony.entscheidungslogik.ausloeser, /OTP/);
  assert.ok(bewerteNachruestung(db.eintraege.get('vestel-17mb82s')).entscheidungslogik.nicht_erfuellt_profil.length > 0);
  // Eine Bootklasse ergibt NIE eine Freigabe: fremdsystem_nachgewiesen bei offenem Recovery bleibt gesperrt
  const e = voll();
  e.felder.recovery = { wert: null, erfuellt: null, beleg: null };
  e.bootfaehigkeit = { status: 'fremdsystem_nachgewiesen', beleg: 'test', felder: {} };
  const b = bewerteNachruestung(e);
  assert.equal(b.boot.status, 'fremdsystem_nachgewiesen');
  assert.equal(b.freigabe, false, 'Bootklasse darf keine Freigabe erzeugen');
  assert.notEqual(b.einstufung, 'kompatibel');
  // Validierung der neuen Struktur
  assert.ok(pruefeEintrag(voll({ bootfaehigkeit: { status: 'quatsch', beleg: 'test', felder: {} } }), { simulationErlaubt: true }).includes('bootfaehigkeit.status unbekannt'));
  assert.ok(pruefeEintrag(voll({ bootfaehigkeit: { status: 'usb_start_nachgewiesen', beleg: 'fehlt', felder: {} } }), { simulationErlaubt: true }).includes('bootfaehigkeit.beleg verweist auf keine Quelle'));
  assert.ok(pruefeEintrag(voll({ bootfaehigkeit: { status: 'usb_start_nachgewiesen', beleg: 'test', felder: { unbekannt: {} } } }), { simulationErlaubt: true }).includes('bootfaehigkeit.felder: unbekanntes Feld unbekannt'));
  assert.ok(pruefeEintrag(voll({ bootfaehigkeit: { status: 'usb_start_nachgewiesen', beleg: 'test', felder: { boot_rom: { implementierung: 5, konfiguration: null, beleg: null } } } }), { simulationErlaubt: true }).includes('bootfaehigkeit.boot_rom.implementierung muss Text oder null sein'));
});

test('dreizehn Pflichtfelder, Hardware und Software getrennt', () => {
  assert.equal(Object.keys(FELDER).length, 13);
  const hw = Object.entries(FELDER).filter(([, f]) => f.gruppe === 'hardware').map(([k]) => k);
  const sw = Object.entries(FELDER).filter(([, f]) => f.gruppe === 'software').map(([k]) => k);
  assert.deepEqual(hw, ['hersteller_modell', 'mainboard_soc', 'speicher', 'anzeige_audio', 'netzwerk', 'fernbedienung', 'dvb_tuner', 'tuner_treiber']);
  assert.deepEqual(sw, ['betriebssystem', 'installationsweg', 'usb_update', 'signatur', 'recovery']);
  const b = bewerteNachruestung(voll());
  assert.equal(b.status, 'UNTERSTÜTZT');
  assert.equal(b.hardware.status, 'ERFÜLLT');
  assert.equal(b.software.status, 'ERFÜLLT');
  assert.equal(b.meldung, null);
  // Software erfüllt, Hardware nicht: getrennt sichtbar
  const e = voll();
  e.felder.speicher = { wert: '64 MB RAM', erfuellt: false, beleg: 'test' };
  const c = bewerteNachruestung(e);
  assert.equal(c.hardware.status, 'NICHT ERFÜLLT');
  assert.equal(c.software.status, 'ERFÜLLT');
  assert.equal(c.status, 'NICHT UNTERSTÜTZT');
  assert.deepEqual(c.begruendung, [GRUENDE.speicher]);
});

test('nur belastbare Belege zählen; belegte Gegenbefunde ergeben die richtige Begründung', () => {
  const e = voll();
  e.felder.tuner_treiber = { wert: 'Treiber vorhanden laut Forum', erfuellt: true, beleg: 'suche' };
  const b = bewerteNachruestung(e);
  assert.equal(b.status, 'UNGEPRÜFT');
  assert.match(b.hardware.felder.find((f) => f.feld === 'tuner_treiber').hinweis, /nicht belastbar/);
  assert.deepEqual(b.begruendung, [GRUENDE.hardware_unbekannt]);
  const s = voll();
  s.felder.signatur = { wert: 'nur herstellersignierte Updates', erfuellt: false, beleg: 'test' };
  assert.deepEqual(bewerteNachruestung(s).begruendung, [GRUENDE.signatur]);
  const r = voll();
  r.felder.recovery = { wert: null, erfuellt: null, beleg: null };
  assert.deepEqual(bewerteNachruestung(r).begruendung, [GRUENDE.recovery]);
  const w = voll();
  w.felder.usb_update = { wert: null, erfuellt: null, beleg: null };
  assert.deepEqual(bewerteNachruestung(w).begruendung, [GRUENDE.kein_installationsweg]);
});

test('Eintragsprüfung: Pflichtfelder, Bewertung nur mit Beleg, keine Simulation in der Datenbank', () => {
  const e = voll({ simulation: undefined });
  delete e.simulation;
  assert.deepEqual(pruefeEintrag(e), []);
  const ohne = structuredClone(e);
  delete ohne.felder.recovery;
  assert.ok(pruefeEintrag(ohne).some((f) => /Pflichtfeld recovery/.test(f)));
  const unbelegt = structuredClone(e);
  unbelegt.felder.signatur = { wert: 'x', erfuellt: true, beleg: null };
  assert.ok(pruefeEintrag(unbelegt).some((f) => /braucht einen Beleg/.test(f)));
  assert.ok(pruefeEintrag(voll()).some((f) => /simulation/.test(f)));
  assert.deepEqual(pruefeEintrag(voll(), { simulationErlaubt: true }), []);
  const ordner = mkdtempSync(join(tmpdir(), 'tvs-db-'));
  try {
    writeFileSync(join(ordner, 'pruefgeraet.json'), JSON.stringify(voll()));
    writeFileSync(join(ordner, 'kaputt.json'), '{');
    const db = ladeDatenbank(ordner);
    assert.equal(db.eintraege.size, 0, 'simulierter Eintrag wird nie geladen');
    assert.equal(db.fehler.length, 2);
  } finally {
    rmSync(ordner, { recursive: true, force: true });
  }
});

test('Installationsablauf: echte Geräte gesperrt, nichts geschrieben, kein behaupteter Autostart', () => {
  const k = generateKeyPairSync('ed25519');
  const pem = k.publicKey.export({ type: 'spki', format: 'pem' });
  for (const e of ladeDatenbank().eintraege.values()) {
    for (const simulation of [false, true]) {
      const r = installationsablauf(e, { medium: medium(e, k), schluessel: pem, bestaetigung: bestaetigungstext(e.id), simulation });
      assert.equal(r.status, 'GESPERRT', e.id);
      assert.equal(r.geschrieben, false);
      assert.equal(r.autostart_behauptet, false);
      assert.equal(r.meldung, MELDUNG_NICHT_UNTERSTUETZT);
      assert.equal(r.schritte.find((s) => s.id === 'erkennung').stand, 'gesperrt');
      assert.equal(r.schritte.find((s) => s.id === 'installation').stand, 'nicht_erreicht');
    }
  }
  // Alle Felder belegt, aber kein Simulationseintrag: ohne Schreibadapter keine Installation
  const echt = voll({ simulation: undefined });
  delete echt.simulation;
  const r = installationsablauf(echt, { medium: medium(echt, k), schluessel: pem, bestaetigung: bestaetigungstext(echt.id), simulation: true });
  assert.equal(r.status, 'GESPERRT');
  assert.match(r.grund, /[Kk]ein Installationsadapter/);
});

test('Installationsablauf in der Simulation: acht Schritte, jede Sperre greift', () => {
  const k = generateKeyPairSync('ed25519');
  const pem = k.publicKey.export({ type: 'spki', format: 'pem' });
  const e = voll();
  const ok = installationsablauf(e, { medium: medium(e, k), schluessel: pem, bestaetigung: bestaetigungstext(e.id), simulation: true, adapter: SIM_ADAPTER });
  assert.equal(ok.status, 'SIMULATION BESTANDEN');
  assert.deepEqual(ok.schritte.map((s) => s.nr), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.ok(ok.schritte.slice(5).every((s) => s.stand === 'simuliert'));
  assert.equal(ok.geschrieben, false);
  const lauf = (eintrag, opt = {}) => installationsablauf(eintrag, { medium: medium(eintrag, k), schluessel: pem, bestaetigung: bestaetigungstext(eintrag.id), simulation: true, adapter: SIM_ADAPTER, ...opt });
  const sperre = (r) => r.schritte.find((s) => s.stand === 'gesperrt');
  assert.match(sperre(lauf(e, { medium: medium(e, k, { falsch: true }) })).grund, /Signatur/);
  const kaputt = medium(e, k);
  kaputt.abbild = Buffer.from('verändert');
  assert.match(sperre(lauf(e, { medium: kaputt })).grund, /Prüfsumme/);
  assert.match(sperre(lauf(e, { medium: medium(e, k, { geraete: ['anderes-geraet'] }) })).grund, /nicht für dieses Gerät/);
  assert.match(sperre(lauf(e, { schluessel: null })).grund, /Prüfschlüssel/);
  assert.equal(sperre(lauf(e, { bestaetigung: 'ja' })).id, 'bestaetigung');
  // ohne Menü-Nachweis: kein Autostart behauptet, Ablauf über das belegte Verfahren
  const ohneMenue = voll({ installationsweg: { nachweise: { erkennung: 'test' } } });
  const m = lauf(ohneMenue);
  assert.equal(m.schritte.find((s) => s.id === 'menue').stand, 'nicht_nachgewiesen');
  assert.equal(m.autostart_behauptet, false);
  // ohne Erkennungsnachweis: keine Freigabe
  assert.equal(sperre(lauf(voll({ installationsweg: { nachweise: {} } }))).id, 'erkennung');
  // unbekannte Recovery: kein Schreiben (die Kompatibilitätsprüfung sperrt bereits)
  const r = voll();
  r.felder.recovery = { wert: null, erfuellt: null, beleg: null };
  const rr = lauf(r);
  assert.equal(rr.status, 'GESPERRT');
  assert.ok(rr.schritte.slice(5).every((s) => s.stand !== 'simuliert'));
});

test('USB-Wege je Plattform: aus den Adaptern, eigenes System nirgends belegt', () => {
  const katalog = ladeKatalog();
  const z = usbWege(katalog);
  assert.equal(z.length, katalog.adapter.size);
  assert.ok(z.every((p) => p.eigenes_system.stand === 'nicht belegt'));
  const tizen = z.find((p) => p.plattform === 'tizen');
  assert.equal(tizen.herstellerupdate.stand, 'dokumentiert');
  assert.equal(tizen.installationsweg.stand, 'nicht vorgesehen');
  assert.ok(tizen.herstellerupdate.quellen.length > 0);
});

test('keine Zusatzhardware empfohlen oder vorausgesetzt, Kern ohne Marken', () => {
  const texte = ['felder.js', 'bewertung.js', 'installer.js', 'usb-wege.js'].map((d) => lies('src', 'nachruestung', d)).join('\n')
    + lies('src', 'cli-nachruestung.js');
  const ohneKommentar = texte.replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(ohneKommentar, ZUSATZHARDWARE);
  for (const e of ladeDatenbank().eintraege.values()) assert.doesNotMatch(JSON.stringify(bewerteNachruestung(e)), ZUSATZHARDWARE);
  const marken = readdirSync(join(WURZEL, 'data', 'hersteller')).map((d) => JSON.parse(lies('data', 'hersteller', d)).name);
  for (const m of marken) assert.doesNotMatch(ohneKommentar, new RegExp(`\\b${m}\\b`, 'i'), m);
});

test('Empfangsschicht: herstellerneutral, DAB ehrlich nicht umgesetzt, Profile ohne erfundene Tuner', () => {
  const ordner = join(WURZEL, 'os', 'oberflaeche', 'empfang');
  const quellen = readdirSync(ordner).map((d) => lies('os', 'oberflaeche', 'empfang', d)).join('\n') + lies('os', 'oberflaeche', 'app', 'fernsehen.c');
  const ohneKommentar = quellen.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(ohneKommentar, /mstar|mediatek|novatek|realtek|amlogic|hisilicon|rockchip|broadcom|sony|samsung|\blg\b|orion|dyon/i);
  const linux = lies('os', 'oberflaeche', 'empfang', 'tuner_linuxdvb.c');
  assert.match(linux, /#include <linux\/dvb\/frontend\.h>/);
  assert.match(linux, /DTV_ENUM_DELSYS/, 'Empfangswege nur vom Treiber erfragt');
  assert.match(linux, /an keiner echten Tunerhardware erprobt/);
  assert.doesNotMatch(linux, /SYS_DAB/, 'DAB wird nicht als unterstützt gemeldet');
  const plan = lies('os', 'oberflaeche', 'empfang', 'suchlauf.c');
  assert.match(plan, /empfang_dab_nicht_umgesetzt/);
  assert.equal(lies('os', 'oberflaeche', 'empfang', 'tuner_sim.c').match(/static const char \*strom[^}]*return NULL;/)?.length, 1, 'Simulation liefert kein Bild');
  const profil = (b) => lies('os', 'br2-external', 'board', b, 'rootfs-overlay', 'etc', 'tvs', 'profil.conf');
  for (const b of ['tvsmart-qemu', 'tvsmart-qemu-aarch64']) assert.match(profil(b), /^empfang=simuliert$/m);
  for (const b of ['tvsmart-rockpro64', 'tvsmart-odroid-c4']) assert.match(profil(b), /^empfang=keins$/m);
  for (const b of ['tvsmart-qemu', 'tvsmart-qemu-aarch64']) {
    assert.match(lies('os', 'br2-external', 'board', b, 'post-build.sh'), /grep -qx 'empfang=simuliert'.*\|\| rm -rf "\$TARGET_DIR\/usr\/share\/tvs\/empfang"/);
  }
  const make = lies('os', 'oberflaeche', 'Makefile');
  assert.match(make, /filter-out app\/fernsehen\.c/);
  assert.match(make, /\$\(wildcard empfang\/\*\.c\)/);
  // Testnetze frei erfunden: Dienstnamen beginnen mit TVS oder sind die drei Zeichensatzproben
  const gen = lies('os', 'oberflaeche', 'medien', 'erzeuge-dvb.py');
  const namen = [...gen.matchAll(/dienst\(0x[0-9A-F]+, '([^']+)'/g)].map((m) => m[1]);
  assert.ok(namen.length >= 25);
  for (const n of namen) assert.ok(/^TVS /.test(n) || ['Grüße aus Köln', 'Café Ñandú', 'Radio Österreich-Test'].includes(n), n);
  assert.match(gen, /0xFF01|0xFF02|0xFF10|0xFF20/, 'Netzkennungen aus dem Bereich fuer private Nutzung');
});

test('USB-Installationsadapter: dokumentierte Verfahren, keiner aktivierbar, Herstellerupdate nie fuer fremde Systeme', async () => {
  const { ladeAdapter, aktivierbar } = await import('../src/nachruestung/adapter.js');
  const { adapter, fehler } = ladeAdapter();
  assert.deepEqual(fehler, []);
  assert.ok(adapter.length >= 7);
  for (const a of adapter) {
    const r = aktivierbar(a, { geraetetest: true });
    assert.equal(r.ok, false, `${a.id} darf nicht aktivierbar sein`);
  }
  const art = (id) => adapter.find((a) => a.id === id);
  assert.equal(art('vestel-usb-boot').start, 'manuell');
  assert.equal(art('philips-autorun-upg').start, 'automatisch');
  assert.equal(art('android-adb-app').art, 'app');
  // Selbst vollstaendig belegt bleibt ein Herstellerupdate gesperrt: es nimmt nur Originalfirmware an
  const voll = { ...SIM_ADAPTER, art: 'herstellerupdate' };
  assert.match(aktivierbar(voll, { geraetetest: true }).gruende.join(';'), /installiert kein fremdes System/);
  assert.equal(aktivierbar(SIM_ADAPTER, { geraetetest: true }).ok, true);
  assert.match(aktivierbar(SIM_ADAPTER).gruende.join(';'), /Gerätetest/);
  // Community-Quelle (Guete C) zaehlt nicht
  const c = { ...SIM_ADAPTER, paket: { text: 'x', quelle: { art: 'quellcode', guete: 'C', fundstelle: 'x' } } };
  assert.match(aktivierbar(c, { geraetetest: true }).gruende.join(';'), /Paketanforderungen/);
  // Jeder Datenbankeintrag nennt hoechstens einen vorhandenen Adapter
  for (const e of ladeDatenbank().eintraege.values()) if (e.adapter) assert.ok(art(e.adapter), `${e.id}: Adapter ${e.adapter} fehlt`);
});

test('Installationsablauf: manueller und automatischer USB-Start getrennt, Adaptergruende sichtbar', () => {
  const k = generateKeyPairSync('ed25519');
  const pem = k.publicKey.export({ type: 'spki', format: 'pem' });
  const e = voll({ installationsweg: { nachweise: { erkennung: 'test' } } });
  const manuell = installationsablauf(e, { medium: medium(e, k), schluessel: pem, bestaetigung: bestaetigungstext(e.id), simulation: true,
    adapter: { ...SIM_ADAPTER, start: 'manuell' } });
  assert.equal(manuell.schritte.find((s) => s.id === 'menue').stand, 'manuell');
  assert.equal(manuell.autostart_behauptet, false);
  assert.equal(manuell.status, 'SIMULATION BESTANDEN');
  const db = ladeDatenbank();
  const vestel = installationsablauf(db.eintraege.get('vestel-17mb211'), { simulation: true });
  assert.equal(vestel.adapter.id, 'vestel-usb-boot');
  assert.equal(vestel.adapter.aktivierbar, false);
  assert.ok(vestel.adapter.gruende.some((g) => /kein fremdes System/.test(g)));
});

test('Drei getrennte Bewertungen A/B/C: Freigabe nur, wenn alle drei erfüllt; Herstellerupdate allein reicht nie', () => {
  const ok = bewerteNachruestung(voll());
  assert.deepEqual(Object.values(ok.bewertungen).map((b) => `${b.kurz}:${b.status}`), ['A:ERFÜLLT', 'B:ERFÜLLT', 'C:ERFÜLLT']);
  assert.equal(ok.freigabe, true);
  // A: offizielles USB-Update belegt, aber kein Gerätetest mit dem TV-SMARTTV-Medium
  const a = bewerteNachruestung(voll({ installationsweg: { nachweise: {} } }));
  assert.equal(a.bewertungen.usb_erkennung.status, 'UNGEPRÜFT');
  assert.match(a.bewertungen.usb_erkennung.hinweis, /nur Originalpakete/);
  assert.equal(a.freigabe, false);
  assert.notEqual(a.status, 'UNTERSTÜTZT');
  assert.ok(a.begruendung.includes(GRUENDE.usb_erkennung));
  // B: Signatur belegt nicht erfüllt, C bleibt davon getrennt
  const b = voll();
  b.felder.signatur = { wert: 'nur Herstellerpakete', erfuellt: false, beleg: 'test' };
  const rb = bewerteNachruestung(b);
  assert.equal(rb.bewertungen.installation.status, 'NICHT ERFÜLLT');
  assert.equal(rb.bewertungen.funktion.status, 'ERFÜLLT');
  assert.equal(rb.freigabe, false);
  // C: Netzwerk unbelegt
  const c = voll();
  c.felder.netzwerk = { wert: null, erfuellt: null, beleg: null };
  const rc = bewerteNachruestung(c);
  assert.equal(rc.bewertungen.funktion.status, 'UNGEPRÜFT');
  assert.ok(rc.bewertungen.funktion.offen.some((t) => /Netzwerk/.test(t)));
  // echte Geräte: keins freigegeben, A nirgends erfüllt
  for (const e of ladeDatenbank().eintraege.values()) {
    const r = bewerteNachruestung(e);
    assert.equal(r.freigabe, false, e.id);
    assert.notEqual(r.bewertungen.usb_erkennung.status, 'ERFÜLLT', e.id);
    assert.notEqual(r.bewertungen.installation.status, 'ERFÜLLT', e.id);
  }
  assert.match(bewerteNachruestung(ladeDatenbank().eintraege.get('vestel-17mb211')).bewertungen.usb_erkennung.hinweis, /Gerätetest/);
});

test('Technische Befunde getrennt von der Freigabe: analysiert heißt nicht installierbar', () => {
  const db = ladeDatenbank();
  const ph = bewerteNachruestung(db.eintraege.get('philips-43pus7505'));
  assert.equal(ph.befunde[0].stand, 'analysiert');
  assert.equal(ph.freigabe, false);
  assert.equal(ph.bewertungen.installation.status, 'UNGEPRÜFT');
  // Ein Befund ändert nie Status, Bewertungen oder Freigabe
  const e = voll();
  e.befunde = [{ art: 'firmwareanalyse', gegenstand: 'x', stand: 'analysiert', ergebnis: 'y', beleg: 'test' }];
  const mit = bewerteNachruestung(e), ohne = bewerteNachruestung(voll());
  assert.deepEqual([mit.status, mit.freigabe, mit.bewertungen], [ohne.status, ohne.freigabe, ohne.bewertungen]);
  assert.ok(pruefeEintrag({ ...voll(), befunde: [{ art: 'gerücht', stand: 'analysiert', gegenstand: 'x', ergebnis: 'y', beleg: 'test' }] },
    { simulationErlaubt: true }).some((t) => /art unbekannt/.test(t)));
  assert.ok(pruefeEintrag({ ...voll(), befunde: [{ art: 'firmwareanalyse', stand: 'analysiert', gegenstand: 'x', ergebnis: 'y', beleg: 'fehlt' }] },
    { simulationErlaubt: true }).some((t) => /beleg/.test(t)));
  // Sony-Familie: Modellnummer exakt, ähnliche nicht
  assert.equal(waehleProfil(db, { modell: 'KDL-32R400C' }).eintrag.id, 'sony-gn1s-fy15');
  assert.equal(waehleProfil(db, { modell: 'KDL-32R410C' }).eintrag, null);
});

test('Machbarkeitsentscheidung: zurückgestellt nur als fehlender Nachweis, ohne Einfluss auf die Freigabe', () => {
  const db = ladeDatenbank();
  for (const e of db.eintraege.values()) {
    const b = bewerteNachruestung(e);
    assert.equal(b.freigabe, false, e.id);
    if (b.entscheidung.stand === 'zurueckgestellt') assert.match(b.entscheidung.grund, /Nachweis/, e.id);
  }
  assert.equal(bewerteNachruestung(db.eintraege.get('sony-gn1s-fy15')).entscheidung.stand, 'zurueckgestellt');
  assert.equal(bewerteNachruestung(db.eintraege.get('orion-clb32b700')).entscheidung.stand, 'weiter_untersuchen');
  const mit = bewerteNachruestung({ ...voll(), entscheidung: { stand: 'zurueckgestellt', grund: 'kein Nachweis' } });
  assert.deepEqual([mit.status, mit.freigabe], ['UNTERSTÜTZT', true], 'Entscheidung ändert die Bewertung nicht');
  const pr = (d) => pruefeEintrag({ ...voll(), entscheidung: d }, { simulationErlaubt: true });
  assert.ok(pr({ stand: 'zurueckgestellt', grund: 'technisch unmöglich' }).some((t) => /fehlender Nachweis/.test(t)));
  assert.ok(pr({ stand: 'vielleicht', grund: 'x' }).some((t) => /stand unbekannt/.test(t)));
  assert.ok(pr({ stand: 'offen', grund: '' }).some((t) => /Grund/.test(t)));
});

test('Profilwahl nur bei sicherer Identifikation: exakte Modellnummer oder exaktes Mainboard, nie ähnliche Namen', () => {
  const db = ladeDatenbank();
  assert.equal(waehleProfil(db, { modell: 'CLB32B700' }).eintrag.id, 'orion-clb32b700');
  assert.equal(waehleProfil(db, { modell: 'clb 32b700' }).eintrag.id, 'orion-clb32b700', 'Schreibweise normalisiert');
  assert.equal(waehleProfil(db, { modell: 'CLB32B701' }).eintrag, null, 'ähnlicher Name ergibt kein Profil');
  assert.equal(waehleProfil(db, { modell: 'CLB32B70' }).eintrag, null);
  const f = waehleProfil(db, { mainboard: '17MB211' });
  assert.equal(f.eintrag.id, 'vestel-17mb211');
  assert.equal(f.art, 'familie');
  assert.equal(waehleProfil(db, { mainboard: '17MB211S' }).eintrag, null, 'Variante mit Zusatz nicht übertragen');
  assert.match(waehleProfil(db, {}).grund, /UNGEPRÜFT/);
  for (const e of db.eintraege.values()) if (e.rolle === 'plattform') assert.equal(e.kennung, undefined, `${e.id}: Plattform nie automatisch`);
  // Mehrdeutigkeit ergibt kein Profil
  const zwei = { eintraege: new Map([['a', { id: 'a', kennung: { modelle: ['X1'] } }], ['b', { id: 'b', kennung: { modelle: ['x1'] } }]]) };
  assert.match(waehleProfil(zwei, { modell: 'X1' }).grund, /mehrdeutig/);
  assert.ok(pruefeEintrag({ ...voll(), rolle: 'plattform', kennung: { modelle: ['X'] } }, { simulationErlaubt: true }).some((t) => /einzelnen Modell/.test(t)));
});

test('Installer: Wiederherstellbarkeit vor dem Dialog, Dialog nur wenn alles davor nachgewiesen, Medium aus dem Ordner', () => {
  const k = generateKeyPairSync('ed25519');
  const pem = k.publicKey.export({ type: 'spki', format: 'pem' });
  const e = voll();
  const lauf = (opt = {}) => installationsablauf(e, { medium: medium(e, k), schluessel: pem, simulation: true, adapter: SIM_ADAPTER, ...opt });
  const ohne = lauf();
  assert.equal(ohne.schritte.find((s) => s.id === 'bestaetigung').stand, 'gesperrt');
  assert.ok(ohne.dialog.some((z) => z.includes(bestaetigungstext(e.id))));
  assert.ok(ohne.dialog.some((z) => /Rückweg/.test(z)));
  // Wiederherstellungsweg nur mit Community-Quelle: es wird nicht einmal gefragt
  const wh = lauf({ bestaetigung: bestaetigungstext(e.id), adapter: { ...SIM_ADAPTER, wiederherstellung: { text: 'x', quelle: { art: 'herstellerdoku', guete: 'C', fundstelle: 'x' } } } });
  assert.equal(wh.status, 'GESPERRT');
  assert.match(wh.grund, /Wiederherstell/);
  assert.equal(wh.dialog, null);
  // echte Geräte: kein Dialog
  for (const g of ladeDatenbank().eintraege.values()) assert.equal(installationsablauf(g, {}).dialog, null, g.id);
  // Medium aus dem Ordner
  const ordner = mkdtempSync(join(tmpdir(), 'tvs-medium-'));
  try {
    assert.match(ladeMediumOrdner(ordner).fehler, /tvs-installation\.json fehlt/);
    const m = medium(e, k);
    writeFileSync(join(ordner, 'tvs-installation.json'), JSON.stringify({ ...m.manifest, abbild: '../system.img' }));
    assert.match(ladeMediumOrdner(ordner).fehler, /system\.img fehlt/);
    writeFileSync(join(ordner, 'system.img'), m.abbild);
    const geladen = ladeMediumOrdner(ordner);
    assert.equal(geladen.fehler, null);
    assert.equal(lauf({ medium: geladen }).schritte[0].stand, 'erfuellt');
    assert.match(ladeMediumOrdner(ordner, { hoechstens: 3 }).fehler, /größer/);
  } finally {
    rmSync(ordner, { recursive: true, force: true });
  }
});

test('Datenbank: Modelle, Familien und Plattformen getrennt, Guete jeder Quelle, keine Uebertragung auf aehnliche Namen', () => {
  const db = ladeDatenbank();
  const rollen = [...db.eintraege.values()].reduce((m, e) => ({ ...m, [e.rolle]: (m[e.rolle] ?? 0) + 1 }), {});
  assert.ok(rollen.testgeraet === 2 && rollen.modell >= 1 && rollen.familie >= 2 && rollen.plattform >= 4, JSON.stringify(rollen));
  for (const e of db.eintraege.values()) {
    for (const [id, q] of Object.entries(e.quellen)) if (!['testgeraet'].includes(e.rolle)) assert.ok(q.guete, `${e.id}/${id}: Guete fehlt`);
    if (e.rolle === 'familie' || e.rolle === 'plattform') {
      const hm = bewerteNachruestung(e).hardware.felder.find((f) => f.feld === 'hersteller_modell');
      assert.notEqual(hm.stand, 'erfuellt', `${e.id}: eine Familie belegt kein einzelnes Modell`);
    }
  }
  const usb = (id) => bewerteNachruestung(db.eintraege.get(id)).software.felder.find((f) => f.feld === 'usb_update').stand;
  assert.equal(usb('vestel-17mb211'), 'erfuellt', 'offizielles Update belegt');
  assert.equal(usb('vestel-17mb130'), 'ungeprueft', 'nur Forenquelle');
  for (const e of db.eintraege.values()) {
    assert.notEqual(bewerteNachruestung(e).software.felder.find((f) => f.feld === 'installationsweg').stand, 'erfuellt', `${e.id}: fremdes System nirgends belegt`);
  }
});

test('Kompatibilitäts-Export: Datensatz für das Gerätemenü, dieselbe Quelle wie die Bewertung', () => {
  const db = ladeDatenbank();
  const daten = kompatibilitaetsExport(db, { version: '9.9.9', erzeugt: '2026-12-04T00:00:00.000Z' });

  // Grundgerüst und deterministische Felder
  assert.equal(daten.schema, 1);
  assert.equal(daten.projekt, 'TV-SMARTTV');
  assert.equal(daten.version, '9.9.9');
  assert.equal(daten.erzeugt, '2026-12-04T00:00:00.000Z');
  assert.equal(daten.sperre_unbekannt, SPERRE_UNBEKANNT);
  assert.deepEqual(daten.einstufungen, EINSTUFUNGEN);
  // Systemprofil unverändert übernommen (Flash/RAM aus der gemessenen Vorgabe)
  assert.equal(daten.systemprofil.flash_bytes, SYSTEMPROFIL.flash_bytes);
  assert.equal(daten.systemprofil.ram_bytes, SYSTEMPROFIL.ram_bytes);

  // Jedes Gerät der Datenbank ist enthalten, nach id sortiert (deterministisch für Prüfsummen)
  assert.equal(daten.geraete.length, db.eintraege.size);
  const ids = daten.geraete.map((g) => g.id);
  assert.deepEqual(ids, [...ids].sort((a, b) => a.localeCompare(b)));

  // Kernregel: keine Freigabe aus der Datenbank, also ist aktuell nichts installierbar.
  assert.equal(daten.geraete.filter((g) => g.installierbar).length, 0);
  for (const g of daten.geraete) {
    const b = bewerteNachruestung(db.eintraege.get(g.id));
    // Export spiegelt die Bewertung, baut keine eigene Logik
    assert.equal(g.installierbar, b.freigabe);
    assert.equal(g.einstufung, b.einstufung);
    assert.equal(g.einstufung_text, b.einstufung_text);
    assert.equal(g.boot.status, b.boot.status);
    // Ungeprüfte/ungeeignete Geräte tragen einen sichtbaren Sperrgrund
    if (!g.freigabe) assert.ok(g.sperre && g.sperre.length > 0, `${g.id}: Sperrgrund fehlt`);
  }

  // Beispiel Sony: Familie mit vielen Modellnummern (Abgleichkriterium) und erkanntem SoC
  const sony = daten.geraete.find((g) => g.id === 'sony-gn1s-fy15');
  assert.ok(sony.modelle.length >= 20 && sony.modelle.includes('KDL-32R303C'));
  assert.match(sony.soc, /MT5880/);
  assert.equal(sony.installierbar, false);
});

test('Kompatibilitäts-Tabelle: flaches Format für das Gerätemenü, tabulatorgetrennt', () => {
  const db = ladeDatenbank();
  const daten = kompatibilitaetsExport(db, { version: '9.9.9', erzeugt: '2026-12-04T00:00:00.000Z' });
  const tab = kompatibilitaetTabelle(daten);
  const zeilen = tab.trimEnd().split('\n');

  // Kopfzeilen vorhanden und korrekt
  const kopf = Object.fromEntries(zeilen.filter((z) => !z.startsWith('geraet\t')).map((z) => z.split('\t')));
  assert.equal(kopf.schema, '1');
  assert.equal(kopf.version, '9.9.9');
  assert.equal(kopf.profil_flash, String(SYSTEMPROFIL.flash_bytes));
  assert.equal(kopf.profil_ram, String(SYSTEMPROFIL.ram_bytes));
  assert.equal(kopf.sperre_unbekannt, SPERRE_UNBEKANNT);

  // Eine Gerätezeile je Gerät, jede mit 9 Tabulatorfeldern
  const gz = zeilen.filter((z) => z.startsWith('geraet\t'));
  assert.equal(gz.length, daten.geraete.length);
  for (const z of gz) assert.equal(z.split('\t').length, 9, `Zeile hat nicht 9 Felder: ${z}`);

  // Kein Feld enthält einen Zeilenumbruch (bereits durch \n getrennt) – Tabs nur als Trenner
  const sony = gz.find((z) => z.split('\t')[1] === 'sony-gn1s-fy15').split('\t');
  assert.equal(sony[2], 'ungeprueft');     // einstufung
  assert.equal(sony[3], '0');              // installierbar
  assert.match(sony[6], /MT5880/);         // soc
  assert.match(sony[7], /KDL-32R303C/);    // modelle csv
});
