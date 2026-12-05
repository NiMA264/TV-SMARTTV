import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { WURZEL, ladeKatalog } from '../src/kern/katalog.js';
import { baueRuntime } from '../src/runtime-bauen.js';
import { tempordner } from './hilfen.js';

const quelle = (f) => readFileSync(join(WURZEL, f), 'utf8');
const kern = vm.runInNewContext(`${quelle('runtime/kern.js')};TVS_KERN`);
const k = ladeKatalog();

test('Bedienung nur mit Pfeilen, OK und Zurück', () => {
  let ende = 0;
  const app = kern.erstelle({ beenden: () => { ende += 1; } }, 'de');
  app.druecke('links');
  assert.equal(app.zustand.fokus, 0);
  app.druecke('rechts');
  app.druecke('runter');
  assert.equal(app.zustand.fokus, 4);
  app.druecke('ok');
  assert.equal(app.zustand.seite, 'einstellungen');
  app.druecke('ok');
  assert.equal(app.zustand.sprache, 'en');
  app.druecke('zurueck');
  assert.equal(app.zustand.fokus, 4);
  app.druecke('zurueck');
  assert.equal(ende, 1);
});

test('runter erreicht eine kürzere letzte Zeile', () => {
  const app = kern.erstelle({}, 'de');
  app.druecke('rechts');
  app.druecke('rechts');
  app.druecke('runter');
  assert.equal(app.zustand.fokus, 4);
});

test('fehlende Funktionen werden nicht vorgetäuscht', () => {
  const app = kern.erstelle({}, 'de');
  app.druecke('ok');
  assert.match(app.zustand.meldung, /noch nicht verfügbar/);
  assert.equal(app.zustand.eintraege.length, 0);
});

test('Fehler einer Plattform legen die Oberfläche nicht lahm', () => {
  const app = kern.erstelle({ apps: () => { throw new Error('x'); }, beenden: () => { throw new Error('x'); } }, 'de');
  app.druecke('ok');
  assert.ok(app.zustand.meldung);
  app.druecke('zurueck');
  assert.doesNotThrow(() => app.druecke('zurueck'));
});

test('Zurück-Taste je Plattform', () => {
  const taste = (id, code) => kern.taste(k.adapter.get(id).runtime.tasten, code);
  assert.equal(taste('tizen', 10009), 'zurueck');
  assert.equal(taste('webos', 461), 'zurueck');
  assert.equal(taste('tizen', 461), '');
});

test('alle Runtime-Skripte laufen in einer echten ES3-Engine', { skip: process.platform !== 'win32' }, (t) => {
  const dir = tempordner(t);
  const dateien = ['runtime/kern.js', 'runtime/ansicht.js', 'plattformen/tizen/runtime.js', 'plattformen/webos/runtime.js'];
  dateien.forEach((f, i) => {
    const datei = join(dir, `s${i}.js`);
    // Nur die Syntax aller Dateien prüfen, den DOM-freien Kern zusätzlich ausführen.
    const code = i === 0
      ? `${quelle(f)}\nvar a = TVS_KERN.erstelle({}, 'de'); a.druecke('rechts'); a.druecke('ok'); a.druecke('zurueck'); WScript.Echo('OK' + a.zustand.fokus);`
      : `function nurSyntax() {\n${quelle(f)}\n}\nWScript.Echo('OK');`;
    writeFileSync(datei, code.replace(/[^\x00-\x7f]/g, '?'));
    const r = spawnSync('cscript.exe', ['//nologo', '//E:jscript', datei], { encoding: 'utf8', timeout: 20000 });
    assert.match(r.stdout, i === 0 ? /^OK1/ : /^OK/, `${f}: ${r.stdout}${r.stderr}`);
  });
});

test('Bau erzeugt eigenständige Dateien je Web-Plattform', (t) => {
  const dateien = baueRuntime(k, tempordner(t));
  assert.equal(dateien.length, 3);
  for (const f of dateien) assert.doesNotMatch(readFileSync(f, 'utf8'), /<script[^>]+src=|https?:\/\//);
});
