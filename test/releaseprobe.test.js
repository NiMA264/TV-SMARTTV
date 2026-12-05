// Release-Pipeline mit isolierten Wegwerfschlüsseln: positiver Lauf und Negativfälle.
// Kein Schlüssel entsteht im Projekt; alles liegt im temporären Ordner und wird danach gelöscht.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { ladeSchluessel, liesPaket, pruefeAppPaket } from '../src/installation/paket.js';
import { WURZEL } from '../src/kern/katalog.js';
import * as android from '../werkzeuge/android-bauen.mjs';
import { baueKanal } from '../werkzeuge/pipeline.mjs';

const w = android.werkzeuge();
const vorhanden = [w.java, w.keytool, w.apksigner, w.aapt2].every((d) => existsSync(d)) && existsSync(android.testsignierer().speicher);
const ohne = vorhanden ? false : 'Android-Bauwerkzeuge oder Testschlüssel fehlen';

let tmp, probe, vertrauen, ergebnis;
const VERSION = '0.9.0';

function probeschluessel(ordner, name) {
  const speicher = join(ordner, `${name}.p12`), passwort = join(ordner, `${name}.pass`);
  writeFileSync(passwort, 'nur-fuer-diese-probe\n');
  execFileSync(w.keytool, ['-genkeypair', '-alias', name, '-keyalg', 'RSA', '-keysize', '3072', '-validity', '2',
    '-dname', 'CN=TV-SMARTTV Releaseprobe', '-storetype', 'PKCS12', '-keystore', speicher, '-storepass:file', passwort],
  { stdio: 'pipe' });
  // Öffentlichen Schlüssel genau so erzeugen, wie die Pipeline ihn vergleicht.
  const m = join(ordner, `${name}.json`), sig = join(ordner, `${name}.sig`), pem = join(ordner, `${name}.pem`);
  writeFileSync(m, '{}');
  execFileSync(w.java, [fileURLToPath(new URL('../werkzeuge/Signiere.java', import.meta.url)), speicher, passwort, m, sig, pem, name], { stdio: 'pipe' });
  return { kanal: 'release', probe: true, alias: name, speicher, passwort, pem };
}

before(() => {
  if (!vorhanden) return;
  tmp = mkdtempSync(join(tmpdir(), 'tvsmart-releaseprobe-'));
  probe = probeschluessel(tmp, 'probe');
  vertrauen = join(tmp, 'vertrauen');
  mkdirSync(vertrauen);
  copyFileSync(probe.pem, join(vertrauen, 'release-probe.pem'));
  copyFileSync(join(WURZEL, 'vertrauen', 'test-app.pem'), join(vertrauen, 'test-app.pem'));
  probe.oeffentlich = join(vertrauen, 'release-probe.pem');
  ergebnis = baueKanal({ kanal: 'release', signierer: probe, version: VERSION, commit: 'probe', sauber: false, vertrauen, basis: join(tmp, 'aus') });
});
after(() => { if (tmp) rmSync(tmp, { recursive: true, force: true }); });

const pakete = () => ergebnis.bericht.dateien.filter((d) => /\.(apk|ipk)$/.test(d.datei)).map((d) => ({
  plattform: d.datei.startsWith('androidtv/') ? 'androidtv' : 'webos', datei: join(tmp, 'aus', d.datei),
}));

test('Releaseprobe baut APK und IPK im Releasekanal', { skip: ohne }, () => {
  assert.equal(ergebnis.bericht.kanal, 'release');
  assert.equal(ergebnis.bericht.releaseprobe, true);
  assert.equal(pakete().length, 2);
  assert.ok(!ergebnis.datei.startsWith(WURZEL), 'Probe schreibt nicht ins Projekt');
});

test('Releasepakete gelten nur im Releasekanal', { skip: ohne }, () => {
  const schluessel = ladeSchluessel(vertrauen);
  for (const p of pakete()) {
    assert.equal(pruefeAppPaket(liesPaket(p.datei), { plattform: p.plattform, schluessel, kanal: 'release' }).fehler, null);
    assert.ok(pruefeAppPaket(liesPaket(p.datei), { plattform: p.plattform, schluessel, kanal: 'test' }).fehler);
  }
});

