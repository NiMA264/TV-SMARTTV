import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ausBildschirm, ausNetzwerk } from '../src/erkennung/beobachtung.js';
import { analysiereDateien, signaleAus } from '../src/erkennung/dateien.js';
import { plattformHinweise } from '../src/erkennung/hinweise.js';
import { parseEdid } from '../src/erkennung/lokal.js';
import * as mdns from '../src/erkennung/mdns.js';
import { beschreibe, suchplan, verarbeite } from '../src/erkennung/netzwerk.js';
import * as ssdp from '../src/erkennung/ssdp.js';
import { WURZEL, ladeKatalog } from '../src/kern/katalog.js';
import { bewerte } from '../src/kern/kompatibilitaet.js';
import { schreibe, tempordner } from './hilfen.js';

const k = ladeKatalog();
const antwort = (st, ort = '') =>
  Buffer.from(`HTTP/1.1 200 OK\r\nST: ${st}\r\nSERVER: Test/1\r\nUSN: uuid:GEHEIME-ID\r\nLOCATION: ${ort}\r\n\r\n`);

function mdnsAntwort(dienst) {
  const p = mdns.anfrage(dienst);
  const kopf = Buffer.from(p.subarray(0, 12));
  kopf.writeUInt16BE(0x8400, 2);
  kopf.writeUInt16BE(1, 6);
  return Buffer.concat([kopf, p.subarray(12), Buffer.from([0xc0, 12, 0, 12, 0, 1, 0, 0, 0, 60, 0, 2, 0xc0, 12])]);
}

