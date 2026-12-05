// Releasesperren und Rechteprüfung, ohne Schlüssel.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { WURZEL } from '../src/kern/katalog.js';
import { imProjekt, releaseSperren } from '../werkzeuge/pipeline.mjs';
import { bewerteRechte } from '../werkzeuge/rechte.mjs';

const gut = {
  version: '1.0.0', terminal: true, sauber: true, getaggt: true, speicher: 'x', alias: 'a',
  speicherAusserhalb: true, releaseAnker: true, rechte: true, ausgabeVorhanden: false,
};
test('vollständige Releasebedingungen', () => assert.deepEqual(releaseSperren(gut), []));

const FEHLT = {
  terminal: false, sauber: false, getaggt: false, speicher: '', alias: '',
  speicherAusserhalb: false, releaseAnker: false, rechte: undefined, ausgabeVorhanden: true,
};
for (const [name, wert] of Object.entries(FEHLT)) {
  test(`Release gesperrt bei: ${name}`, () => assert.equal(releaseSperren({ ...gut, [name]: wert }).length, 1));
}

test('Schlüssel im Projekt wird erkannt', () => {
  assert.equal(imProjekt(join(WURZEL, '.schluessel', 'test.p12')), true);
  assert.equal(imProjekt(WURZEL), true);
  assert.equal(imProjekt(join(WURZEL, '..', 'anderswo', 'release.p12')), false);
});

const ICH = 'S-1-5-21-1-2-3-1001';
const RECHTE = {
  'nur Besitzer und System': [[[ICH, 2032127], ['S-1-5-18', 2032127], ['S-1-5-32-544', 2032127]], true],
  'andere dürfen lesen': [[[ICH, 2032127], ['S-1-5-32-545', 1179817]], true],
  'Angemeldete dürfen ändern': [[[ICH, 2032127], ['S-1-5-11', 1245631]], false],
  'generisches Vererbungsrecht': [[[ICH, 2032127], ['S-1-5-11', -536805376]], false],
  'anderes Benutzerkonto': [[['S-1-5-21-1-2-3-1002', 2032127]], false],
  'keine Angaben': [[], false],
};
for (const [name, [liste, soll]] of Object.entries(RECHTE)) {
  test(`Projektrechte: ${name}`, () => {
    const eintraege = liste.map(([sid, rechte]) => ({ ort: '.', sid, rechte, erlaubt: true }));
    assert.equal(bewerteRechte(ICH, eintraege).sicher, soll);
  });
}
