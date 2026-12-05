// Die 22 Prüfungen aus 0.2.0, unter gleichem Namen auf die neue Architektur übertragen.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { dateiname, erstelleAuftrag } from '../src/auftrag.js';
import { analysiereDateien, findeKennungen } from '../src/erkennung/dateien.js';
import { ladeKatalog } from '../src/kern/katalog.js';
import { bewerte } from '../src/kern/kompatibilitaet.js';
import { TORE, pruefeGeraet, pruefeTransporte } from '../src/kern/schema.js';
import { cli, exakt, fertig, schreibe, tempordner } from './hilfen.js';

const k = ladeKatalog();
const alle = { usb: 'vorhanden', hdmi: 'vorhanden', lan: 'vorhanden', wlan: 'vorhanden' };
const orion = { marke: 'ORION', modell: 'CLB32B700' };
const status = (r) => Object.fromEntries(r.wege.map((w) => [w.transport, w.technisch]));

test('ORION ist erfasst, ungeprüft und gesperrt', () => {
  const r = bewerte(k, { marke: ' orion ', modell: 'clb 32-b700' });
  assert.equal(r.status, 'UNGEPRÜFT');
  assert.equal(r.freigegeben, false);
});

test('ähnliches Modell erbt nichts', () => {
  const r = bewerte(k, { marke: 'ORION', modell: 'CLB32B700S' });
  assert.equal(r.status, 'UNBEKANNT');
  assert.match(r.grund, /nicht übertragbar/);
  assert.equal(r.profil, null);
});

test('andere Marke mit gleichem Modell ist unbekannt', () => {
  assert.equal(bewerte(k, { marke: 'DYON', modell: 'CLB32B700' }).status, 'UNBEKANNT');
});

test('Freigabe nur bei exakt passendem Board', () => {
  assert.equal(bewerte(fertig(), { ...exakt(), board: 'tp.test123' }).freigegeben, true);
  for (const board of ['', undefined, 'TP.TEST124', '---']) {
    assert.equal(bewerte(fertig(), { ...exakt(), board }).freigegeben, false);
  }
});

test('jede einzelne offene Stufe sperrt', () => {
  for (const key of Object.keys(TORE)) {
    const f = fertig();
    f.testGeraet.tore[key].status = 'offen';
    assert.equal(bewerte(f, exakt()).freigegeben, false, key);
  }
});

test('gescheiterte Stufe gilt nur für ihr Board', () => {
  const f = fertig();
  f.testGeraet.tore.T2.status = 'gescheitert';
  assert.equal(bewerte(f, exakt()).status, 'NICHT GEEIGNET');
  assert.equal(bewerte(f, { ...exakt(), board: 'TP.ANDERS9' }).status, 'UNGEPRÜFT');
});

test('T2, T3 und T5 verlangen einen Gerätetest', () => {
  const f = fertig();
  f.testGeraet.quellen.t.art = 'datenblatt';
  const fehler = pruefeGeraet(f.testGeraet, f).filter((x) => /^T\d.*Gerätetest/.test(x));
  assert.equal(fehler.length, 3);
});

test('Suchauszug und fehlender Beleg entscheiden kein Tor', () => {
  const a = fertig();
  a.testGeraet.quellen.t.art = 'suchauszug';
  assert.ok(pruefeGeraet(a.testGeraet, a).some((x) => x.includes('T1 ohne')));
  const b = fertig();
  b.testGeraet.tore.T4.belege = [];
  assert.ok(pruefeGeraet(b.testGeraet, b).some((x) => x.includes('T4 ohne')));
});

test('T1 verlangt ein Board', () => {
  const f = fertig();
  f.testGeraet.board = null;
  assert.ok(pruefeGeraet(f.testGeraet, f).some((x) => x.includes('Mainboard')));
});

