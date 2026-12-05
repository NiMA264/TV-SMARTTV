// App, Launcher und Betriebssystem werden getrennt. Simulation ist kein Geräteerfolg.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import installer from '../plattformen/androidtv/installation.js';
import { hardware, identitaet, ordneEin } from '../src/assistent/einordnung.js';
import { stelleDar } from '../src/assistent/darstellung.js';
import { ladeKatalog } from '../src/kern/katalog.js';
import { bewerte } from '../src/kern/kompatibilitaet.js';
import { MODI, pruefeAdapter } from '../src/kern/schema.js';
import { exakt, fertig } from './hilfen.js';

const k = ladeKatalog();
const stufen = (plattform, katalog = k) =>
  Object.fromEntries(stelleDar(katalog, { marke: 'X', modell: 'Y', plattform }).stufen.map((s) => [s.id, s]));

test('jeder Installationsmodus gehört zu genau einer Stufe', () => {
  const alle = ordneEin(bewerte(k, {}), null);
  assert.deepEqual(alle.map((s) => s.id), ['app', 'launcher', 'betriebssystem']);
  assert.deepEqual(alle.map((s) => s.risiko.stufe), ['gering', 'mittel', 'kritisch']);
});

for (const a of k.adapter.values()) {
  test(`Stufen ${a.id}: jede Methode genau einmal und richtig`, () => {
    const s = stufen(a.id);
    const soll = { app: 'app', 'app-befristet': 'app', launcher: 'launcher', firmware: 'betriebssystem' };
    assert.deepEqual(Object.keys(soll).sort(), Object.keys(MODI).sort());
    for (const m of a.methoden) {
      const wo = Object.values(s).filter((x) => x.methoden.some((y) => y.id === m.id)).map((x) => x.id);
      assert.deepEqual(wo, [soll[m.modus]], m.id);
    }
  });

  test(`Stufen ${a.id}: kein Geräteerfolg und keine Freigabe`, () => {
    for (const s of Object.values(stufen(a.id))) {
      assert.equal(s.nachweis.geraet, 'NICHT GETESTET');
      assert.equal(s.freigegeben, false);
    }
  });
}

test('Simulation einer App färbt nicht auf Launcher und Betriebssystem ab', () => {
  const s = stufen('androidtv');
  assert.equal(s.app.nachweis.simulation, 'INSTALLATION SIMULIERT');
  assert.deepEqual(s.app.methoden[0].faehigkeiten, installer.faehigkeiten);
  assert.equal(s.launcher.nachweis.simulation, 'NICHT GETESTET');
  assert.equal(s.launcher.nachweis.implementierung, 'NICHT IMPLEMENTIERT');
  assert.equal(s.betriebssystem.nachweis.simulation, 'NICHT GETESTET');
});

test('Programmlauf ohne Installer ist keine simulierte Installation', () => {
  const s = stufen('webos');
  assert.equal(s.app.nachweis.simulation, 'NUR PROGRAMMLAUF SIMULIERT');
  assert.doesNotMatch(s.app.aussage, /installierbar\./);
});

test('voll belegtes Gerät: nur die App, nie das Betriebssystem', () => {
  const katalog = fertig();
  const s = stelleDar(katalog, exakt()).stufen;
  assert.deepEqual(s.map((x) => x.freigegeben), [true, false, false]);
  assert.equal(s[0].nachweis.geraet, 'BESTANDEN');
});

test('Firmwareweg mit allen Toren bleibt ohne Zusatznachweise gesperrt', () => {
  const katalog = fertig();
  katalog.testAdapter.methoden[0].modus = 'firmware';
  katalog.testAdapter.methoden[0].quellen = ['doku', 'frei'];
  const s = stelleDar(katalog, exakt()).stufen;
  assert.equal(s[0].methoden.length, 0);
  assert.equal(s[2].methoden.length, 1);
  assert.equal(s[2].freigegeben, false);
});

test('Vertrauen gilt je Merkmal', () => {
  const katalog = fertig();
  const b = { marke: 'test', modell: 'MODELL100', quelle: 'Netzwerk' };
  const v = Object.fromEntries(identitaet(b, bewerte(katalog, b)).map((f) => [f.id, f.vertrauen]));
  assert.deepEqual(v, { marke: 'hoch', modell: 'hoch', board: 'keine', firmware: 'keine', plattform: 'hoch' });
  const hand = { marke: 'X', modell: 'Y' };
  assert.deepEqual(identitaet(hand, bewerte(k, hand)).map((f) => f.vertrauen), ['gering', 'gering', 'keine', 'keine', 'keine']);
});

const HARDWAREPROFILE = {
  'ohne Profil': [null, [null, null, null, null, null]],
  'vollständig belegt': [['datenblatt', { soc: 'S1', plattform: 'p', ram_mb: 512, flash_mb: 4096, netzwerk: true }], ['S1', 'p', 512, 4096, true]],
  'nur Vermutung': [['vermutung', { soc: 'S1', ram_mb: 512 }], [null, null, null, null, null]],
  'ohne Netzwerk belegt': [['handbuch', { netzwerk: false }], [null, null, null, null, false]],
};
for (const [name, [eingabe, soll]] of Object.entries(HARDWAREPROFILE)) {
  test(`Hardwareprofil: ${name}`, () => {
    const profil = eingabe && {
      quellen: { q: { art: eingabe[0], fundstelle: 'x' } },
      hardware: Object.fromEntries(Object.entries(eingabe[1]).map(([id, wert]) => [id, { wert, quelle: 'q' }])),
    };
    assert.deepEqual(hardware(profil).map((h) => h.wert), soll);
  });
}

test('Fähigkeiten im Adapter: gültig und nur mit Installer', () => {
  const pruefe = (extra) => pruefeAdapter({
    schema: 1, id: 'x', name: 'X', runtime: { art: 'keine' },
    methoden: [{ id: 'm', name: 'M', modus: 'app', transporte: ['lan'], beleg: 'ungeklaert', startbildschirm: 'bleibt', grund: 'g', ...extra }],
  }, { transporte: new Set(['lan']), vorhandeneDateien: new Set(['i.js']) }).join();
  assert.match(pruefe({ faehigkeiten: ['installieren'] }), /faehigkeiten/);
  assert.match(pruefe({ installer: 'i.js', faehigkeiten: ['flashen'] }), /faehigkeiten/);
  assert.equal(pruefe({ installer: 'i.js', faehigkeiten: ['installieren', 'entfernen'] }), '');
});
