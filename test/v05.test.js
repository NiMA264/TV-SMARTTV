// Neu in 0.5: Mehrplattform, Oberfläche, Analysator, Assistent, Schlüsseltrennung.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { crc32 } from 'node:zlib';
import { matrix, stelleDar } from '../src/assistent/darstellung.js';
import { erstelleServer, saubereBeobachtung } from '../src/assistent/server.js';
import { analysiereFirmware } from '../src/firmware/analysator.js';
import { WURZEL, ladeKatalog } from '../src/kern/katalog.js';
import { baueSeite } from '../src/runtime-bauen.js';
import { pruefeInhalt, sammle } from '../werkzeuge/paket-bauen.mjs';
import { mitTexten } from '../werkzeuge/texte.mjs';
import { exakt, fertig, schreibe, tempordner } from './hilfen.js';

const k = ladeKatalog();
const quelle = (f) => readFileSync(join(WURZEL, f), 'utf8');
const kern = vm.runInNewContext(`${quelle('runtime/kern.js')};TVS_KERN`);
const sha = (b) => createHash('sha256').update(b).digest('hex');

// ---- Oberfläche

test('kern.js entspricht texte.json', () => {
  assert.equal(mitTexten(), quelle('runtime/kern.js'));
});

test('acht Sprachen, vollständig, reihum umschaltbar', () => {
  const sprachen = Array.from(kern.sprachen);
  assert.equal(sprachen.length, 8);
  const alle = Object.keys(kern.texte.de).sort();
  for (const s of sprachen) {
    assert.deepEqual(Object.keys(kern.texte[s]).sort(), alle, s);
    for (const [key, wert] of Object.entries(kern.texte[s])) assert.ok(wert.trim(), `${s}:${key}`);
  }
  const app = kern.erstelle({}, 'de');
  app.druecke('rechts');
  app.druecke('runter');
  app.druecke('ok');
  const gesehen = [];
  for (let i = 0; i < sprachen.length; i += 1) {
    app.druecke('ok');
    gesehen.push(app.zustand.sprache);
  }
  assert.deepEqual(gesehen.sort(), [...sprachen].sort());
  assert.equal(app.zustand.sprache, 'de');
});

test('neue Runtime-Module bleiben ES3', { skip: process.platform !== 'win32' }, (t) => {
  const dir = tempordner(t);
  for (const [i, f] of ['runtime/web-medien.js', 'plattformen/androidtv/runtime.js'].entries()) {
    const datei = join(dir, `m${i}.js`);
    writeFileSync(datei, `function nurSyntax() {\n${quelle(f)}\n}\nWScript.Echo('OK');`.replace(/[^\x00-\x7f]/g, '?'));
    const r = spawnSync('cscript.exe', ['//nologo', '//E:jscript', datei], { encoding: 'utf8', timeout: 20000 });
    assert.match(r.stdout, /^OK/, `${f}: ${r.stdout}${r.stderr}`);
  }
});

