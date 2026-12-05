import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { matrix } from '../src/assistent/darstellung.js';
import { WURZEL, ladeKatalog } from '../src/kern/katalog.js';

test('Simulation sieht nirgends wie ein Geräteerfolg aus', () => {
  const p = matrix(ladeKatalog()).find((x) => x.id === 'androidtv');
  assert.match(p.text, /^Nur Simulation/);
  const gut = /if \(\[([^\]]+)\]\.includes\(wert\)\) return 'gut'/.exec(readFileSync(join(WURZEL, 'assistent', 'app.js'), 'utf8'))[1];
  assert.doesNotMatch(gut, /installierbar-test|SIMULIERT/);
});
