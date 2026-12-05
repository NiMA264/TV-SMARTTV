// Ursache des webOS-Eingabeverlusts (0.7.0, nachgewiesen in 0.8.0): Die OK-Taste öffnet den Dialog und
// setzte im selben Druck den Fokus ins Feld. webOS öffnet dann sofort die Bildschirmtastatur, die den
// Rest des Drucks bekommt und die markierte Taste als fremdes Zeichen vor die Adresse tippt
// (Mitschnitt: input/insertText mit Länge 1 rund 40 ms nach dem Öffnen, vor dem eigenen Text).
// Nachgestellt: Bekommt ein Feld den Fokus, solange eine Taste gehalten wird, tippt die "Tastatur" ein q.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ladeSeite } from './dom-nachbau.js';

const TASTEN = { links: [37], hoch: [38], rechts: [39], runter: [40], ok: [13], zurueck: [461] };
const OK = 13;

function seiteMitTastatur() {
  const s = ladeSeite({ plattform: 'webos', tasten: TASTEN });
  let gehalten = false;
  const runter = s.runter;
  const hoch = s.hoch;
  s.runter = (c) => { gehalten = true; return runter(c); };
  s.hoch = (c) => { gehalten = false; return hoch(c); };
  s.taste = (c) => { s.runter(c); s.hoch(c); };
  s.document.beiFokus = (k) => { if (k.tagName === 'INPUT' && gehalten) k.value = `q${k.value}`; };
  return s;
}

test('OK öffnet die Eingabe: Fokus erst nach dem Loslassen, kein fremdes Zeichen im Feld', () => {
  const s = seiteMitTastatur();
  s.taste(39); s.taste(OK); // Start -> Medien
  s.runter(OK); // "Medienadresse hinzufügen" öffnen, Taste noch gedrückt
  assert.ok(s.dialogOffen());
  assert.notEqual(s.document.activeElement, s.el('eingabe'), 'kein Fokus, solange OK gehalten wird');
  s.hoch(OK);
  assert.equal(s.document.activeElement, s.el('eingabe'), 'Fokus nach dem Loslassen');
  assert.equal(s.el('eingabe').value, '', 'kein fremdes Zeichen');

  s.el('eingabe').value = 'http://server/film.mp4';
  s.taste(OK);
  assert.ok(!s.dialogOffen(), 'gespeichert und geschlossen');
  assert.equal(s.speicher.getItem('tvs.medien'), 'http://server/film.mp4');
});

test('nach einer Fehlermeldung bekommt das Feld den Fokus ebenfalls erst nach dem Loslassen', () => {
  const s = seiteMitTastatur();
  s.taste(39); s.taste(OK); s.taste(OK);
  s.el('eingabe').value = 'ftp://server/film.mp4';
  s.document.activeElement = s.document.body; // Tastatur geschlossen, Fokus verloren
  s.runter(OK);
  assert.ok(s.dialogOffen());
  assert.notEqual(s.document.activeElement, s.el('eingabe'));
  s.hoch(OK);
  assert.equal(s.document.activeElement, s.el('eingabe'));
  assert.equal(s.el('eingabe').value, 'ftp://server/film.mp4', 'kein fremdes Zeichen nach der Meldung');
});

test('Zurück vor dem Loslassen: der aufgeschobene Fokus greift nicht mehr', () => {
  const s = seiteMitTastatur();
  s.taste(39); s.taste(OK);
  s.runter(OK);
  s.druecke('zurueck');
  s.hoch(OK);
  assert.ok(!s.dialogOffen());
  assert.equal(s.el('eingabe'), null);
});

test('ohne Tastendruck (Mausklick, native Hülle) bekommt das Feld sofort den Fokus', () => {
  const s = seiteMitTastatur();
  s.druecke('rechts', 'ok', 'ok');
  assert.equal(s.document.activeElement, s.el('eingabe'));
  assert.equal(s.el('eingabe').value, '');
});