test('Stil verzichtet auf das, was alte und schwache Geräte nicht schaffen', () => {
  const css = quelle('runtime/stil.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /display:\s*(flex|grid)|var\(|box-shadow|animation|transition|filter:/);
});

test('Medienadressen: nur http und https mit bekannter Dateiart', () => {
  const m = vm.runInNewContext(`${quelle('runtime/web-medien.js')};TVS_WEB_MEDIEN`);
  for (const gut of ['http://h/a.mp4', 'HTTPS://h/b.PNG?x=1', 'https://h/c.mp3#t']) assert.equal(m.erlaubt(gut), true, gut);
  for (const schlecht of ['javascript:alert(1)//.png', 'file:///c:/a.mp4', 'data:image/png,x.png', 'http://h/a.exe', 'http://h/a b.png', '']) {
    assert.equal(m.erlaubt(schlecht), false, schlecht);
  }
});

test('gemeinsamer Code: Plattformen unterscheiden sich nur im Anbindungsskript', () => {
  const seite = (id) => baueSeite({ tasten: {}, skript: quelle(`plattformen/${id}/runtime.js`) });
  for (const id of ['androidtv', 'webos', 'tizen']) {
    for (const teil of ['runtime/kern.js', 'runtime/ansicht.js', 'runtime/stil.css']) assert.ok(seite(id).includes(quelle(teil)), `${id}: ${teil}`);
  }
});

test('gemeinsame Runtime nennt keine Plattform', () => {
  for (const f of readdirSync(join(WURZEL, 'runtime'))) {
    const s = quelle(`runtime/${f}`).replace(/LG Smart UI|Roboto/g, '');
    assert.doesNotMatch(s, /android|webos|tizen|vidaa|roku|palm|luna:/i, f);
  }
});

test('webOS-Paketangaben erfüllen die dokumentierten Regeln', () => {
  const a = JSON.parse(quelle('apps/webos/appinfo.json'));
  for (const key of ['id', 'title', 'type', 'main', 'icon']) assert.ok(a[key], key);
  assert.match(a.id, /^[a-z0-9][a-z0-9.-]+$/);
  assert.doesNotMatch(a.id, /^com\.(palm|webos|lge)/);
  assert.equal(a.type, 'web');
  assert.equal(a.disableBackHistoryAPI, true);
  for (const [datei, kante] of [[a.icon, 80], [a.largeIcon, 130]]) {
    const png = readFileSync(join(WURZEL, 'apps/webos', datei));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [kante, kante], datei);
  }
});

// ---- Firmwareanalysator

function uimage(daten = Buffer.from('kernel')) {
  const h = Buffer.alloc(64);
  h.writeUInt32BE(0x27051956, 0);
  h.writeUInt32BE(daten.length, 12);
  h.writeUInt32BE(crc32(daten), 24);
  h[28] = 5;
  h[29] = 2;
  h[30] = 2;
  h.write('Linux-3.10', 32);
  h.writeUInt32BE(crc32(h), 4);
  return Buffer.concat([h, daten]);
}

function ubi() {
  const h = Buffer.alloc(64);
  h.write('UBI#');
  h[4] = 1;
  h.writeUInt32BE(2048, 16);
  h.writeUInt32BE(4096, 20);
  h.writeUInt32BE((crc32(h.subarray(0, 60)) ^ 0xffffffff) >>> 0, 60);
  return h;
}

function devicetree() {
  const namen = Buffer.from('model\0reg\0#address-cells\0#size-cells\0');
  const u32 = (...w) => {
    const b = Buffer.alloc(w.length * 4);
    w.forEach((x, i) => b.writeUInt32BE(x, i * 4));
    return b;
  };
  const eigenschaft = (name, wert) =>
    Buffer.concat([u32(3, wert.length, namen.indexOf(`${name}\0`)), wert, Buffer.alloc((4 - (wert.length % 4)) % 4)]);
  const struktur = Buffer.concat([
    u32(1), Buffer.alloc(4),
    eigenschaft('model', Buffer.from('Test TV Board\0')),
    eigenschaft('#address-cells', u32(1)),
    eigenschaft('#size-cells', u32(1)),
    u32(1), Buffer.from('memory@0\0\0\0\0'),
    eigenschaft('reg', u32(0, 256 * 1024 * 1024)),
    u32(2), u32(2), u32(9),
  ]);
  const ab = 56;
  const kopf = u32(0xd00dfeed, ab + struktur.length + namen.length, ab, ab + struktur.length, 40, 17, 16, 0, namen.length, struktur.length);
  return Buffer.concat([kopf, Buffer.alloc(ab - kopf.length), struktur, namen]);
}

async function analysiere(t, inhalt, optionen) {
  const datei = join(tempordner(t), 'fw.bin');
  writeFileSync(datei, inhalt);
  return analysiereFirmware(datei, k, optionen);
}
const formate = (r) => r.funde.map((f) => f.format);

test('U-Boot-Image: Kopf und Daten per CRC belegt', async (t) => {
  const r = await analysiere(t, uimage());
  assert.deepEqual(formate(r), ['uimage']);
  assert.equal(r.funde[0].felder.datensumme, 'stimmt');
  assert.equal(r.bereiche.architektur.stand, 'pruefsumme');
  assert.equal(r.klasse.id, 'L2');
});

