// Programmtasten und die sichtbare Systemart.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { WURZEL, ladeKatalog } from '../src/kern/katalog.js';

const kern = vm.runInNewContext(`${readFileSync(join(WURZEL, 'runtime/kern.js'), 'utf8')};TVS_KERN`);

test('Programmtasten blättern und bleiben in der Liste', () => {
  const app = kern.erstelle({ apps: () => Array.from({ length: 20 }, (_, i) => ({ id: `a${i}`, titel: `A${i}` })) }, 'de');
  app.druecke('ok');
  app.druecke('rechts');
  const folge = ['seite_vor', 'seite_vor', 'seite_vor', 'seite_zurueck', 'seite_zurueck', 'seite_zurueck'].map((t) => {
    app.druecke(t);
    return app.zustand.fokus;
  });
  assert.deepEqual(folge, [10, 19, 19, 10, 1, 1]);
});

test('Systemart nennt in jeder Sprache die App und startet nichts', () => {
  for (const sprache of kern.sprachen) {
    let gestartet = 0;
    const app = kern.erstelle({ starte: () => { gestartet += 1; } }, sprache);
    for (const t of ['rechts', 'runter', 'ok', 'rechts', 'rechts']) app.druecke(t);
    const e = app.zustand.eintraege[app.zustand.fokus];
    assert.equal(e.titel, kern.texte[sprache].systemart);
    assert.ok(e.detail);
    app.druecke('ok');
    assert.equal(gestartet, 0);
    assert.equal(app.zustand.gross, false);
  }
});

test('webOS ordnet die Programmtasten zu', () => {
  const { tasten } = ladeKatalog().adapter.get('webos').runtime;
  assert.equal(kern.taste(tasten, 34), 'seite_vor');
  assert.equal(kern.taste(tasten, 33), 'seite_zurueck');
});
