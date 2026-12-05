// Hardwareprofile, Matrix und die neuen Analysatorteile. Alle Dateien hier sind selbst erzeugt, keine TV-Firmware.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { crc32 } from 'node:zlib';
import { analysiereFirmware } from '../src/firmware/analysator.js';
import { eignung, hardwarematrix, ladeHardware, pruefeHardwaredaten } from '../src/hardware/matrix.js';
import { WURZEL, ladeKatalog } from '../src/kern/katalog.js';
import { matrixAlsMarkdown } from '../werkzeuge/hardwarematrix.mjs';
import { tempordner } from './hilfen.js';

const daten = ladeHardware();
const katalog = ladeKatalog();

async function analysiere(t, inhalt) {
  const datei = join(tempordner(t), 'probe.bin');
  writeFileSync(datei, Buffer.concat([Buffer.from(inhalt), Buffer.alloc(2048)]));
  return analysiereFirmware(datei, katalog);
}

test('Hardwaredaten sind gültig', () => assert.deepEqual(pruefeHardwaredaten(daten), []));

test('Beleg ohne Quelle fällt auf', () => {
  const falsch = structuredClone(daten);
  falsch.familien[3].belege = { kernel: { stand: 'erprobt', grund: 'behauptet' } };
  assert.match(pruefeHardwaredaten(falsch).join(), /ohne Quelle/);
});

for (const f of hardwarematrix(daten)) {
  test(`Matrix ${f.id}: heute nicht unterstützbar`, () => {
    assert.equal(f.unterstuetzbar, false);
    assert.equal(f.funktionen.length, 5);
  });
}

test('erst wenn jeder Baustein erprobt ist, gilt eine Familie als unterstützbar', () => {
  const ids = Object.keys(daten.anforderungen.bausteine);
  const familie = (stand, ohne) => ({
    id: 'probe', name: 'Probe', quellen: { q: 'Testprotokoll' },
    belege: Object.fromEntries(ids.filter((i) => i !== ohne).map((i) => [i, { stand, quelle: 'q', grund: 'x' }])),
  });
  const pruefe = (f) => hardwarematrix({ familien: [f], anforderungen: daten.anforderungen })[0].unterstuetzbar;
  assert.equal(pruefe(familie('erprobt')), true);
  assert.equal(pruefe(familie('quellcode')), false);
  for (const id of ids) assert.equal(pruefe(familie('erprobt', id)), false, id);
});

const PROFILE = {
  'nichts bekannt': [{}, ['NICHT BEURTEILBAR', 'NICHT BEURTEILBAR']],
  'Scaler mit 16 MB': [{ ram_mb: 16, flash_mb: 8 }, ['NICHT GEEIGNET', 'NICHT GEEIGNET']],
  'nur RAM bekannt, zu klein': [{ ram_mb: 64 }, ['NICHT GEEIGNET', 'NICHT GEEIGNET']],
  'nur RAM bekannt, groß': [{ ram_mb: 2048 }, ['NICHT BEURTEILBAR', 'NICHT BEURTEILBAR']],
  'mittlere Hardware': [{ ram_mb: 512, flash_mb: 4096 }, ['OFFEN: TREIBER UND RECOVERY NICHT ERPROBT', 'NICHT GEEIGNET']],
  'große Hardware': [{ ram_mb: 2048, flash_mb: 8192 }, ['OFFEN: TREIBER UND RECOVERY NICHT ERPROBT', 'OFFEN: TREIBER UND RECOVERY NICHT ERPROBT']],
  'ungültige Werte': [{ ram_mb: 0, flash_mb: NaN }, ['NICHT BEURTEILBAR', 'NICHT BEURTEILBAR']],
};
for (const [name, [werte, soll]] of Object.entries(PROFILE)) {
  test(`Eignung: ${name}`, () => {
    const r = eignung(werte, daten.anforderungen);
    assert.deepEqual(r.map((x) => x.ergebnis), soll);
    for (const x of r) assert.equal(x.grad, 'entwurf');
  });
}