test('kaputte Datenbank wird abgewiesen', (t) => {
  for (const g of [null, {}, [], 7, { schema: 2, id: 'x', marke: 'A', modell: 'B' }]) assert.ok(pruefeGeraet(g, k).length);
  const dir = tempordner(t);
  schreibe(join(dir, 'transporte.json'), [...k.transporte.values()]);
  const { geraete: [g] } = k;
  const kopie = { ...g, plattform: undefined };
  schreibe(join(dir, 'geraete', 'a.json'), kopie);
  schreibe(join(dir, 'geraete', 'b.json'), { ...kopie, id: 'zweite' });
  const doppelt = ladeKatalog({ daten: dir });
  assert.equal(doppelt.geraete.length, 0);
  assert.equal(doppelt.fehler.length, 2);
});

test('Kennungen in ASCII und UTF-16, auch versetzt', () => {
  const werte = (b) => findeKennungen(b, k).kennungen.map((x) => x.wert);
  assert.deepEqual(werte(Buffer.from('\0\0TP.MS3463S.PB801\0')), ['TP.MS3463S.PB801']);
  assert.ok(werte(Buffer.from(' 17MB82S ', 'utf16le')).includes('17MB82S'));
  assert.ok(werte(Buffer.concat([Buffer.from([1]), Buffer.from(' 17MB95 ', 'utf16le')])).includes('17MB95'));
});

test('Export: keine Geheimnisse, Verknüpfungen nicht verfolgt, nichts verändert', (t) => {
  const dir = tempordner(t);
  const exportDir = join(dir, 'export');
  const fremd = join(dir, 'fremd');
  mkdirSync(exportDir);
  mkdirSync(fremd);
  writeFileSync(join(fremd, 'fremd.bin'), '17MB211');
  writeFileSync(join(exportDir, 'clone.bin'), 'wifi=GEHEIM123 TP.MS3463S.PB801 ');
  symlinkSync(fremd, join(exportDir, 'link'), 'junction');

  const r = analysiereDateien(exportDir, k);
  assert.deepEqual(r.dateien.map((d) => d.name), ['clone.bin']);
  assert.equal(r.ausgelassen.length, 1);
  assert.ok(!JSON.stringify(r).includes('GEHEIM123'));
  assert.equal(readFileSync(join(exportDir, 'clone.bin'), 'utf8'), 'wifi=GEHEIM123 TP.MS3463S.PB801 ');
});

