// Phase 4 und 5.
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ausBildschirm, ausNetzwerk } from '../src/erkennung/beobachtung.js';
import { beschreibe } from '../src/erkennung/netzwerk.js';
import { ladeKatalog } from '../src/kern/katalog.js';
import { bewerte } from '../src/kern/kompatibilitaet.js';
import { pruefeAdapter } from '../src/kern/schema.js';
import { bereiteDatentraegerVor, bewerteUsb } from '../src/usb/manager.js';
import { cli, tempordner } from './hilfen.js';

const k = ladeKatalog();
const klasse = (b) => bewerte(k, b).geraet.klasse;

test('fünf Geräteklassen sind getrennt, externe gekennzeichnet', () => {
  const faelle = [
    [{ marke: 'ORION', modell: 'CLB32B700' }, 'fernseher', false],
    [{ marke: 'SEI Robotics', modell: 'MagentaTV One (2. Generation)' }, 'box', true],
    [{ marke: 'SEI', modell: 'waipu.tv Stick (G2)' }, 'stick', true],
    [{ marke: 'Samsung', modell: 'LC32G5xT' }, 'monitor', true],
    [{ marke: 'Nie Gehört', modell: 'X1' }, 'unbekannt', null],
  ];
  for (const [b, id, extern] of faelle) {
    assert.equal(klasse(b).id, id, b.modell);
    assert.equal(klasse(b).extern, extern, b.modell);
  }
});

test('HKC-TV ist weder DYON noch automatisch ein Fernseher', () => {
  const b = ausBildschirm(k, { kennung: 'HKC', name: 'HKC-TV' });
  assert.equal(b.marke, 'HKC');
  const r = bewerte(k, b);
  assert.equal(r.geraet.klasse.id, 'unbekannt');
  assert.equal(r.profil, null);
  assert.doesNotMatch(JSON.stringify(r), /DYON/i);
  for (const h of k.hersteller) assert.doesNotMatch([h.name, ...(h.aliase ?? [])].join(), /DYON/i);
});

test('Plattformhinweis macht aus einem Gerät keinen Fernseher', () => {
  for (const plattform of k.adapter.keys()) {
    assert.equal(klasse({ modell: 'Irgendwas', hinweise: [{ plattform }] }).id, 'unbekannt');
  }
});

test('eigene Angabe ist erkennbar und nicht belegt', () => {
  const r = klasse({ modell: 'X', klasse: 'box' });
  assert.equal(r.id, 'box');
  assert.equal(r.herkunft, 'eigene Angabe');
  assert.equal(r.belegt, false);
  assert.equal(klasse({ modell: 'X', klasse: '__proto__' }).id, 'unbekannt');
});

test('widersprüchliche Namenshinweise bleiben unbekannt', () => {
  assert.equal(klasse({ modell: 'TV-Box Stick' }).id, 'unbekannt');
});

test('generisches Profil: nur Erkanntes, sichere Diagnose, keine Freigabe', async () => {
  const g = {
    adresse: '10.0.0.3',
    orte: new Set(),
    signale: new Map([
      ['a', { kanal: 'ssdp', wert: 'urn:schemas-upnp-org:device:MediaRenderer:1' }],
      ['b', { kanal: 'ssdp', wert: 'uuid:1234-GEHEIM' }],
    ]),
  };
  const b = ausNetzwerk(k, await beschreibe(g, k.adapter));
  assert.doesNotMatch(JSON.stringify(b), /GEHEIM/);
  const r = bewerte(k, { ...b, marke: 'Unbekannte Marke', modell: 'Z1' });
  assert.deepEqual(r.geraet.faehigkeiten.map((f) => f.id), ['wiedergabe']);
  assert.ok(r.geraet.diagnose.length >= 4);
  assert.equal(r.vorschlag, null);
  assert.equal(r.freigegeben, false);
});

test('ohne Signale keine erfundenen Fähigkeiten', () => {
  assert.deepEqual(bewerte(k, { marke: 'X', modell: 'Y' }).geraet.faehigkeiten, []);
});

