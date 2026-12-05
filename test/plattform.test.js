import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { WURZEL, ladeKatalog } from '../src/kern/katalog.js';
import { bewerte } from '../src/kern/kompatibilitaet.js';
import { pruefeAdapter, pruefeGeraet } from '../src/kern/schema.js';
import { cli, exakt, fertig, kopieDerDaten, schreibe } from './hilfen.js';

const k = ladeKatalog();
const json = (r) => {
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};

test('Kern nennt keine Marke, kein Testgerät und keine Plattform', () => {
  const namen = [
    ...k.hersteller.map((h) => h.name), ...k.adapter.keys(),
    'DYON', 'CLB32', 'MStar', 'MediaTek', 'Realtek', 'Android', 'Tizen', 'webOS', 'VIDAA',
  ];
  const src = join(WURZEL, 'src');
  for (const f of readdirSync(src, { recursive: true }).filter((x) => x.endsWith('.js'))) {
    let code = readFileSync(join(src, f), 'utf8');
    // Einzige Ausnahme: der Windows-Klassenname für USB-Debug-Geräte.
    code = code.replaceAll('AndroidUsbDeviceClass', '');
    for (const n of namen) assert.doesNotMatch(code, new RegExp(`(?<![\\p{L}])${n}(?![\\p{L}])`, 'iu'), `${f}: ${n}`);
  }
});

test('Kriterium 1 und 2: neuer Hersteller, neue Plattform und neuer Transport ohne Codeänderung', (t) => {
  const p = kopieDerDaten(t);
  const transporte = JSON.parse(readFileSync(join(p.daten, 'transporte.json'), 'utf8'));
  transporte.push({ id: 'bluetooth', name: 'Bluetooth', standard: 'ungeklaert', grund: 'Test' });
  schreibe(join(p.daten, 'transporte.json'), transporte);
  schreibe(join(p.plattformen, 'neuos', 'adapter.json'), {
    schema: 1, id: 'neuos', name: 'Neu OS',
    quellen: { d: { art: 'herstellerdoku', fundstelle: 'https://example.com/doku' } },
    methoden: [{ id: 'funk', name: 'Funk', modus: 'app', transporte: ['bluetooth'], beleg: 'dokumentiert', startbildschirm: 'bleibt', grund: 'Test', quellen: ['d'] }],
    runtime: { art: 'nativ' },
  });
  schreibe(join(p.daten, 'hersteller', 'neu.json'), { id: 'neu', name: '新星电视', aliase: ['Xinxing'] });
  schreibe(join(p.daten, 'geraete', 'neu.json'), {
    schema: 1, id: 'neu-x1', marke: '新星电视', modell: 'Х-100',
    quellen: { h: { art: 'handbuch', fundstelle: 'Handbuch' } },
    plattform: { id: 'neuos', quelle: 'h' },
    anschluesse: { bluetooth: { status: 'vorhanden', quelle: 'h' } },
    tore: Object.fromEntries(['T1', 'T2', 'T3', 'T4', 'T5'].map((x) => [x, { status: 'offen' }])),
  });

  const r = json(cli(['pruefen', '--marke', 'xinxing', '--modell', 'х 100', '--json'], {
    env: { TV_SMARTTV_PLATTFORMEN: p.plattformen, TV_SMARTTV_DATEN: p.daten },
  }));
  assert.equal(r.plattform.id, 'neuos');
  assert.equal(r.vorschlag.transport, 'bluetooth');
  assert.equal(r.freigegeben, false);
});

test('ein entfernter Adapter bricht die übrigen nicht', (t) => {
  const p = kopieDerDaten(t);
  schreibe(join(p.plattformen, 'tizen', 'adapter.json'), '{kaputt');
  const r = ladeKatalog(p);
  assert.ok(!r.adapter.has('tizen'));
  assert.ok(r.adapter.has('webos'));
  assert.equal(r.fehler.length, 1);
});

test('Kriterium 3: unbekannte Hersteller und beliebige Eingaben stürzen nicht ab', () => {
  for (const wert of ['', ' ', '🤖', '__proto__', 'constructor', 'toString', '../../etc', '\0\u001b[31m', '‮gpj.exe', 'ערוץ', 'تلفاز', '테레비', 'x'.repeat(20000), null, 42, {}]) {
    const r = bewerte(k, { marke: wert, modell: wert, board: wert, firmware: wert, plattform: wert, anschluesse: { lan: wert } });
    assert.equal(r.freigegeben, false);
    assert.equal(r.status, 'UNBEKANNT');
  }
  assert.equal(bewerte(k, null).status, 'UNBEKANNT');
  assert.equal(bewerte(k).status, 'UNBEKANNT');
});