test('Erkennung importiert keine Installationslogik, die Engine keine Erkennung', () => {
  const importe = (ordner) => readdirSync(join(WURZEL, 'src', ordner))
    .flatMap((f) => [...readFileSync(join(WURZEL, 'src', ordner, f), 'utf8').matchAll(/from '([^']+)'/g)].map((m) => m[1]));
  for (const i of importe('erkennung')) assert.doesNotMatch(i, /installation|kompatibilitaet/);
  for (const i of [...importe('installation'), ...importe('kern')]) assert.doesNotMatch(i, /erkennung/);
});

test('Suchplan entsteht aus den Adaptern', () => {
  const { pakete, ungueltig } = suchplan(k.adapter);
  const alles = pakete.map((p) => p.daten.toString('latin1')).join();
  for (const s of ['ST: roku:ecp', 'ST: ssdp:all', 'webos-second-screen', '_androidtvremote2']) assert.ok(alles.includes(s), s);
  assert.deepEqual(ungueltig, []);
  assert.throws(() => ssdp.suchnachricht('x\r\nEVIL: 1'));
});

test('SSDP und mDNS ergeben Plattformhinweise, keine Freigabe', async () => {
  const geraete = new Map();
  verarbeite(geraete, antwort('roku:ecp'), { address: '192.168.0.5', port: 1900 });
  verarbeite(geraete, mdnsAntwort('_androidtvremote2._tcp.local'), { address: '192.168.0.6', port: 5353 });
  const [a, b] = await Promise.all([...geraete.values()].map((g) => beschreibe(g, k.adapter)));
  assert.equal(a.hinweise[0].plattform, 'roku');
  assert.equal(b.hinweise[0].plattform, 'androidtv');
  assert.ok(!JSON.stringify([a, b]).includes('GEHEIME-ID'));
  const r = bewerte(k, ausNetzwerk(k, b));
  assert.equal(r.plattform.id, 'androidtv');
  assert.equal(r.freigegeben, false);
});

test('Antworten von außerhalb des lokalen Netzes werden verworfen, die Liste ist begrenzt', () => {
  const geraete = new Map();
  verarbeite(geraete, antwort('roku:ecp'), { address: '8.8.8.8', port: 1900 });
  assert.equal(geraete.size, 0);
  for (let i = 0; i < 300; i += 1) verarbeite(geraete, antwort('x'), { address: `10.0.${i >> 8}.${i & 255}`, port: 1900 });
  assert.equal(geraete.size, 128);
});

test('Beschreibung nur vom Absender selbst', () => {
  const ok = (ort, von = '192.168.0.5') => Boolean(ssdp.erlaubteAdresse(ort, von));
  assert.ok(ok('http://192.168.0.5:8060/'));
  for (const ort of ['http://192.168.0.1/', 'http://example.com/', 'https://192.168.0.5/', 'http://u:p@192.168.0.5/', 'file:///c:/x', 'http://127.0.0.1/', '']) {
    assert.equal(ok(ort), false, ort);
  }
  assert.equal(ok('http://8.8.8.8/', '8.8.8.8'), false);
});

test('Beschreibung: echte HTTP-Abfrage, keine Umleitung, Größengrenze, keine Seriennummer', async (t) => {
  const server = createServer((req, res) => {
    if (req.url === '/weiter') res.writeHead(302, { location: '/gut' }).end();
    else if (req.url === '/gross') res.end('x'.repeat(300 * 1024));
    else res.end('<root><manufacturer>Beispiel &amp; Co</manufacturer><modelName>TV-9</modelName><serialNumber>SN-GEHEIM</serialNumber><friendlyName>Wohnzimmer Privat</friendlyName></root>');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const hole = (pfad) => ssdp.holeBeschreibung(`http://127.0.0.1:${server.address().port}${pfad}`, '127.0.0.1');

  const r = await hole('/gut');
  assert.equal(r.hersteller, 'Beispiel & Co');
  assert.equal(r.modell, 'TV-9');
  assert.doesNotMatch(JSON.stringify(r), /GEHEIM|Privat/);
  assert.equal(await hole('/weiter'), null);
  assert.equal(await hole('/gross'), null);
});

test('kaputte Netzwerkpakete stürzen nicht ab', () => {
  const gut = mdnsAntwort('_androidtvremote2._tcp.local');
  const schleife = Buffer.from(gut);
  schleife[12] = 0xc0;
  schleife[13] = 12;
  assert.equal(mdns.parseAntwort(schleife), null);
  for (let i = 0; i < gut.length; i += 1) assert.doesNotThrow(() => mdns.parseAntwort(gut.subarray(0, i)));
  let x = 7;
  for (let runde = 0; runde < 20000; runde += 1) {
    const p = Buffer.from(gut);
    for (let j = 0; j < 4; j += 1) {
      x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
      p[x % p.length] = x >>> 24;
    }
    verarbeite(new Map(), p, { address: '10.0.0.2', port: runde % 2 ? 5353 : 1900 });
  }
});

test('Bildschirmkennung wird über Daten einem Hersteller zugeordnet', () => {
  const e = Buffer.alloc(128);
  Buffer.from([0, 255, 255, 255, 255, 255, 255, 0]).copy(e);
  e.writeUInt16BE(((15 << 10) | (18 << 5) | 14), 8);
  e[17] = 23;
  e[57] = 0xfc;
  e.write('CLB32B700\n', 59, 'latin1');
  const b = parseEdid(e);
  assert.deepEqual(b, { kennung: 'ORN', name: 'CLB32B700', jahr: 2013 });
  const r = bewerte(k, ausBildschirm(k, b));
  assert.equal(r.profil.id, 'orion-clb32b700');
  assert.equal(r.freigegeben, false);
  assert.equal(ausBildschirm(k, { kennung: 'ZZZ', name: 'X' }).marke, '');
});

test('Firmware: Kennung und Plattform über Blockgrenzen, nie abgeschnitten', (t) => {
  for (let versatz = 40; versatz < 70; versatz += 1) {
    const dir = tempordner(t);
    schreibe(join(dir, 'fw.bin'), `${'.'.repeat(versatz)} TP.MS3463S.PB801 org.tizen.home ${'.'.repeat(80)}`);
    const r = analysiereDateien(join(dir, 'fw.bin'), k, { block: 64 });
    assert.deepEqual(r.dateien[0].kennungen.map((x) => x.wert), ['TP.MS3463S.PB801'], String(versatz));
    assert.deepEqual(plattformHinweise(k.adapter, signaleAus(r)).map((h) => h.plattform), ['tizen']);
  }
});

test('spezielle Plattform geht vor Linux allgemein', () => {
  const h = (...werte) => plattformHinweise(k.adapter, werte.map((wert) => ({ kanal: 'dateien', wert }))).map((x) => x.plattform);
  assert.deepEqual(h('Linux version '), ['linux-tv']);
  assert.deepEqual(h('Linux version ', 'com.webos.service'), ['webos']);
});
