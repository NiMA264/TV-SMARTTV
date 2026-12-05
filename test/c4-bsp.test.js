// Board-Support-Paket ODROID-C4: abgeleitete Startkette aktuell, Boardwissen nur im BSP, Wiederherstellung gleich.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { WURZEL } from '../src/kern/katalog.js';
import { ableiten } from '../werkzeuge/c4-ableiten.mjs';

const lies = (p) => readFileSync(join(WURZEL, p), 'utf8');
const BSP = 'os/br2-external/board/tvsmart-odroid-c4';

test('tvsmart.env und tvs.its des C4 sind aus dem Emulatorprofil abgeleitet und aktuell', () => {
  const { env, its } = ableiten('odroid-c4');
  assert.equal(lies(`${BSP}/tvsmart.env`), env, 'node werkzeuge/c4-ableiten.mjs ausfuehren');
  assert.equal(lies(`${BSP}/tvs.its`), its);
  assert.match(env, /^tvs_mmc=0$/m);
  assert.match(env, /console=ttyAML0,115200/);
  assert.match(env, /mmc write \$\{tvs_puffer\} \$\{tvs_sadr\} 2/);
});

test('Startlogik bleibt gleich: dieselben Skriptnamen wie im Emulatorprofil', () => {
  const namen = (t) => [...t.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/^(tvs_[a-z_]+)=/gm)].map((m) => m[1]).sort();
  const q = namen(lies('os/br2-external/board/tvsmart-qemu-aarch64/tvsmart.env'));
  const c = namen(lies(`${BSP}/tvsmart.env`)).filter((n) => n !== 'tvs_mmc');
  assert.deepEqual(c, q);
});

function dateien(ordner) {
  const aus = [];
  for (const n of readdirSync(join(WURZEL, ordner))) {
    const p = `${ordner}/${n}`;
    if (statSync(join(WURZEL, p)).isDirectory()) aus.push(...dateien(p));
    else aus.push(p);
  }
  return aus;
}

test('Herstellerneutral: kein Board- oder SoC-Wissen im universellen Kern', () => {
  const kern = [...dateien('os/oberflaeche/app'), ...dateien('os/oberflaeche/hal'), ...dateien('os/oberflaeche/dienste'),
    ...dateien('runtime'), ...dateien('src')].filter((p) => /\.(c|h|js|mjs)$/.test(p));
  const treffer = kern.filter((p) => /odroid|amlogic|meson|s905|hardkernel/i.test(lies(p)));
  assert.deepEqual(treffer, []);
});

test('Boardanteile liegen nur im BSP-Ordner und in der defconfig', () => {
  const erlaubt = [BSP, 'os/br2-external/configs/tvsmart_odroid_c4_defconfig', 'os/br2-external/external.mk',
    'os/br2-external/board/tvsmart-rockpro64', 'os/br2-external/board/tvsmart-arm64-gemeinsam',
    'os/br2-external/board/tvsmart-qemu-aarch64/genimage.cfg', 'os/br2-external/board/tvsmart-qemu-aarch64/slot-bauen.sh'];
  const alle = dateien('os/br2-external').filter((p) => /odroid/i.test(lies(p)));
  assert.deepEqual(alle.filter((p) => !erlaubt.some((e) => p.startsWith(e))), []);
});

test('Wiederherstellungssystem enthaelt dieselben Programme wie im Emulatorprofil', () => {
  const liste = (t) => {
    const p = /for p in ([\s\S]*?); do/.exec(t)[1].replace(/\\\n/g, ' ').trim().split(/\s+/);
    const w = /for w in ([\s\S]*?); do/.exec(t)[1].replace(/\\\n/g, ' ').trim().split(/\s+/);
    return { p, w };
  };
  const q = liste(lies('os/br2-external/board/tvsmart-qemu-aarch64/post-image.sh'));
  assert.deepEqual(liste(lies('os/br2-external/board/tvsmart-arm64-gemeinsam/wiederherstellung-bauen.sh')), q);
  for (const b of [BSP, 'os/br2-external/board/tvsmart-rockpro64']) {
    assert.match(lies(`${b}/post-image.sh`), /tvsmart-arm64-gemeinsam\/wiederherstellung-bauen\.sh/, b);
  }
});

test('C4-Kernel: keine Module, kein eFuse-, SPI-Flash- oder /dev/mem-Zugriff; eMMC im Devicetree aus', () => {
  const f = lies(`${BSP}/linux.fragment`);
  for (const o of ['MODULES', 'DEVMEM', 'NVMEM_MESON_EFUSE', 'SPI_MESON_SPIFC', 'MTD']) assert.match(f, new RegExp(`^# CONFIG_${o} is not set$`, 'm'));
  assert.match(f, /^CONFIG_VIDEO_MESON_VDEC=y$/m);
  assert.match(lies(`${BSP}/tvsmart-odroid-c4.dts`), /&sd_emmc_c \{\s*status = "disabled";/);
  const u = lies(`${BSP}/uboot.fragment`);
  for (const o of ['CMD_DFU', 'CMD_USB_MASS_STORAGE', 'CMD_SF', 'ENV_IS_IN_MMC']) assert.match(u, new RegExp(`^# CONFIG_${o} is not set$`, 'm'));
});

test('Profil C4 nutzt den Hardware-Dekoder ueber V4L2 M2M, Emulatorprofile nicht', () => {
  assert.match(lies(`${BSP}/rootfs-overlay/etc/tvs/profil.conf`), /^video\.dekoder=v4l2m2m$/m);
  for (const p of ['tvsmart-qemu', 'tvsmart-qemu-aarch64']) {
    assert.doesNotMatch(lies(`os/br2-external/board/${p}/rootfs-overlay/etc/tvs/profil.conf`), /video\.dekoder/);
  }
});