test('U-Boot-Image: falsche Kopfsumme ist kein Fund, falsche Datensumme wird gemeldet', async (t) => {
  const kopf = uimage();
  kopf[40] ^= 1;
  assert.deepEqual(formate(await analysiere(t, kopf)), []);
  const daten = uimage();
  daten[65] ^= 1;
  assert.equal((await analysiere(t, daten)).funde[0].felder.datensumme, 'falsch');
});

test('UBI: Blöcke zusammengefasst, Abstand berechnet', async (t) => {
  const block = Buffer.alloc(128 * 1024, 0xff);
  ubi().copy(block);
  const r = await analysiere(t, Buffer.concat([block, block, block]));
  assert.equal(r.funde.length, 1);
  assert.equal(r.funde[0].wiederholungen, 3);
  assert.equal(r.funde[0].abstand, 128 * 1024);
  const kaputt = ubi();
  kaputt[30] ^= 1;
  assert.deepEqual(formate(await analysiere(t, kaputt)), []);
});

test('SquashFS: Felder müssen zusammenpassen', async (t) => {
  const h = Buffer.alloc(4096);
  h.write('hsqs');
  h.writeUInt32LE(9, 4);
  h.writeUInt32LE(131072, 12);
  h.writeUInt16LE(4, 20);
  h.writeUInt16LE(17, 22);
  h.writeUInt16LE(4, 28);
  h.writeBigUInt64LE(4096n, 40);
  h.writeBigUInt64LE(1000n, 64);
  assert.deepEqual(formate(await analysiere(t, h)), ['squashfs']);
  h.writeUInt16LE(16, 22);
  assert.deepEqual(formate(await analysiere(t, h)), []);
});

test('Devicetree liefert Modell und RAM', async (t) => {
  const r = await analysiere(t, devicetree());
  assert.equal(r.funde[0].felder.modell, 'Test TV Board');
  assert.equal(r.funde[0].felder.ram, 256 * 1024 * 1024);
  assert.match(r.bereiche.ram.befunde[0].text, /256 MiB/);
});

test('CramFS und Android-Boot-Image', async (t) => {
  const c = Buffer.alloc(512);
  c.writeUInt32LE(0x28cd3d45, 0);
  c.writeUInt32LE(512, 4);
  c.write('Compressed ROMFS', 16);
  assert.deepEqual(formate(await analysiere(t, c)), ['cramfs']);
  const a = Buffer.alloc(8192);
  a.write('ANDROID!');
  a.writeUInt32LE(4096, 8);
  a.writeUInt32LE(2048, 36);
  const r = await analysiere(t, a);
  assert.deepEqual(formate(r), ['androidboot']);
  assert.equal(r.klasse.id, 'L4');
});

test('Upgradeskript: Partitionen und geprüfter Fuß, aber keine Signatur', async (t) => {
  const kopf = Buffer.alloc(0x4000, 0xff);
  kopf.write('setenv a b\nmmc create recovery 0x1000000\nmmc create system 0x4000000\nfilepartload 20200000 u.bin 4000 1000\nmmc write.p 20200000 system 1000 1\n% <- end\n');
  const fuss = Buffer.alloc(32);
  fuss.write('12345678');
  fuss.writeUInt32LE(crc32(kopf), 8);
  kopf.copy(fuss, 16, 0, 16);
  const r = await analysiere(t, Buffer.concat([kopf, Buffer.alloc(4096), fuss]));
  assert.equal(r.funde[0].format, 'upgradeskript');
  assert.equal(r.funde[0].guete, 'pruefsumme');
  assert.deepEqual(r.funde[0].felder.partitionen, ['recovery', 'system']);
  assert.ok(r.bereiche.signatur.befunde.some((b) => /keine Signatur/.test(b.text)));
  assert.equal(r.bereiche.wiederherstellung.stand, 'hinweis');
});

test('MediaTek-Paket nur an den belegten Positionen', async (t) => {
  const p = Buffer.alloc(0x300);
  p.write('PHIL#DH@FiRm', 0x80);
  p.write('TESTPRODUKT', 0x80 + 80);
  assert.equal((await analysiere(t, p)).funde[0].felder.produkt, 'TESTPRODUKT');
  assert.deepEqual(formate(await analysiere(t, Buffer.concat([Buffer.alloc(16), p]))), []);
});

