// Quelltest R1-S3-1 (2026-11-29): Das Abbild darf nicht von der Laenge des Bauordnerpfads abhaengen. fix-rpath
// (patchelf 0.13) ueberschreibt einen RPATH auf den Bauordner mit 'X' in dessen Laenge; betroffen waren aserver und
// libatopology aus alsa-lib (x86_64 und aarch64).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WURZEL } from '../src/kern/katalog.js';

const EXT = join(WURZEL, 'os', 'br2-external');
const lies = (...p) => readFileSync(join(...p), 'utf8');
const BRETTER = { tvsmart_qemu_x86_64_defconfig: 'tvsmart-qemu', tvsmart_qemu_aarch64_defconfig: 'tvsmart-qemu-aarch64' };

for (const [cfg, brett] of Object.entries(BRETTER)) {
  test(`${cfg}: libatopology abgeschaltet, aserver entfernt, Waechter gegen X-Pfadreste`, () => {
    const c = lies(EXT, 'configs', cfg);
    assert.match(c, /^BR2_PACKAGE_ALSA_LIB=y$/m);
    assert.match(c, /^# BR2_PACKAGE_ALSA_LIB_TOPOLOGY is not set$/m);
    const pb = lies(EXT, 'board', brett, 'post-build.sh').replace(/^\s*#.*$/gm, '');
    assert.match(pb, /rm -f "\$TARGET_DIR\/usr\/bin\/aserver"/);
    assert.match(pb, /grep -rlaE 'X\{32,\}' "\$TARGET_DIR"/);
    assert.match(pb, /X-Folge[^\n]*exit 1/, 'Waechter bricht den Bau ab');
  });
}

test('vergleiche.sh weist gleiche Pfadlaengen aus', () => {
  const v = lies(WURZEL, 'os', 'bauhost', 'vergleiche.sh');
  assert.match(v, /\$\{#A\}" -ne "\$\{#B\}"/);
  assert.match(v, /Unabhaengigkeit von der Pfadlaenge damit nicht geprueft/);
});
