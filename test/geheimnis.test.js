// DPAPI-Bindung des Testschlüssel-Passworts: Rundweg, kein Klartext auf der Platte, Umstellung mit
// Wegwerfschlüssel im temporären Ordner (nie der Projektschlüssel), Fehlerfall lässt test.pass stehen.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { passwortZugang, UMGEBUNG, werkzeuge } from '../werkzeuge/android-bauen.mjs';
import { entschluessele, liesGeheimnis, schreibeGeheimnis, schuetze } from '../werkzeuge/geheimnis.mjs';
import { umstellen } from '../werkzeuge/schluessel-dpapi.mjs';

const w = werkzeuge();
const ohneWin = process.platform === 'win32' ? false : 'DPAPI nur unter Windows';
const ohneJdk = ohneWin || (existsSync(w.keytool) && existsSync(w.java) ? false : 'JDK fehlt');
let tmp;
before(() => { tmp = mkdtempSync(join(tmpdir(), 'tvsmart-geheim-')); });
after(() => rmSync(tmp, { recursive: true, force: true }));

function wegwerfSpeicher(dir, passwort) {
  writeFileSync(join(dir, 'test.pass'), `${passwort}\n`);
  execFileSync(w.keytool, ['-genkeypair', '-alias', 'tvsmarttv', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '2',
    '-dname', 'CN=Wegwerf', '-storetype', 'PKCS12', '-keystore', join(dir, 'test.p12'), '-storepass:file', join(dir, 'test.pass')],
  { stdio: 'pipe' });
}

test('DPAPI-Rundweg, Block enthält den Klartext nicht und wird nicht überschrieben', { skip: ohneWin }, () => {
  const geheim = 'ä-nur-fuer-diese-probe-0123456789';
  const block = schuetze(geheim);
  assert.notEqual(block, Buffer.from(geheim).toString('base64'));
  assert.equal(entschluessele(block), geheim);
  const datei = join(tmp, 'rund.dpapi');
  schreibeGeheimnis(datei, geheim);
  assert.ok(!readFileSync(datei, 'utf8').includes('nur-fuer-diese-probe'));
  assert.equal(liesGeheimnis(datei), geheim);
  assert.throws(() => schreibeGeheimnis(datei, 'anders'), /EEXIST/);
  assert.deepEqual(passwortZugang({ geheim: datei }).apksigner, ['--ks-pass', `env:${UMGEBUNG}`]);
  assert.equal(passwortZugang({ geheim: datei }).env[UMGEBUNG], geheim);
});

test('Umstellung: ohne JA nichts, mit JA DPAPI statt test.pass, Signiere.java liest env:', { skip: ohneJdk }, () => {
  const dir = mkdtempSync(join(tmp, 'um-'));
  wegwerfSpeicher(dir, 'wegwerf-passwort-1');
  const still = umstellen(dir, w.keytool, { log: () => {} });
  assert.equal(still.geaendert, false);
  assert.ok(existsSync(join(dir, 'test.pass')));

  const r = umstellen(dir, w.keytool, { ja: true, log: () => {} });
  assert.deepEqual(r, { speicher: true, klartext: false, dpapi: true, geaendert: true });
  assert.ok(!existsSync(join(dir, 'test.pass')));
  assert.throws(() => umstellen(dir, w.keytool, { ja: true, log: () => {} }), /fehlt/);

  writeFileSync(join(dir, 'm.json'), '{"probe":1}\n');
  const z = passwortZugang({ geheim: join(dir, 'test.pass.dpapi') });
  execFileSync(w.java, [fileURLToPath(new URL('../werkzeuge/Signiere.java', import.meta.url)), join(dir, 'test.p12'), z.signiere,
    join(dir, 'm.json'), join(dir, 'm.sig'), join(dir, 'm.pem'), 'tvsmarttv'], { stdio: 'pipe', env: z.env });
  assert.ok(readFileSync(join(dir, 'm.sig')).length >= 256);
});

test('Umstellung bricht bei falschem Passwort ab und lässt test.pass stehen', { skip: ohneJdk }, () => {
  const dir = mkdtempSync(join(tmp, 'falsch-'));
  wegwerfSpeicher(dir, 'richtiges-passwort');
  writeFileSync(join(dir, 'test.pass'), 'falsches-passwort\n');
  assert.throws(() => umstellen(dir, w.keytool, { ja: true, log: () => {} }), /abgebrochen, test.pass unverändert/);
  assert.equal(readFileSync(join(dir, 'test.pass'), 'utf8'), 'falsches-passwort\n');
  assert.ok(!existsSync(join(dir, 'test.pass.dpapi')));
});
