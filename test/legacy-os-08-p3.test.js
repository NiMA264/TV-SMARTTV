// 0.8.0 Phase 3: Lastmessung des Prüfrechners, ARM64-Profil, Quellensperre.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { WURZEL } from '../src/kern/katalog.js';
import { einordnen, lastAus } from '../werkzeuge/rechnerlast.mjs';

const OS = join(WURZEL, 'os');
const lies = (...p) => readFileSync(join(...p), 'utf8');
const profil = (datei) => new Map(lies(datei).split('\n').map((z) => z.trim()).filter((z) => z && !z.startsWith('#'))
  .map((z) => [z.slice(0, z.indexOf('=')), z.slice(z.indexOf('=') + 1)]));

test('Rechnerlast: Gesamtlast aus Kernzeiten, nicht aus LoadPercentage', () => {
  const kern = (user, idle) => ({ times: { user, nice: 0, sys: 0, idle, irq: 0 } });
  assert.equal(lastAus([kern(0, 0), kern(0, 0)], [kern(50, 50), kern(100, 0)]), 75);
  assert.equal(lastAus([kern(10, 10)], [kern(10, 110)]), 0);
  assert.equal(lastAus([kern(1, 1)], [kern(1, 1)]), null);
  const src = lies(WURZEL, 'werkzeuge', 'rechnerlast.mjs');
  assert.doesNotMatch(src.replace(/^\/\/.*$/gm, ''), /LoadPercentage/);
  assert.doesNotMatch(src, /Stop-Process|Suspend|PriorityClass/, 'fremde Prozesse werden nur gelesen');
});

test('Rechnerlast: eigene, WSL- und fremde Prozesse werden unterschieden', () => {
  const p = einordnen([{ n: 'node', pid: 7, p: 3 }, { n: 'vmmem', pid: 9, p: 40 }, { n: 'chrome', pid: 11, p: 5 }], 7);
  assert.deepEqual(p.map((x) => x.art), ['eigen', 'wsl_vm', 'fremd']);
});

test('ARM64-Profil: gleiche Oberfläche und Abstraktion, eigene Umsetzungen nur im Profil', () => {
  const x86 = profil(join(OS, 'br2-external', 'board', 'tvsmart-qemu', 'rootfs-overlay', 'etc', 'tvs', 'profil.conf'));
  const arm = profil(join(OS, 'br2-external', 'board', 'tvsmart-qemu-aarch64', 'rootfs-overlay', 'etc', 'tvs', 'profil.conf'));
  for (const k of ['anzeige', 'eingabe', 'audio', 'netz', 'speicher', 'video', 'bsp']) assert.equal(arm.get(k), x86.get(k), k);
  // Phase 4: eigene Startkette U-Boot mit A/B, gleiche Partitionen und Watchdog-Grenzen wie qemu-x86_64
  assert.equal(arm.get('bootloader'), 'uboot-fit');
  assert.equal(arm.get('update'), 'ab-uboot');
  for (const k of ['update.steuerung', 'update.system.A', 'update.system.B', 'update.schluessel']) assert.equal(arm.get(k), x86.get(k), k);
  // Ab S3 (nur ARM64): Datenpartition logisch Nr. 5, weil Nr. 4 die erweiterte Partition ist (Wiederherstellung Nr. 6)
  assert.equal(x86.get('speicher.geraet'), '/dev/vda4');
  assert.equal(arm.get('speicher.geraet'), '/dev/vda5');
  for (const [k, v] of x86) if (k.startsWith('wache.')) assert.equal(arm.get(k), v, k);
  for (const [k, v] of x86) if (k.startsWith('taste.')) assert.equal(arm.get(k), v, k);
  const def = lies(OS, 'br2-external', 'configs', 'tvsmart_qemu_aarch64_defconfig');
  assert.match(def, /^BR2_aarch64=y$/m);
  assert.match(def, /board\/tvsmart-qemu\/rootfs-overlay \$\(BR2_EXTERNAL_TVSMART_PATH\)\/board\/tvsmart-qemu-aarch64\/rootfs-overlay/);
  assert.match(def, /^BR2_PACKAGE_TVS_OBERFLAECHE=y$/m);
  assert.match(def, /^BR2_PACKAGE_LIBSODIUM=y$/m);
  assert.match(lies(OS, 'oberflaeche', 'hal', 'hal.c'), /&tvs_bootloader_uboot/);
  assert.match(lies(OS, 'oberflaeche', 'hal', 'hal.c'), /&tvs_update_ab_uboot/);
  const frag = lies(OS, 'br2-external', 'board', 'tvsmart-qemu-aarch64', 'linux.fragment');
  for (const k of ['CONFIG_DRM_VIRTIO_GPU=y', 'CONFIG_VIRTIO_INPUT=y', 'CONFIG_INPUT_EVDEV=y', 'CONFIG_SND_HDA_INTEL=y', 'CONFIG_I6300ESB_WDT=y', 'CONFIG_PSI=y']) assert.ok(frag.includes(k), k);
  // A/B und Watchdog laufen nur, wo das Profil sie nennt
  const init = join(OS, 'br2-external', 'board', 'tvsmart-qemu', 'rootfs-overlay', 'etc', 'init.d');
  assert.match(lies(init, 'S07update'), /ab-\(grub\|uboot\)/);
  assert.match(lies(init, 'S08wache'), /\^wache\.geraet=/);
});

