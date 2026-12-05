// B1 (0.8.0): Ungültige Medienadressen werden nicht mehr lautlos verworfen. Der Dialog bleibt offen,
// zeigt den Grund in der Sprache der Oberfläche, und es wird nichts gespeichert. Deterministisch:
// der echte Seitencode läuft im DOM-Nachbau, ohne Simulator und ohne Zeitgrenzen.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { erzeugeSpeicher, ladeSeite } from './dom-nachbau.js';

const KEY = 'tvs.medien';

function oeffneEingabe(seite) {
  seite.druecke('rechts', 'ok'); // Start -> Medien
  assert.equal(seite.text('titel'), seite.g.TVS_KERN.texte.de.medien);
  seite.druecke('ok'); // "Medienadresse hinzufügen"
  assert.ok(seite.dialogOffen(), 'Eingabedialog offen');
  assert.ok(seite.el('eingabe'), 'Eingabefeld vorhanden');
}

function gibEin(seite, wert) {
  seite.el('eingabe').value = wert;
  seite.druecke('ok');
}

const FAELLE = [
  ['leer', '', 'adresse_leer'],
  ['nur Leerzeichen', '    ', 'adresse_leer'],
  ['ohne Protokoll', 'server/film.mp4', 'adresse_protokoll'],
  ['falsches Protokoll', 'ftp://server/film.mp4', 'adresse_protokoll'],
  ['Skript statt Adresse', 'javascript:alert(1)//.png', 'adresse_protokoll'],
  ['Leerzeichen in der Adresse', 'http://server/mein film.mp4', 'adresse_leerzeichen'],
  ['falsche Endung', 'http://server/programm.exe', 'adresse_endung'],
  ['ohne Datei', 'https://server/', 'adresse_endung'],
  ['zu lang', `http://server/${'x'.repeat(2000)}.mp4`, 'adresse_lang'],
];

for (const [name, wert, grund] of FAELLE) {
  test(`ungültige Adresse (${name}): Meldung, Dialog offen, nichts gespeichert`, () => {
    const s = ladeSeite();
    oeffneEingabe(s);
    gibEin(s, wert);
    assert.ok(s.dialogOffen(), 'Dialog bleibt offen');
    assert.equal(s.text('eingabe_fehler'), s.g.TVS_KERN.texte.de[grund]);
    assert.equal(s.el('eingabe_fehler').className, 'sichtbar');
    assert.equal(s.el('eingabe_fehler').getAttribute('role'), 'alert');
    assert.equal(s.document.activeElement, s.el('eingabe'), 'Fokus bleibt im Feld zum Korrigieren');
    assert.equal(s.speicher.getItem(KEY), null, 'nichts gespeichert');
  });
}

test('nach einer Fehlermeldung lässt sich die Adresse korrigieren und speichern', () => {
  const s = ladeSeite();
  oeffneEingabe(s);
  gibEin(s, 'http://server/mein film.mp4');
  assert.ok(s.dialogOffen());
  gibEin(s, '  http://server/film.mp4  ');
  assert.ok(!s.dialogOffen(), 'Dialog geschlossen');
  assert.equal(s.speicher.getItem(KEY), 'http://server/film.mp4');
  assert.ok(s.kacheln().includes('film.mp4'), `Kachel sichtbar: ${s.kacheln()}`);
  assert.equal(s.text('meldung'), '');
});

test('Grenze 200: die 201. Adresse wird mit Meldung abgelehnt, die Liste bleibt unverändert', () => {
  const speicher = erzeugeSpeicher();
  const vorher = Array.from({ length: 200 }, (_, i) => `http://server/b${i}.png`).join('\n');
  speicher.setItem(KEY, vorher);
  const s = ladeSeite({ speicher });
  s.druecke('rechts', 'ok');
  // Die Liste hat 200 Medien + "hinzufügen" + "löschen"; "hinzufügen" steht hinter den Medien.
  const hinzu = 200;
  s.g.TVS_OBERFLAECHE.vonVorn();
  for (let i = 0; i < hinzu; i += 1) s.druecke('rechts');
  s.druecke('ok');
  assert.ok(s.dialogOffen(), 'Eingabedialog offen');
  gibEin(s, 'http://server/neu.png');
  assert.ok(s.dialogOffen());
  assert.equal(s.text('eingabe_fehler'), s.g.TVS_KERN.texte.de.medien_voll);
  assert.equal(s.speicher.getItem(KEY), vorher);
});

test('Speichern scheitert (Speicher voll oder gesperrt): Meldung statt Absturz', () => {
  const speicher = erzeugeSpeicher();
  const s = ladeSeite({ speicher });
  oeffneEingabe(s);
  speicher.werfen = true;
  gibEin(s, 'http://server/film.mp4');
  assert.ok(s.dialogOffen());
  assert.equal(s.text('eingabe_fehler'), s.g.TVS_KERN.texte.de.speichern_fehler);
});

test('Zurück schließt den Dialog ohne zu speichern', () => {
  const s = ladeSeite();
  oeffneEingabe(s);
  s.el('eingabe').value = 'http://server/film.mp4';
  s.druecke('zurueck');
  assert.ok(!s.dialogOffen());
  assert.equal(s.speicher.getItem(KEY), null);
});

test('Fehlermeldungen in allen acht Sprachen vorhanden und übersetzt', () => {
  const s = ladeSeite();
  const t = s.g.TVS_KERN.texte;
  const schluessel = ['adresse_leer', 'adresse_protokoll', 'adresse_leerzeichen', 'adresse_lang', 'adresse_endung', 'medien_voll', 'speichern_fehler'];
  assert.deepEqual(Object.keys(t).sort(), ['de', 'en', 'es', 'fr', 'it', 'pl', 'pt', 'tr']);
  for (const sprache of Object.keys(t)) {
    for (const k of schluessel) {
      assert.ok(t[sprache][k] && t[sprache][k].length > 5, `${sprache}.${k}`);
      if (sprache !== 'de') assert.notEqual(t[sprache][k], t.de[k], `${sprache}.${k} übersetzt`);
    }
  }
});

test('Meldung erscheint in der eingestellten Sprache', () => {
  const s = ladeSeite({ sprache: 'pl' });
  s.druecke('rechts', 'ok', 'ok');
  gibEin(s, '');
  assert.equal(s.text('eingabe_fehler'), s.g.TVS_KERN.texte.pl.adresse_leer);
});
