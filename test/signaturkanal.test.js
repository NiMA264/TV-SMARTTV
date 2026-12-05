// Test- und Releasesignaturen sind strikt getrennt.
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ladeSchluessel, pruefeAppPaket } from '../src/installation/paket.js';

const paar = () => generateKeyPairSync('rsa', { modulusLength: 3072 });
const pem = (k) => k.publicKey.export({ type: 'spki', format: 'pem' });
const testpaar = paar();
const releasepaar = paar();
const SCHLUESSEL = [{ kanal: 'test', pem: pem(testpaar) }, { kanal: 'release', pem: pem(releasepaar) }];

function paket(kanal, k) {
  const daten = Buffer.from('paket');
  const manifest = Buffer.from(JSON.stringify({
    schema: 1, art: 'app', plattform: 'testos', app: 'test.app', version: 1, kanal,
    sha256: createHash('sha256').update(daten).digest('hex'),
  }));
  return { daten, manifest, signatur: sign('sha256', manifest, k.privateKey) };
}
const pruefe = (p, kanal, schluessel = SCHLUESSEL) => pruefeAppPaket(p, { plattform: 'testos', schluessel, kanal }).fehler;

test('jeder Kanal nimmt sein eigenes Paket an', () => {
  assert.equal(pruefe(paket('test', testpaar), 'test'), null);
  assert.equal(pruefe(paket('release', releasepaar), 'release'), null);
});

test('Testschlüssel signiert kein Release', () => {
  assert.match(pruefe(paket('release', testpaar), 'release'), /Signatur ungültig/);
  assert.match(pruefe(paket('release', testpaar), 'test'), /kanal/);
});

test('Releaseschlüssel signiert kein Testpaket', () => {
  assert.match(pruefe(paket('test', releasepaar), 'test'), /Signatur ungültig/);
  assert.match(pruefe(paket('test', releasepaar), 'release'), /kanal/);
});

test('ohne Kanal gilt nichts', () => {
  assert.ok(pruefe(paket(undefined, testpaar), 'test'));
  assert.ok(pruefe(paket('test', testpaar), undefined));
  assert.ok(pruefe(paket('test', testpaar), 'test', [pem(testpaar)]));
});

test('derselbe Schlüssel in beiden Kanälen sperrt beide', () => {
  const doppelt = [{ kanal: 'test', pem: pem(testpaar) }, { kanal: 'release', pem: pem(testpaar) }];
  assert.match(pruefe(paket('test', testpaar), 'test', doppelt), /Test und Release/);
  assert.match(pruefe(paket('release', testpaar), 'release', doppelt), /Test und Release/);
});

test('der Dateiname legt den Kanal fest, andere Dateien zählen nicht', () => {
  const ordner = mkdtempSync(join(tmpdir(), 'tvsmart-kanal-'));
  try {
    for (const name of ['test-a.pem', 'release-b.pem', 'irgendwas.pem', 'test-c.txt']) writeFileSync(join(ordner, name), name);
    assert.deepEqual(ladeSchluessel(ordner).map((s) => [s.kanal, s.pem]).sort(), [['release', 'release-b.pem'], ['test', 'test-a.pem']]);
  } finally {
    rmSync(ordner, { recursive: true, force: true });
  }
});

test('im Projekt gibt es noch keinen Releaseschlüssel', () => {
  assert.deepEqual(ladeSchluessel().map((s) => s.kanal), ['test']);
});
