// 0.8.0 Phase 4: Speicherrahmen der Abnahme, Einordnung von Diagnosehypothesen, Watchdog-Pulsfrist.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { WURZEL } from '../src/kern/katalog.js';
import { Lauf, pruefeSpeicherrahmen } from '../werkzeuge/os-abnahme.mjs';
import { leseRahmen, pruefeRahmen } from '../werkzeuge/speicherrahmen.mjs';
import { baubefehl } from '../werkzeuge/bau.mjs';

test('Speicherrahmen: Lauf bricht vor einer neuen Schreibschicht ab, wenn die Reserve fehlt', () => {
  const r = leseRahmen(join(WURZEL, 'os', 'bauhost', 'speicherrahmen.conf'), {});
  assert.equal(r.rahmen, 115e9);
  assert.equal(r.reserve, 2e9);
  assert.equal(pruefeSpeicherrahmen(53.45e9), 53.45e9);
  assert.equal(pruefeSpeicherrahmen(112.9e9), 112.9e9);
  assert.throws(() => pruefeSpeicherrahmen(113.1e9), /Speicherrahmen: vhdx 113\.10 GB/);
  assert.equal(pruefeSpeicherrahmen(null), null);
  assert.throws(() => pruefeRahmen(r, { groesse: 60e9, frei: 40e9 }), /nur 40\.0 GB frei/);
  assert.doesNotThrow(() => pruefeRahmen(r, { groesse: 60e9, frei: 250e9 }));
});

test('Speicherrahmen: Umgebung darf den Rahmen nur enger machen', () => {
  const datei = join(WURZEL, 'os', 'bauhost', 'speicherrahmen.conf');
  assert.equal(leseRahmen(datei, { TVS_RAHMEN_GB: '200' }).rahmen, 115e9);
  assert.equal(leseRahmen(datei, { TVS_RAHMEN_GB: '70' }).rahmen, 70e9);
  assert.throws(() => leseRahmen(datei, { TVS_RAHMEN_GB: 'abc' }), /ungültig/);
});

test('Bauwächter: eigene Prozessgruppe, keine Sonderzeichen in Pfaden', () => {
  const b = baubefehl({ arch: 'aarch64', ausgabe: '/opt/tvsmart/vollbau-0.8/arm-1', pruefbau: true, medien: '/opt/x/medien', skript: '/mnt/f/p/bauen.sh' });
  assert.deepEqual(b.slice(0, 3), ['setsid', '--wait', 'sh']);
  assert.match(b[4], /^echo "TVS-BAU-PGID \$\$"; exec env TVS_ARCH=aarch64 TVS_PRUEFBAU=1 TVS_MEDIEN_QUELLE=\/opt\/x\/medien sh \/mnt\/f\/p\/bauen.sh \/opt\/tvsmart\/vollbau-0.8\/arm-1$/);
  assert.throws(() => baubefehl({ arch: 'x86_64', ausgabe: '/opt/a;rm -rf /', skript: '/s.sh' }), /unzulässiges Zeichen/);
  // Version steuert den Zielordner von bauen.sh (0.9.0 darf die abgenommenen 0.8.0-Abbilder nicht überschreiben)
  assert.match(baubefehl({ arch: 'aarch64', ausgabe: '/opt/b', skript: '/s.sh', version: '0.9.0' })[4], /exec env TVS_ARCH=aarch64 TVS_VERSION=0\.9\.0 sh/);
  assert.throws(() => baubefehl({ arch: 'aarch64', ausgabe: '/opt/b', skript: '/s.sh', version: '0.9;x' }), /unzulässige Version/);
});

test('Hypothese zählt weder als PASS noch als FAIL', () => {
  const l = { pruefungen: [] };
  const log = console.log;
  console.log = () => {};
  try {
    Lauf.prototype.hypothese.call(l, 'H1 Beispiel', false, 'Detail');
    Lauf.prototype.hypothese.call(l, 'H9 Beispiel', true);
  } finally { console.log = log; }
  assert.equal(l.pruefungen.length, 0);
  assert.deepEqual(l.hypothesen.map((h) => h.ergebnis), ['nicht_bestaetigt', 'bestaetigt']);
});

test('H1 trennt Produktprüfung und Hypothese', () => {
  const q = readFileSync(join(WURZEL, 'werkzeuge', 'os-abnahme-08.mjs'), 'utf8');
  assert.match(q, /lauf\.pruefe\('H1 synchrones Öffnen unter Last \(Vergleichsweg\)/);
  assert.match(q, /lauf\.hypothese\('H1 synchrones Öffnen blockiert/);
  assert.doesNotMatch(q, /Stillstand der Hauptschleife in medien_oeffnen nachgewiesen/);
});

test('Watchdog: gestartet erst mit Bereitmarke und erstem Puls, Frist unverändert', () => {
  const q = readFileSync(join(WURZEL, 'os', 'oberflaeche', 'dienste', 'wache.c'), 'utf8');
  assert.match(q, /int gestartet = ist_bereit && puls >= 0;/);
  assert.match(q, /if\(gestartet && !bereit_seit\) \{ bereit_seit = n; letzte_aenderung = n; \}/);
  assert.match(q, /else if\(gestartet && n - letzte_aenderung > puls_max_s\) grund = "eingefroren";/);
  assert.match(q, /wert\("wache\.puls_max_s", "10"\)/);
  // Die Startmessung pulst je gezeichnetem Bild; die Frist selbst bleibt im Profil bei 10 s.
  const a = readFileSync(join(WURZEL, 'os', 'oberflaeche', 'app', 'ansichten.c'), 'utf8');
  assert.match(a, /lv_refr_now\(NULL\);\s*werte\[n\+\+\][^\n]*\n[^\n]*\n[^\n]*\n\s*tvs_puls\(\);/);
  for (const p of ['tvsmart-qemu', 'tvsmart-qemu-aarch64']) {
    const profil = readFileSync(join(WURZEL, 'os', 'br2-external', 'board', p, 'rootfs-overlay', 'etc', 'tvs', 'profil.conf'), 'utf8');
    assert.match(profil, /^wache\.puls_max_s=10$/m, p);
  }
});
