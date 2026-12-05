// Windows-USB-Schreibassistent: Kernfunktionen (Groessenpruefung, Bestaetigung, virtuelles Schreiben, Verifikation).
// Geprueft wird gegen einen virtuellen Datentraeger (Datei), ohne echtes Geraet und ohne Adminrechte.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  bestaetigungstext, erwarteteSumme, groessePruefung, schreibeVirtuell, sha256Datei, verifiziere,
} from '../werkzeuge/usb-schreiben.mjs';

const MIB = 1024 * 1024;

test('USB-Schreiben: Größenprüfung', () => {
  assert.equal(groessePruefung(10 * MIB, 16 * MIB).ok, true);
  assert.equal(groessePruefung(20 * MIB, 16 * MIB).ok, false);
  assert.equal(groessePruefung(10 * MIB, 0).ok, false);
});

test('USB-Schreiben: Bestätigungstext nennt Ziel und Prüfsummenanfang', () => {
  const t = bestaetigungstext('2', 'abcdef0123456789');
  assert.equal(t, 'SCHREIBEN 2 abcdef012345');
});

test('USB-Schreiben: erwartete Prüfsumme aus SHA256SUMS lesen', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tvs-usb-'));
  try {
    const datei = join(dir, 'SHA256SUMS.txt');
    writeFileSync(datei, `${'a'.repeat(64)}  installer-x86_64.img\n${'b'.repeat(64)} *andere.img\n`);
    assert.equal(erwarteteSumme(datei, 'installer-x86_64.img'), 'a'.repeat(64));
    assert.equal(erwarteteSumme(datei, 'andere.img'), 'b'.repeat(64));
    assert.equal(erwarteteSumme(datei, 'fehlt.img'), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('USB-Schreiben: virtuelles Schreiben und Verifikation (SHA-256 des Abbilds)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tvs-usb-'));
  try {
    const abbild = join(dir, 'abbild.img');
    const inhalt = randomBytes(3 * MIB + 123);
    writeFileSync(abbild, inhalt);
    const ziel = join(dir, 'stick.img');

    // Datenträger größer als das Abbild: Rest wird mit Nullen aufgefüllt, Verifikation prüft nur die Abbildbytes.
    const r = schreibeVirtuell({ abbild, ziel, kapazitaet: 8 * MIB });
    assert.equal(r.abbildBytes, inhalt.length);

    const v = verifiziere({ abbild, ziel });
    assert.equal(v.ok, true);
    assert.equal(v.bytes, inhalt.length);
    assert.equal(v.gelesen, inhalt.length);
    assert.equal(v.sha_abbild, createHash('sha256').update(inhalt).digest('hex'));
    assert.equal(v.sha_ziel, v.sha_abbild);
    assert.equal(sha256Datei(abbild), v.sha_abbild);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('USB-Schreiben: Abbild größer als Datenträger wird abgelehnt', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tvs-usb-'));
  try {
    const abbild = join(dir, 'gross.img');
    writeFileSync(abbild, randomBytes(2 * MIB));
    assert.throws(() => schreibeVirtuell({ abbild, ziel: join(dir, 'klein.img'), kapazitaet: 1 * MIB }), /größer/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('USB-Schreiben: beschädigtes Ziel fällt bei der Verifikation durch', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tvs-usb-'));
  try {
    const abbild = join(dir, 'abbild.img');
    writeFileSync(abbild, randomBytes(1 * MIB));
    const ziel = join(dir, 'stick.img');
    schreibeVirtuell({ abbild, ziel });
    // Ein Byte im Ziel verändern
    const b = readFileSync(ziel);
    b[0] ^= 0xff;
    writeFileSync(ziel, b);
    assert.equal(verifiziere({ abbild, ziel }).ok, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