const CHIPS = {
  'mstar-2013': 'board edison_SMP start',
  'mediatek-mt53': 'chip MT5396 rev',
  'lg-lg1k': 'lge,lg1312 ref',
  'mstar-einfach': 'MSD3463GU board',
  'novatek-nt725': 'soc NT72563 ok',
  'realtek-rtd28': 'RTD2851M main',
  'amlogic-tv': 'amlogic, t962 dtb',
  'hisilicon-tv': 'Hi3751 chip',
};
for (const [id, text] of Object.entries(CHIPS)) {
  test(`SoC-Familie aus Textfund: ${id}`, async (t) => {
    const r = await analysiere(t, `\0${text}\0`);
    assert.deepEqual(r.klassifikation.soc.map((s) => s.id), [id]);
    assert.equal(r.klassifikation.soc[0].guete, 'hinweis');
    assert.equal(r.klassifikation.soc[0].unterstuetzbar, false);
  });
}

test('ähnliche Zeichenfolgen sind keine SoC-Familie', async (t) => {
  assert.deepEqual((await analysiere(t, 'AMT5396X MT53961 NT7256 xlg13120')).klassifikation.soc, []);
});

test('Partitionsliste nennt Speicher und Recovery', async (t) => {
  const r = await analysiere(t, '\0mtdparts=nand0:512k(boot)ro,8m(kernel),16m(recovery),-(data) console=ttyS0\0');
  const f = r.funde.find((x) => x.format === 'partitionsliste');
  assert.equal(f.felder.summe, 512 * 1024 + 24 * 1024 ** 2);
  assert.deepEqual(f.felder.partitionen.map((p) => p.name), ['boot', 'kernel', 'recovery', 'data']);
  assert.equal(r.klassifikation.speicher.flash, 'struktur');
  assert.equal(r.bereiche.wiederherstellung.stand, 'hinweis');
});

test('kaputte Partitionsliste wird nicht geraten', async (t) => {
  const r = await analysiere(t, '\0mtdparts=nand0:12q(boot),(x)\0blkdevparts=:::\0');
  assert.ok(!r.funde.some((f) => f.format === 'partitionsliste'));
});

function gpt(sektor) {
  const b = Buffer.alloc(sektor * 2 + 4 * 128);
  const tabelle = b.subarray(sektor * 2);
  tabelle.fill(1, 0, 32);
  tabelle.writeBigUInt64LE(100n, 32);
  tabelle.writeBigUInt64LE(199n, 40);
  tabelle.write('recovery', 56, 'utf16le');
  const h = b.subarray(sektor, sektor + 92);
  h.write('EFI PART');
  h.writeUInt32LE(0x10000, 8);
  h.writeUInt32LE(92, 12);
  h.writeBigUInt64LE(1n, 24);
  h.writeBigUInt64LE(2n, 72);
  h.writeUInt32LE(4, 80);
  h.writeUInt32LE(128, 84);
  h.writeUInt32LE(crc32(tabelle), 88);
  h.writeUInt32LE(crc32(h), 16);
  return b;
}

for (const sektor of [512, 4096]) {
  test(`GPT mit Prüfsummen, Sektor ${sektor}`, async (t) => {
    const f = (await analysiere(t, gpt(sektor))).funde.find((x) => x.format === 'gpt');
    assert.equal(f.guete, 'pruefsumme');
    assert.deepEqual(f.felder.partitionen, [{ name: 'recovery', bytes: 100 * sektor }]);
  });

  test(`veränderte GPT-Tabelle zählt nicht, Sektor ${sektor}`, async (t) => {
    const b = gpt(sektor);
    b[sektor * 2 + 40] ^= 1;
    assert.ok(!(await analysiere(t, b)).funde.some((x) => x.format === 'gpt'));
  });
}

test('Treiber werden klassifiziert und bleiben Hinweise', async (t) => {
  const r = await analysiere(t, '\0stmmac\0evdev\0/dev/fb0\0snd_soc_core\0v4l2-mem2mem\0');
  for (const teil of ['netzwerk', 'eingabe', 'grafik', 'medien']) assert.equal(r.klassifikation.treiber[teil], 'hinweis', teil);
});

test('veröffentlichte Matrix entspricht den Daten', () => {
  assert.equal(readFileSync(join(WURZEL, 'docs', 'HARDWAREMATRIX.md'), 'utf8'), matrixAlsMarkdown(daten));
});
