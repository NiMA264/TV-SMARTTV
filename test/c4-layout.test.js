// ODROID-C4: microSD-Aufbau und Speicheradressen der Startkette passen zueinander (statisch, ohne Hardware).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WURZEL } from '../src/kern/katalog.js';

const BSP = 'os/br2-external/board/tvsmart-odroid-c4';
const lies = (p) => readFileSync(join(WURZEL, BSP, p), 'utf8');
const env = lies('tvsmart.env');
const wert = (n) => Number(new RegExp(`^${n}=(0x[0-9a-f]+)$`, 'm').exec(env)[1]);
const MIB = 1024 * 1024;

test('Zaehlerkopien liegen hinter dem Bootloaderbereich und vor der ersten Partition', () => {
  const k1 = wert('tvs_sicher_adr') * 512, k2 = wert('tvs_sicher_adr2') * 512;
  assert.equal(k1, 3 * MIB);
  assert.equal(k2, 3.5 * MIB);
  const n = lies('nach-genimage.sh');
  assert.match(n, /bs=1024 seek=3072 /);
  assert.match(n, /bs=1024 seek=3584 /);
  assert.match(lies('genimage.cfg'), /partition steuerung \{[^}]*offset = 4M/);
  assert.match(lies('fip-einsetzen.sh'), /-le \$\(\(3 \* MIB\)\)/, 'Bootloader hoechstens bis 3 MiB');
  assert.ok(k2 + 1024 <= 4 * MIB);
});

test('Speicheradressen ueberschneiden sich nicht', () => {
  const its = lies('tvs.its');
  const kernel = Number(/kernel \{[\s\S]*?load = <(0x[0-9a-f]+)>/.exec(its)[1]);
  const fdt = Number(/fdt \{[\s\S]*?load = <(0x[0-9a-f]+)>/.exec(its)[1]);
  const puffer = wert('tvs_puffer'), fit = wert('tvs_fit');
  const fitEnde = fit + wert('tvs_fit_anz') * 512;
  assert.ok(fdt + 64 * 1024 <= kernel, 'Devicetree (bis 64 KiB) vor dem Kernel');
  assert.ok(kernel + 64 * MIB <= puffer, 'entpackter Kernel bis 64 MiB vor dem Puffer (gemessen 22,3 MB)');
  assert.ok(puffer + 0x400 <= fit, 'Puffer vor dem FIT');
  assert.ok(fitEnde <= 0x20000000, 'FIT unter dem Anfangsstapel von U-Boot (CUSTOM_SYS_INIT_SP_ADDR 0x20000000)');
  assert.equal(wert('tvs_fit_anz') * 512, 14 * MIB);
});

test('Wiederherstellung und Installation schreiben nur Partitionen und die Tabelle (Bytes 440-511)', () => {
  const mbr = readFileSync(join(WURZEL, 'os/bauhost/mbr.py'), 'utf8');
  assert.match(mbr, /stuecke\.append\(\(440, lies\(f, 0\)\[440:512\]\)\)/);
  const profil = lies('rootfs-overlay/etc/tvs/profil.conf');
  for (const z of ['update.steuerung=/dev/mmcblk0p1', 'update.system.A=/dev/mmcblk0p2', 'update.system.B=/dev/mmcblk0p3',
    'wiederherstellung.geraet=/dev/mmcblk0p6', 'speicher.geraet=/dev/mmcblk0p5']) assert.ok(profil.includes(z), z);
});