test('Klassen: RTOS, Linux, Linux mit Netz, unbekannt', async (t) => {
  for (const [text, id] of [
    ['.... eCos 3.0 ....', 'L1'],
    ['Linux version 2.6.35 ', 'L2'],
    ['Linux version 3.10.40 cfg80211 ', 'L3'],
    ['nichts erkennbares hier', 'U'],
  ]) assert.equal((await analysiere(t, text.padEnd(400, '.'))).klasse.id, id, text);
});

test('Zufallsdaten: kein Format, keine Klasse, alle Bereiche bleiben ehrlich', async (t) => {
  const r = await analysiere(t, randomBytes(6 * 1024 * 1024));
  assert.deepEqual(r.funde, []);
  assert.equal(r.klasse.id, 'U');
  for (const [id, b] of Object.entries(r.bereiche)) {
    if (id !== 'signatur') assert.equal(b.stand, 'nicht erkennbar', id);
  }
});

test('abgeschnittene und verfälschte Köpfe bringen den Analysator nicht zum Absturz', async (t) => {
  const teile = [uimage(), ubi(), devicetree(), Buffer.from('hsqs'), Buffer.from('ANDROID!'), Buffer.from('453dcd28', 'hex')];
  let x = 3;
  const alle = [];
  for (let i = 0; i < 3000; i += 1) {
    const b = Buffer.from(teile[i % teile.length]);
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    if (b.length > 4) b[4 + (x % (b.length - 4))] = x >>> 24;
    alle.push(b.subarray(0, 4 + ((x >>> 4) % (b.length - 3))));
  }
  assert.ok((await analysiere(t, Buffer.concat(alle))).datei.bytes > 0);
  assert.equal((await analysiere(t, Buffer.alloc(0))).klasse.id, 'U');
});

test('Analysator verändert die Datei nicht und enthält keine Schreibfunktion', async (t) => {
  const datei = join(tempordner(t), 'fw.bin');
  writeFileSync(datei, uimage());
  const vorher = [sha(readFileSync(datei)), statSync(datei).mtimeMs];
  await analysiereFirmware(datei, k);
  assert.deepEqual([sha(readFileSync(datei)), statSync(datei).mtimeMs], vorher);
  for (const ordner of ['src/firmware', 'formate']) {
    for (const f of readdirSync(join(WURZEL, ordner))) {
      assert.doesNotMatch(quelle(`${ordner}/${f}`), /writeFile|writeSync|appendFile|rmSync|unlink|rename|truncate|child_process|inflate|decipher/i, f);
    }
  }
});

test('neues Firmwareformat ohne Kernänderung', async (t) => {
  const ordner = join(tempordner(t), 'formate');
  schreibe(join(ordner, 'neu.js'), "export default { id: 'neu', name: 'Neu', quelle: 'test', magie: [Buffer.from('NEU!')], pruefe: () => ({ guete: 'struktur' }) };");
  assert.deepEqual(formate(await analysiere(t, 'xxNEU!xx', { ordner })), ['neu']);
});

const ECHT = join(WURZEL, '.toolchain', 'testfirmware');
let echteDateien = [];
try {
  echteDateien = readdirSync(ECHT);
} catch {
  // Nicht geladen: der Test wird als übersprungen gemeldet.
}
test('echte fremde Firmware: unabhängig nachrechenbare Ergebnisse', { skip: echteDateien.length === 3 ? false : 'Testfirmware fehlt' }, async () => {
  const lade = (teil) => analysiereFirmware(join(ECHT, echteDateien.find((f) => f.includes(teil))), k);
  const sys = await lade('sysupgrade');
  assert.equal(sys.funde[0].felder.datensumme, 'stimmt');
  assert.equal(sys.funde[1].ab, 64 + sys.funde[0].felder.laenge, 'SquashFS beginnt direkt hinter dem Kernel');
  const root = await lade('rootfs0');
  assert.equal(root.funde[0].wiederholungen * root.funde[0].abstand, root.datei.bytes, 'Blöcke ergeben die Dateigröße');
  assert.equal((await lade('kernel1')).bereiche.architektur.befunde[0].text, 'MIPS');
});