test('Auftrag und Dateiname sind gegen fremde Eingaben geschützt', () => {
  const beobachtung = { marke: '../../X', modell: 'A\n# FREIGEGEBEN <b>' };
  const text = erstelleAuftrag({ beobachtung, ergebnis: bewerte(k, beobachtung) });
  assert.doesNotMatch(text, /^# FREIGEGEBEN/m);
  assert.match(text, /\*\*gesperrt\*\*/);
  assert.match(dateiname(beobachtung), /^[A-Z0-9-]+[\dTZ-]+\.md$/);
});

test('kompletter Programmlauf', (t) => {
  const dir = tempordner(t);
  const exportDir = join(dir, 'Export mit Leerzeichen ä');
  const ausgabe = join(dir, 'aus');
  schreibe(join(exportDir, 'clone.bin'), ' TP.MS3463S.PB801 ');

  const r = cli([], {
    input: ['ORION', 'CLB32B700', '', '', '1', '2', `"${exportDir}"`, '3', '0', ''].join('\n'),
    env: { TV_SMARTTV_AUSGABE: ausgabe },
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /UNGEPRÜFT/);
  assert.match(r.stdout, /Installation nicht möglich/);
  assert.match(readFileSync(join(ausgabe, readdirSync(ausgabe)[0]), 'utf8'), /TP\.MS3463S\.PB801/);
});

test('ORION: kein belegter Weg, fehlende Datenblattangabe heißt nicht "fehlt"', () => {
  const r = bewerte(k, orion);
  assert.deepEqual(status(r), { usb: 'UNGEKLÄRT', hdmi: 'NICHT VORGESEHEN', lan: 'UNGEKLÄRT', wlan: 'UNGEKLÄRT' });
  assert.equal(r.wege.find((w) => w.transport === 'lan').anschluss.status, 'unbekannt');
  assert.equal(r.plattform.herkunft, 'suchauszug');
});

test('jede Plattform bewertet alle vier Wege, HDMI installiert nirgends', () => {
  for (const plattform of [null, ...k.adapter.keys()]) {
    const r = bewerte(k, { plattform, anschluesse: alle });
    assert.deepEqual([...new Set(r.wege.map((w) => w.transport))], Object.keys(alle));
    assert.equal(status(r).hdmi, 'NICHT VORGESEHEN', String(plattform));
  }
});

test('dokumentierte Wege je Plattform', () => {
  const belegt = (plattform) =>
    [...new Set(bewerte(k, { plattform, anschluesse: alle }).wege.filter((w) => w.technisch === 'DOKUMENTIERT').map((w) => w.transport))];
  assert.deepEqual(belegt('tizen'), ['lan', 'wlan']);
  assert.deepEqual(belegt('webos'), ['lan', 'wlan']);
  assert.deepEqual(belegt('androidtv'), ['usb', 'lan', 'wlan']);
  for (const p of [null, 'legacy', 'linux-tv', 'proprietaer', 'vidaa', 'roku']) assert.deepEqual(belegt(p), []);
});

test('jeder dokumentierte Weg nennt eine vorhandene Quelle', () => {
  for (const plattform of k.adapter.keys()) {
    for (const w of bewerte(k, { plattform, anschluesse: alle }).wege) {
      if (w.technisch !== 'DOKUMENTIERT') continue;
      assert.ok(w.quellen.length, `${plattform}/${w.transport}`);
      for (const q of w.quellen) assert.match(q, /^https:\/\//);
    }
  }
});

test('fehlender und unbekannter Anschluss werden nicht als nutzbar gemeldet', () => {
  const r = status(bewerte(k, { plattform: 'tizen', anschluesse: { lan: 'fehlt' } }));
  assert.equal(r.lan, 'KEIN ANSCHLUSS');
  assert.equal(r.wlan, 'ANSCHLUSS PRÜFEN');
});

test('eigene Angabe geht vor und bleibt erkennbar', () => {
  const r = bewerte(k, { ...orion, plattform: 'androidtv', anschluesse: { lan: 'vorhanden' } });
  assert.equal(r.plattform.herkunft, 'eigene Angabe');
  assert.equal(r.wege.find((w) => w.transport === 'lan').anschluss.herkunft, 'eigene Angabe');
});

test('dokumentierter Weg hebt die Sperre nicht auf', () => {
  const beobachtung = { ...orion, plattform: 'androidtv', anschluesse: alle };
  const ergebnis = bewerte(k, beobachtung);
  assert.equal(ergebnis.freigegeben, false);
  const text = erstelleAuftrag({ beobachtung, ergebnis });
  assert.match(text, /WLAN: \*\*DOKUMENTIERT\*\*/);
  assert.match(text, /Installation: \*\*gesperrt\*\*/);
});

test('Datenbank weist erfundene Wege, Plattformen und unbelegte Anschlüsse ab', () => {
  const faelle = [
    (g) => { g.plattform.id = 'zauberei'; },
    (g) => { delete g.plattform.quelle; },
    (g) => { g.anschluesse.scart = { status: 'unbekannt' }; },
    (g) => { g.anschluesse.lan = { status: 'fehlt' }; },
    (g) => { g.anschluesse.lan = { status: 'vielleicht' }; },
  ];
  for (const aendere of faelle) {
    const g = structuredClone(k.geraete.find((x) => x.id === 'orion-clb32b700'));
    aendere(g);
    assert.ok(pruefeGeraet(g, k).length, String(aendere));
  }
  assert.ok(pruefeTransporte([{ id: 'magie', name: 'Magie', grund: 'x', standard: 'dokumentiert' }]).length);
});