test('Releasepakete gelten nicht mit den Ankern des Projekts', { skip: ohne }, () => {
  for (const p of pakete()) {
    assert.ok(pruefeAppPaket(liesPaket(p.datei), { plattform: p.plattform, schluessel: ladeSchluessel(), kanal: 'release' }).fehler);
  }
});

test('verändertes Releasepaket wird abgelehnt', { skip: ohne }, () => {
  const apk = pakete().find((p) => p.plattform === 'androidtv').datei;
  const kopie = join(tmp, 'veraendert.apk');
  const daten = readFileSync(apk);
  daten[daten.length - 100] ^= 0xff;
  writeFileSync(kopie, daten);
  copyFileSync(`${apk}.manifest.json`, `${kopie}.manifest.json`);
  copyFileSync(`${apk}.manifest.sig`, `${kopie}.manifest.sig`);
  assert.ok(pruefeAppPaket(liesPaket(kopie), { plattform: 'androidtv', schluessel: ladeSchluessel(vertrauen), kanal: 'release' }).fehler);
});

test('Testschlüssel kann keinen Release bauen', { skip: ohne }, () => {
  assert.throws(() => baueKanal({ kanal: 'release', signierer: android.testsignierer(), version: VERSION, commit: 'x', sauber: false }),
    /Kanal und Signierer/);
  assert.throws(() => baueKanal({ kanal: 'test', signierer: probe, version: VERSION, commit: 'x', sauber: false, vertrauen, basis: join(tmp, 'x') }),
    /Kanal und Signierer/);
});

test('Probe mit Schlüssel im Projekt oder ohne Wegwerfordner ist gesperrt', { skip: ohne }, () => {
  const imProjekt = { ...probe, speicher: join(WURZEL, '.schluessel', 'probe.p12') };
  assert.throws(() => baueKanal({ kanal: 'release', signierer: imProjekt, version: VERSION, commit: 'x', sauber: false, vertrauen, basis: join(tmp, 'y') }),
    /Wegwerfschlüssel/);
  assert.throws(() => baueKanal({ kanal: 'release', signierer: probe, version: VERSION, commit: 'x', sauber: false, vertrauen, basis: join(WURZEL, 'dist', 'probe') }),
    /außerhalb des Projekts/);
  assert.throws(() => baueKanal({ kanal: 'release', signierer: probe, version: VERSION, commit: 'x', sauber: false }),
    /außerhalb des Projekts/);
  assert.throws(() => baueKanal({ kanal: 'test', signierer: android.testsignierer(), version: VERSION, commit: 'x', sauber: false, vertrauen }),
    /nur für eine Releaseprobe/);
});

test('ein echter Releaseschlüssel bekommt keine Passwortdatei', { skip: ohne }, () => {
  const echt = { ...probe, probe: false };
  assert.throws(() => android.baue(VERSION, join(tmp, 'z'), w, echt), /Passwortdatei/);
});

test('derselbe Schlüssel als Test- und Releaseanker sperrt die Probe', { skip: ohne }, () => {
  const doppelt = join(tmp, 'doppelt');
  mkdirSync(doppelt);
  copyFileSync(probe.pem, join(doppelt, 'release-probe.pem'));
  copyFileSync(probe.pem, join(doppelt, 'test-probe.pem'));
  assert.throws(() => baueKanal({ kanal: 'release', signierer: { ...probe, oeffentlich: join(doppelt, 'release-probe.pem') },
    version: VERSION, commit: 'x', sauber: false, vertrauen: doppelt, basis: join(tmp, 'd') }), /Test und Release/);
  assert.equal(existsSync(join(tmp, 'd')), false, 'nichts verlässt den Arbeitsordner');
});

test('im Projekt liegt danach weder Probeschlüssel noch Probeausgabe', { skip: ohne }, () => {
  assert.deepEqual(readdirSync(join(WURZEL, 'vertrauen')).filter((f) => /probe/.test(f)), []);
  assert.equal(existsSync(join(WURZEL, 'dist', 'release')), false);
  assert.equal(readdirSync(join(WURZEL, '.schluessel')).some((f) => /probe/.test(f)), false);
});