// ---- Assistent

test('nur erprobte Plattformen zählen als unterstützt', () => {
  const stufen = Object.fromEntries(matrix(k).map((p) => [p.id, p.stufe]));
  assert.equal(stufen.androidtv, 'installierbar-test');
  assert.equal(stufen.webos, 'prototyp');
  for (const id of ['tizen', 'firetv', 'roku', 'vidaa', 'titanos', 'legacy', 'linux-tv', 'proprietaer']) assert.equal(stufen[id], 'keine', id);
});

test('Assistent beantwortet die sechs Fragen für jede Plattform', () => {
  for (const plattform of [null, ...k.adapter.keys()]) {
    const d = stelleDar(k, { marke: 'X', modell: 'Y', plattform });
    assert.ok(d.geraet.name);
    assert.ok(d.identifikation.begruendung.length);
    assert.ok(d.unterstuetzung.text);
    assert.equal(d.freigegeben, false);
    for (const w of d.wege) {
      for (const key of ['technisch', 'aendert', 'bleibt', 'risiken', 'rueckweg', 'freigabe']) assert.ok(w[key], `${plattform}: ${key}`);
      assert.ok(w.startbildschirm.text);
    }
  }
});

test('Zuverlässigkeit der Identifikation', () => {
  const stufe = (katalog, b) => stelleDar(katalog, b).identifikation.stufe;
  assert.equal(stufe(k, {}), 'keine');
  assert.equal(stufe(k, { marke: 'X', modell: 'Y' }), 'gering');
  assert.equal(stufe(k, { marke: 'ORION', modell: 'CLB32B700', quelle: 'Bildschirmkennung (EDID)' }), 'mittel');
  assert.equal(stufe(k, { marke: 'HKC', modell: 'HKC-TV', quelle: 'Bildschirmkennung (EDID)' }), 'gering');
  assert.equal(stufe(fertig(), exakt()), 'mittel');
  assert.equal(stufe(fertig(), { ...exakt(), quelle: 'Debug-Verbindung' }), 'hoch');
});

test('kein Firmwareweg behauptet einen Rückweg', () => {
  for (const w of stelleDar(k, { plattform: 'legacy' }).wege.filter((x) => x.methode)) {
    assert.match(w.rueckweg, /Keiner belegt/);
    assert.match(w.risiken, /Hoch/);
  }
});

test('Browserdaten werden auf bekannte Felder reduziert', () => {
  const b = saubereBeobachtung({ marke: 'A\nB', freigegeben: true, profil: {}, dienste: [1, 'edid'], hinweise: [null, { plattform: 'x', y: 1 }] });
  assert.deepEqual(b, { marke: 'A B', dienste: ['edid'], hinweise: [{ plattform: 'x' }] });
});

async function assistent(t) {
  const gerufen = [];
  const installation = {
    plane: async (a) => ({ erlaubt: true, aktion: a.aktion, plattform: a.plattform, ziel: a.ziel, app: 'test.app', sperren: [], schritte: [], grenzen: [] }),
    fuehrePlanAus: async ({ bestaetige }) => {
      const ok = await bestaetige('ENTFERNEN androidtv emu test.app');
      if (ok) gerufen.push('geschrieben');
      return { status: ok ? 'ENTFERNT' : 'ABGEBROCHEN', grund: '' };
    },
  };
  const s = erstelleServer({ katalog: k, installation, suche: async () => ({ funde: [], warnungen: [] }) });
  await s.starte();
  t.after(() => { s.server.closeAllConnections(); s.server.close(); });
  const port = s.server.address().port;
  // fetch erlaubt keinen eigenen Host-Kopf, daher node:http.
  const rufe = (pfad, { daten, kopf = {}, token = s.token } = {}) => new Promise((ok, fehler) => {
    const r = request({
      host: '127.0.0.1', port, path: pfad, method: daten ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', 'x-tvs-token': token, ...kopf },
    }, (res) => {
      let text = '';
      res.on('data', (d) => { text += d; });
      res.on('end', () => ok({ code: res.statusCode, text, kopf: res.headers }));
    });
    r.on('error', fehler);
    r.end(daten === undefined ? undefined : JSON.stringify(daten));
  });
  return { rufe, gerufen, s };
}

