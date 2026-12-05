// Quelltest: Buildroot ruft die Post-Build- und Post-Image-Skripte direkt auf. Sie brauchen deshalb in Git den Modus
// 100755. Auf /mnt/f (drvfs) gilt jede Datei als ausführbar, darum fiel das erst im sauberen Bau aus dem Git-Export
// auf (R1 S3 Lauf 1, 2026-11-28: nach-genimage.sh mit 100644, Error 126).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { WURZEL } from '../src/kern/katalog.js';

const EXT = join(WURZEL, 'os', 'br2-external');

function direktAufgerufeneSkripte() {
  const skripte = new Set();
  for (const d of readdirSync(join(EXT, 'configs')).filter((n) => n.endsWith('_defconfig'))) {
    const cfg = readFileSync(join(EXT, 'configs', d), 'utf8');
    for (const m of cfg.matchAll(/^BR2_ROOTFS_POST_(?:BUILD|IMAGE|FAKEROOT)_SCRIPT="([^"]*)"/gm))
      for (const teil of m[1].split(/\s+/).filter(Boolean))
        if (teil.startsWith('$(BR2_EXTERNAL_TVSMART_PATH)/'))
          skripte.add('os/br2-external/' + teil.slice('$(BR2_EXTERNAL_TVSMART_PATH)/'.length));
  }
  return [...skripte].sort();
}

test('Baubericht installation.werte enthält keinen Bauordnerpfad (R1 S3 Lauf 2)', () => {
  const sh = readFileSync(join(WURZEL, 'os', 'bauhost', 'installation-medium.sh'), 'utf8');
  const zeilen = sh.split('\n').filter((z) => /^\s*echo "installation /.test(z));
  assert.equal(zeilen.length, 1, 'genau eine Ausgabezeile');
  assert.match(zeilen[0], /^echo "installation \$\(basename "\$AUS"\) /);
  const nach = readFileSync(join(EXT, 'board', 'tvsmart-qemu-aarch64', 'nach-genimage.sh'), 'utf8');
  assert.doesNotMatch(nach.replace(/^#.*$/gm, ''), /echo .*\$BINARIES_DIR/, 'nach-genimage.sh schreibt keine Pfade in den Bericht');
});

test('alle direkt aufgerufenen Buildroot-Skripte haben in Git den Modus 100755', () => {
  const skripte = direktAufgerufeneSkripte();
  assert.ok(skripte.length >= 5, `zu wenige Skripte gefunden: ${skripte.join(', ')}`);
  for (const s of skripte) {
    const zeile = execFileSync('git', ['ls-files', '-s', '--', s], { cwd: WURZEL, encoding: 'utf8' }).trim();
    assert.ok(zeile, `${s} ist nicht in Git`);
    assert.equal(zeile.split(/\s+/)[0], '100755', `${s} ohne Ausführrecht in Git`);
  }
});