test('unbekannter Hersteller über den Programmeinstieg', () => {
  for (const marke of ['Nie Gehört', '新星', '__proto__']) {
    assert.equal(json(cli(['pruefen', '--marke', marke, '--modell', 'Z9', '--json'])).status, 'UNBEKANNT');
  }
});

test('fehlerhafte Hardwareprofile werden abgewiesen', () => {
  const faelle = [
    { soc: { wert: '', quelle: 't' } }, { ram_mb: { wert: -1, quelle: 't' } }, { ram_mb: { wert: '512', quelle: 't' } },
    { netzwerk: { wert: 'ja', quelle: 't' } }, { magie: { wert: 1, quelle: 't' } }, { plattform: { wert: 'gibtsnicht', quelle: 't' } },
    { soc: { wert: 'X' } }, { soc: null }, [], 'kaputt',
  ];
  for (const hardware of faelle) {
    const f = fertig();
    assert.ok(pruefeGeraet({ ...f.testGeraet, hardware }, f).length, JSON.stringify(hardware));
  }
  for (const key of ['tore', 'merkmale', 'anschluesse', 'installationstests', 'plattform', 'quellen']) {
    for (const wert of [null, 5, 'x']) {
      const f = fertig();
      assert.doesNotThrow(() => pruefeGeraet({ ...f.testGeraet, [key]: wert }, f), `${key}=${wert}`);
    }
  }
});

test('defekte Dateien werden gemeldet, das Programm läuft weiter', (t) => {
  const p = kopieDerDaten(t);
  schreibe(join(p.daten, 'geraete', 'kaputt.json'), '{');
  schreibe(join(p.daten, 'geraete', 'null.json'), 'null');
  schreibe(join(p.plattformen, 'falsch', 'adapter.json'), { schema: 1, id: 'anders', name: 'X', methoden: [], runtime: { art: 'keine' } });
  const env = { TV_SMARTTV_PLATTFORMEN: p.plattformen, TV_SMARTTV_DATEN: p.daten };
  const r = cli(['pruefen', '--marke', 'ORION', '--modell', 'CLB32B700', '--json'], { env });
  assert.equal(json(r).status, 'UNGEPRÜFT');
  assert.match(r.stderr, /kaputt\.json/);
  assert.equal(cli(['validieren'], { env }).status, 1);
});

test('Modellvarianten: Plus, Zusatz und Firmwareversion sind verschieden', () => {
  const f = fertig();
  for (const modell of ['MODELL100+', 'MODELL100S', 'MODELL10']) {
    assert.equal(bewerte(f, { ...exakt(), modell }).freigegeben, false, modell);
  }
  // 11.0 hat dieselben Ziffern wie 1.10 und darf trotzdem nicht passen.
  for (const firmware of ['', '1.11', '11.0', '1.10a', '110']) {
    assert.equal(bewerte(f, { ...exakt(), firmware }).freigegeben, false, firmware);
  }
});

test('mehrere Varianten: ohne Angabe keine Auswahl, mit Angabe die richtige', () => {
  const f = fertig();
  f.geraete.push({ ...structuredClone(f.testGeraet), id: 'zweite', board: 'TP.ZWEI9' });
  assert.equal(bewerte(f, { marke: 'test', modell: 'MODELL100' }).profil, null);
  assert.equal(bewerte(f, { ...exakt(), board: 'TP.ZWEI9' }).profil.id, 'zweite');
  assert.equal(bewerte(f, exakt()).profil.id, 'test');
});

test('Familie liefert nur einen Hinweis', () => {
  const f = fertig();
  f.familien = [{ id: 'fam', name: 'Serie', hersteller: 'Test', modell_praefixe: ['MODELL2'], plattform: 'testos' }];
  const r = bewerte(f, { ...exakt(), modell: 'MODELL200' });
  assert.equal(r.erkennung.stufe, 'FAMILIE');
  assert.equal(r.plattform.herkunft, 'Familienhinweis');
  assert.equal(r.freigegeben, false);
});

test('Kriterium 4: jede fehlende Freigabebedingung sperrt einzeln', () => {
  const faelle = {
    'Installer fehlt': (f) => { delete f.testAdapter.methoden[0].installer; },
    'Wegtest fehlt': (f) => { f.testGeraet.installationstests = []; },
    'Wegtest gescheitert': (f) => { f.testGeraet.installationstests[0].status = 'gescheitert'; },
    'Plattform nur Suchauszug': (f) => {
      f.testGeraet.quellen.s = { art: 'suchauszug', fundstelle: 'x' };
      f.testGeraet.plattform.quelle = 's';
    },
    'Anschluss unbelegt': (f) => { delete f.testGeraet.anschluesse.lan; },
    'Weg nicht verifiziert': (f) => { f.testAdapter.methoden[0].beleg = 'nicht-verifiziert'; },
    'Firmware ohne Herstellerfreigabe': (f) => { f.testAdapter.methoden[0].modus = 'firmware'; },
    'Hardwareanforderung unbelegt': (f) => { f.testAdapter.methoden[0].anforderungen = { ram_mb: 512 }; },
  };
  for (const [name, aendere] of Object.entries(faelle)) {
    const f = fertig();
    aendere(f);
    assert.equal(bewerte(f, exakt()).freigegeben, false, name);
  }
});