test('Assistent: nur Loopback, Token, eigener Host und eigene Herkunft', async (t) => {
  const { rufe, s } = await assistent(t);
  assert.equal(s.server.address().address, '127.0.0.1');
  assert.equal((await rufe('/api/plattformen')).code, 200);
  assert.equal((await rufe('/api/plattformen', { token: '' })).code, 401);
  assert.equal((await rufe('/api/plattformen', { token: 'x'.repeat(48) })).code, 401);
  assert.equal((await rufe('/api/plattformen', { kopf: { host: 'evil.example' } })).code, 403);
  assert.equal((await rufe('/api/plattformen', { kopf: { origin: 'https://evil.example' } })).code, 403);
});

test('Assistent: statische Seite ohne Token, aber ohne Geheimnis und mit CSP', async (t) => {
  const { rufe, s } = await assistent(t);
  const r = await rufe('/', { token: '' });
  assert.equal(r.code, 200);
  assert.ok(!r.text.includes(s.token));
  assert.match(r.kopf['content-security-policy'], /default-src 'none'/);
  for (const pfad of ['/../package.json', '/%2e%2e/package.json', '/constructor', '/.schluessel/test.pass']) {
    assert.equal((await rufe(pfad)).code, 404, pfad);
  }
});

test('Assistent: Firmwarepfade nur lokal und absolut', async (t) => {
  const { rufe } = await assistent(t);
  for (const pfad of ['relativ.bin', '\\\\angreifer\\freigabe\\x.bin', '//angreifer/x.bin', '\\\\?\\UNC\\h\\x', 7]) {
    assert.equal((await rufe('/api/firmware', { daten: { pfad } })).code, 400, String(pfad));
  }
});

test('Assistent: Plan gilt einmal, falsche Bestätigung schreibt nicht', async (t) => {
  const { rufe, gerufen } = await assistent(t);
  const plane = async () => JSON.parse((await rufe('/api/plan', { daten: { plattform: 'androidtv', ziel: 'emu', aktion: 'entfernen' } })).text);
  const a = await plane();
  assert.match((await rufe('/api/ausfuehren', { daten: { id: a.id, bestaetigung: 'ja' } })).text, /ABGEBROCHEN/);
  assert.equal((await rufe('/api/ausfuehren', { daten: { id: a.id, bestaetigung: a.bestaetigung } })).code, 404);
  assert.deepEqual(gerufen, []);
  const b = await plane();
  assert.match((await rufe('/api/ausfuehren', { daten: { id: b.id, bestaetigung: b.bestaetigung } })).text, /ENTFERNT/);
  assert.deepEqual(gerufen, ['geschrieben']);
});

test('Assistent fügt keine Daten als HTML ein', () => {
  assert.doesNotMatch(quelle('assistent/app.js'), /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/);
});

// ---- Schlüsseltrennung

test('Programmpaket enthält kein privates Schlüsselmaterial', () => {
  const { eintraege } = sammle();
  assert.deepEqual(pruefeInhalt(eintraege), []);
  for (const e of eintraege) assert.doesNotMatch(e.name, /^(\.schluessel|\.toolchain|sicherung|test|werkzeuge|docs)\//);
});

test('Geheimnissuche findet Namen, PEM und rohes Material', () => {
  const geheim = randomBytes(48);
  const pem = ['-----BEGIN', 'RSA', 'PRIVATE KEY-----\nAAAA'].join(' ');
  const faelle = [
    { name: 'x/test.p12', daten: Buffer.from('a') },
    { name: '.schluessel/a', daten: Buffer.from('a') },
    { name: 'a.txt', daten: Buffer.from(pem) },
    { name: 'b.bin', daten: Buffer.concat([Buffer.from('vor'), geheim, Buffer.from('nach')]) },
  ];
  for (const f of faelle) assert.ok(pruefeInhalt([f], [geheim]).length, f.name);
});