test('Quellensperre: Werkzeug vorhanden, Sperrdatei nennt Buildroot und Quellen', () => {
  assert.ok(existsSync(join(OS, 'bauhost', 'quellen-sperre.sh')));
  const sperre = join(OS, 'quellen.lock');
  if (!existsSync(sperre)) return;
  const t = readFileSync(sperre, 'utf8');
  assert.match(t, /^buildroot-pakete [0-9a-f]{64}$/m);
  for (const q of ['linux/linux-6.18.7.tar.xz', 'libsodium/libsodium-1.0.22.tar.bz2', 'ffmpeg/']) assert.ok(t.includes(q), q);
});

test('ARM64-Startkette: U-Boot startet nur signierte FIT-Abbilder, Umgebung fest im Abbild', () => {
  const b = join(OS, 'br2-external', 'board', 'tvsmart-qemu-aarch64');
  const frag = lies(b, 'uboot.fragment');
  for (const k of ['CONFIG_FIT_SIGNATURE=y', 'CONFIG_RSA=y', 'CONFIG_ENV_IS_NOWHERE=y', 'CONFIG_BOOTDELAY=-2', '# CONFIG_LEGACY_IMAGE_FORMAT is not set', '# CONFIG_ENV_IS_IN_FLASH is not set'])
    assert.ok(frag.includes(k), k);
  const env = lies(b, 'tvsmart.env');
  // Werte vom Datenträger nur namentlich begrenzt importieren, nie ausführen
  assert.match(env, /env import -t \$\{tvs_puffer\} 0x380 tvs_env aktiv gut_A gut_B probe probe_rest rueckfall zaehler wache/);
  assert.doesNotMatch(env.replace(/\/\*[\s\S]*?\*\//g, ''), /run \$\{|run \$[a-z]/, 'kein run auf eingelesene Werte');
  assert.match(env, /bootm \$\{tvs_fit\}#tvs/);
  assert.match(env, /while test 1 = 1; do sleep 3600; done/, 'kein startfähiges System: Halt statt Schleife');
  const its = lies(b, 'tvs.its');
  assert.match(its, /algo = "sha256,rsa3072"/);
  assert.match(its, /key-name-hint = "tvs-start"/);
  // Kein privater Schlüssel im Projekt
  for (const d of ['post-build.sh', 'post-image.sh']) assert.doesNotMatch(lies(b, d), /BEGIN (RSA )?PRIVATE KEY/);
  // ab 0.9.0 signiert post-image.sh (Slot-Abbild mit FIT), der Schlüssel liegt außerhalb des Projekts
  assert.match(lies(b, 'post-image.sh'), /\/opt\/tvsmart\/schluessel\/start/);
});