test('vier USB-Arten je Plattform', () => {
  for (const a of [null, ...k.adapter.values()]) {
    assert.deepEqual(bewerteUsb(a).arten.map((x) => x.nummer), [1, 2, 3, 4]);
  }
  const arten = (id) => Object.fromEntries(bewerteUsb(k.adapter.get(id)).arten.map((x) => [x.id, x.beleg]));
  assert.equal(arten('androidtv').installation, 'dokumentiert');
  assert.equal(arten('androidtv').ohne, 'trifft-nicht-zu');
  // Ein Firmwareupdate des Herstellers macht USB nicht zum Installationsweg.
  assert.equal(arten('tizen').update, 'dokumentiert');
  assert.equal(arten('tizen').ohne, 'trifft-zu');
  assert.equal(arten('legacy').ohne, 'trifft-zu');
});

test('kein Menü auf dem TV ohne belegte Plattformunterstützung', () => {
  for (const a of k.adapter.values()) assert.equal(bewerteUsb(a).menueAufTv, false, a.id);
  assert.equal(bewerteUsb(null).menueAufTv, false);
  const dateien = new Set(['installation.js']);
  for (const [art, beleg] of [['installation', 'nicht-verifiziert'], ['update', 'ungeklaert'], ['datentraeger', 'ungeklaert']]) {
    const a = structuredClone(k.adapter.get('androidtv'));
    a.usb[art] = { beleg, grund: 'x', menue_auf_tv: true };
    assert.ok(pruefeAdapter(a, { transporte: k.transporte, vorhandeneDateien: dateien }).length, art);
  }
});

test('fehlender USB-Anschluss', () => {
  const r = bewerteUsb(k.adapter.get('androidtv'), 'fehlt');
  assert.equal(r.ausfuehrbar, false);
  assert.equal(r.datentraegerVorbereitbar, false);
});

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 3072 });
function auftrag(ziel, plattform = 'androidtv') {
  const daten = Buffer.from('apk');
  const manifest = Buffer.from(JSON.stringify({
    schema: 1, art: 'app', kanal: 'test', plattform, app: 'test.app', version: 1,
    sha256: createHash('sha256').update(daten).digest('hex'),
  }));
  return {
    katalog: k, plattform, ziel,
    paket: { daten, manifest, signatur: sign('sha256', manifest, privateKey) },
    schluessel: [{ kanal: 'test', pem: publicKey.export({ type: 'spki', format: 'pem' }) }],
    bestaetige: async (t) => t,
  };
}

test('Datenträger: nur kopieren, kein Autostart, nichts überschreiben', async (t) => {
  const dir = tempordner(t);
  assert.equal((await bereiteDatentraegerVor(auftrag(dir))).status, 'VORBEREITET');
  assert.deepEqual(readdirSync(dir), ['TV-SMARTTV']);
  assert.deepEqual(readdirSync(join(dir, 'TV-SMARTTV')).sort(), ['LIESMICH.txt', 'tv-smarttv.apk']);
  assert.equal((await bereiteDatentraegerVor(auftrag(dir))).status, 'GESPERRT');
});

test('Datenträger: gesperrt ohne Weg, Bestätigung oder gültiges Paket', async (t) => {
  const dir = tempordner(t);
  for (const id of ['tizen', 'legacy', 'webos']) {
    assert.equal((await bereiteDatentraegerVor(auftrag(dir, id))).status, 'GESPERRT');
  }
  assert.equal((await bereiteDatentraegerVor({ ...auftrag(dir), bestaetige: async () => 'ja' })).status, 'ABGEBROCHEN');
  const kaputt = auftrag(dir);
  kaputt.paket.daten = Buffer.from('anders');
  assert.equal((await bereiteDatentraegerVor(kaputt)).status, 'GESPERRT');
  assert.equal((await bereiteDatentraegerVor(auftrag('relativ'))).status, 'GESPERRT');
  assert.equal(existsSync(join(dir, 'TV-SMARTTV')), false);
});

test('USB-Manager über den Programmeinstieg', () => {
  const r = cli(['usb', '--plattform', 'tizen']);
  assert.equal(r.status, 0, r.stderr);
  for (const n of ['1.', '2.', '3.', '4.']) assert.ok(r.stdout.includes(`  ${n} `));
  assert.match(r.stdout, /nicht eingeplant/);
});

test('Installationsbefehl ohne Angaben verändert nichts und meldet Fehler', () => {
  assert.equal(cli(['installieren']).status, 1);
});