test('eigene Angaben und Hinweise erzeugen nie eine Freigabe', () => {
  const ohne = fertig();
  delete ohne.testGeraet.plattform;
  delete ohne.testGeraet.anschluesse;
  const behauptet = { ...exakt(), plattform: 'testos', anschluesse: { lan: 'vorhanden' } };
  assert.equal(bewerte(ohne, behauptet).freigegeben, false);

  const widerspruch = bewerte(fertig(), { ...exakt(), hinweise: [{ plattform: 'tizen' }] });
  assert.equal(widerspruch.plattform.konflikt, true);
  assert.equal(widerspruch.freigegeben, false);
});

test('widersprüchliche Hinweise wählen keine Plattform', () => {
  const r = bewerte(k, { hinweise: [{ plattform: 'tizen' }, { plattform: 'webos' }] });
  assert.equal(r.plattform.id, null);
  assert.equal(r.plattform.konflikt, true);
});

test('Hardwareanforderungen werden verglichen', () => {
  for (const [ist, erwartet] of [[256, false], [512, true], [1024, true]]) {
    const f = fertig();
    f.testAdapter.methoden[0].anforderungen = { ram_mb: 512 };
    f.testGeraet.hardware = { ram_mb: { wert: ist, quelle: 't' } };
    assert.equal(bewerte(f, exakt()).freigegeben, erwartet, String(ist));
  }
});

test('Adapter: Suchauszug macht keinen dokumentierten Weg, Installer bleibt im Ordner', () => {
  const pruefe = (aendere, dateien = ['installation.js']) => {
    const f = fertig();
    aendere(f.testAdapter);
    return pruefeAdapter(f.testAdapter, { transporte: f.transporte, vorhandeneDateien: new Set(dateien) });
  };
  assert.deepEqual(pruefe(() => {}), []);
  assert.ok(pruefe((a) => { a.quellen.doku.art = 'suchauszug'; }).length);
  assert.ok(pruefe((a) => { a.methoden[0].installer = '../x.js'; }, ['../x.js']).length);
  assert.ok(pruefe(() => {}, []).length);
  assert.ok(pruefe((a) => { a.methoden[0].transporte = ['magie']; }).length);
});

test('Kriterium 5: ein Anschluss allein ist nie ein Weg', () => {
  const anschluesse = { usb: 'vorhanden', hdmi: 'vorhanden', lan: 'vorhanden', wlan: 'vorhanden' };
  const r = bewerte(k, { anschluesse });
  assert.equal(r.vorschlag, null);
  for (const w of r.wege) assert.notEqual(w.technisch, 'DOKUMENTIERT');
});

const ERWARTET = {
  androidtv: ['adb-app', 'nativ', 'bleibt'],
  tizen: ['entwicklermodus', 'web', 'bleibt'],
  webos: ['entwicklermodus', 'web', 'bleibt'],
  vidaa: [null, 'unbekannt'],
  roku: [null, 'nativ'],
  'linux-tv': [null, 'unbekannt'],
  proprietaer: [null, 'unbekannt'],
  legacy: [null, 'keine'],
};
for (const [plattform, [methode, runtime, start]] of Object.entries(ERWARTET)) {
  test(`Kriterium 6: Plattform ${plattform} über den Programmeinstieg`, () => {
    const r = json(cli(['pruefen', '--marke', 'Beliebig', '--modell', 'M1', '--plattform', plattform, '--json']));
    assert.equal(r.plattform.id, plattform);
    assert.equal(r.runtime.art, runtime);
    assert.equal(r.vorschlag?.methode ?? null, methode);
    if (start) assert.equal(r.vorschlag.startbildschirm, start);
    for (const w of r.wege) {
      // Seit 0.4: genau diese zwei Wege haben einen Installer. Test und Freigabe bleiben unverändert.
      const implementiert = ['androidtv/adb-app', 'androidtv/adb-app-usb'].includes(`${w.plattform}/${w.methode}`);
      assert.equal(w.implementierung, implementiert ? 'VORHANDEN' : 'NICHT IMPLEMENTIERT');
      assert.equal(w.test, 'NICHT GETESTET');
      assert.equal(w.freigabe, false);
    }
  });
}
