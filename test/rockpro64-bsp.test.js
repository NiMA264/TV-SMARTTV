// Board-Support-Paket RockPro64 (RK3399): Bootkette aus Quellen, microSD-Aufbau, Schutz der Board-Firmware.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WURZEL } from '../src/kern/katalog.js';
import { ableiten } from '../werkzeuge/c4-ableiten.mjs';

const BSP = 'os/br2-external/board/tvsmart-rockpro64';
const lies = (p) => readFileSync(join(WURZEL, p), 'utf8');
const MIB = 1024 * 1024;

test('Startumgebung und FIT-Vorlage sind aus dem Emulatorprofil abgeleitet und aktuell', () => {
  const { env, its } = ableiten('rockpro64');
  assert.equal(lies(`${BSP}/tvsmart.env`), env, 'node werkzeuge/c4-ableiten.mjs rockpro64 ausfuehren');
  assert.equal(lies(`${BSP}/tvs.its`), its);
  assert.match(env, /^tvs_mmc=1$/m);
  assert.match(env, /console=ttyS2,1500000/);
  assert.match(env, /\/dev\/mmcblk1p\$\{teil\}/);
});

test('microSD: Bootloader-Offsets, Zaehler und Partitionen ueberschneiden sich nicht', () => {
  const g = lies(`${BSP}/genimage.cfg`);
  assert.match(g, /partition idbloader \{\s*in-partition-table = false\s*image = "idbloader.img"\s*offset = 32K/);
  assert.match(g, /partition uboot \{\s*in-partition-table = false\s*image = "u-boot.itb"\s*offset = 8M/);
  assert.match(g, /partition steuerung \{[^}]*offset = 16M/);
  const env = lies(`${BSP}/tvsmart.env`);
  const z = (n) => Number(new RegExp(`^${n}=(0x[0-9a-f]+)$`, 'm').exec(env)[1]) * 512;
  assert.equal(z('tvs_sicher_adr'), 3 * MIB);
  assert.equal(z('tvs_sicher_adr2'), 3.5 * MIB);
  // idbloader ab 32 KiB endet vor dem Zaehler (Groesse wird im Bau geprueft), u-boot.itb ab 8 MiB vor 16 MiB
  assert.ok(32 * 1024 < z('tvs_sicher_adr') && z('tvs_sicher_adr2') + 1024 <= 8 * MIB);
  const n = lies(`${BSP}/nach-genimage.sh`);
  assert.match(n, /bs=1024 seek=3072 /);
  assert.match(n, /bs=1024 seek=3584 /);
  assert.match(lies(`${BSP}/post-image.sh`), /\[ "\$\(\(SEKTOR\)\)" = \$\(\(0x4000\)\) \]/, 'u-boot.itb bei Sektor 0x4000 = 8 MiB');
});

test('Bootkette aus Quellen: kein externer DDR-Initialisierer, TF-A aus Quellen', () => {
  const u = lies(`${BSP}/uboot.fragment`);
  assert.match(u, /^# CONFIG_ROCKCHIP_EXTERNAL_TPL is not set$/m);
  assert.match(u, /^CONFIG_TPL=y$/m);
  const d = lies('os/br2-external/configs/tvsmart_rockpro64_defconfig');
  assert.match(d, /^BR2_TARGET_ARM_TRUSTED_FIRMWARE_PLATFORM="rk3399"$/m);
  assert.match(d, /^BR2_TARGET_ARM_TRUSTED_FIRMWARE_CUSTOM_VERSION_VALUE="v2.14"$/m);
  const optionen = d.split('\n').filter((z) => z.startsWith('BR2_')).join('\n');
  assert.doesNotMatch(optionen, /RKBIN|ROCKCHIP_TPL|BLOB/i);
  const p = lies(`${BSP}/post-image.sh`);
  assert.match(p, /ROCKCHIP_EXTERNAL_TPL=y/);
  assert.match(p, /tpl aus dem Bau nicht im idbloader\.img/);
  assert.match(p, /idbloader enthaelt unerklaerte Bytes/);
});

test('Board-Firmware bleibt unberuehrt: SPI-Flash und eMMC aus, keine SPI-Befehle, Umgebung nirgends gespeichert', () => {
  const dts = lies(`${BSP}/tvsmart-rockpro64.dts`);
  assert.match(dts, /&sdhci \{\s*status = "disabled";/);
  assert.match(dts, /&spi1 \{\s*status = "disabled";/);
  const u = lies(`${BSP}/uboot.fragment`);
  for (const o of ['CMD_SF', 'CMD_SPI', 'ENV_IS_IN_SPI_FLASH', 'ENV_IS_IN_MMC', 'CMD_DFU', 'CMD_ROCKUSB', 'CMD_USB_MASS_STORAGE']) {
    assert.match(u, new RegExp(`^# CONFIG_${o} is not set$`, 'm'), o);
  }
  const k = lies(`${BSP}/linux.fragment`);
  for (const o of ['MODULES', 'DEVMEM', 'SPI_ROCKCHIP', 'MTD', 'NVMEM_ROCKCHIP_EFUSE', 'NVMEM_ROCKCHIP_OTP']) {
    assert.match(k, new RegExp(`^# CONFIG_${o} is not set$`, 'm'), o);
  }
});

// Bis 0.9.1-M2 verlangte dieser Test video.dekoder=software (Request-Weg nicht eingebaut). Seit der Freigabe R3/R4
// (2026-12-01) nutzt das Profil den Adapter gstreamer-v4l2request mit Software als Rueckfall; gemessen ist er erst
// am Board (RV1-RV4).
test('Video: zustandslose Dekoder mit Request-API im Kernel, Profil nutzt den Request-Adapter mit Software-Rueckfall', () => {
  const k = lies(`${BSP}/linux.fragment`);
  for (const o of ['MEDIA_CONTROLLER', 'VIDEO_ROCKCHIP_VDEC', 'VIDEO_HANTRO', 'VIDEO_HANTRO_ROCKCHIP']) {
    assert.match(k, new RegExp(`^CONFIG_${o}=y$`, 'm'), o);
  }
  const p = lies(`${BSP}/rootfs-overlay/etc/tvs/profil.conf`);
  assert.match(p, /^video=gstreamer-v4l2request$/m);
  assert.match(p, /^video\.dekoder=v4l2request$/m);
  assert.match(p, /NICHT\s*\n?#?\s*gemessen/);
  assert.match(lies('os/oberflaeche/dienste/vdec-pruefung.c'), /V4L2_BUF_CAP_SUPPORTS_REQUESTS/);
});

test('TF-A: arm-none-eabi aus lokalen Quellen (Variante B), kein Arm-Binaerpaket, kein HDCP-Anteil', () => {
  const d = lies('os/br2-external/configs/tvsmart_rockpro64_defconfig');
  const optionen = d.split('\n').filter((z) => z.startsWith('BR2_')).join('\n');
  assert.doesNotMatch(optionen, /NEEDS_ARM32_TOOLCHAIN|ARM_GNU_TOOLCHAIN|PLAT_RK_DP_HDCP/);
  assert.match(optionen, /^BR2_PACKAGE_HOST_TVS_ARM_NONE_EABI_GCC=y$/m);
  assert.match(optionen, /^BR2_TARGET_ARM_TRUSTED_FIRMWARE_ADDITIONAL_VARIABLES="M0_CROSS_COMPILE=\$\(HOST_DIR\)\/bin\/arm-none-eabi-"$/m);
  assert.match(optionen, /^BR2_TARGET_UBOOT_NEEDS_ATF_BL31=y$/m);
  const gcc = lies('os/br2-external/package/tvs-arm-none-eabi-gcc/tvs-arm-none-eabi-gcc.mk');
  const bin = lies('os/br2-external/package/tvs-arm-none-eabi-binutils/tvs-arm-none-eabi-binutils.mk');
  assert.match(gcc, /^TVS_ARM_NONE_EABI_GCC_VERSION = 14\.3\.0$/m);
  assert.match(bin, /^TVS_ARM_NONE_EABI_BINUTILS_VERSION = 2\.44$/m);
  assert.match(gcc, /\$\(ARM_TRUSTED_FIRMWARE_TARGET_CONFIGURE\): \| host-tvs-arm-none-eabi-gcc/);
  // Gleiche Pruefsummen wie die Quellarchive der uebrigen Werkzeuge (Buildroot 2026.02.3)
  assert.match(lies('os/br2-external/package/tvs-arm-none-eabi-gcc/tvs-arm-none-eabi-gcc.hash'),
    /^sha512 {2}cb4e3259640721bbd275c723fe4df53d12f9b1673afb3db274c22c6aa457865dccf2d6ea20b4fd4c591f6152e6d4b87516c402015900f06ce9d43af66d3b7a93 {2}gcc-14\.3\.0\.tar\.xz$/m);
  assert.match(lies('os/br2-external/package/tvs-arm-none-eabi-binutils/tvs-arm-none-eabi-binutils.hash'),
    /^sha512 {2}b85d3bbc0e334cf67a96219d3c7c65fbf3e832b2c98a7417bf131f3645a0307057ec81cd2b29ff2563cec53e3d42f73e2c60cc5708e80d4a730efdcc6ae14ad7 {2}binutils-2\.44\.tar\.xz$/m);
  for (const t of [gcc, bin]) assert.doesNotMatch(t, /developer\.arm\.com|arm-gnu-toolchain-/);
  const p = lies(`${BSP}/post-image.sh`);
  assert.match(p, /bl31\.elf enthaelt HDCP-Anteile/);
  assert.match(p, /nicht in u-boot\.itb/);
  assert.match(p, /BINMAN_ALLOW_MISSING in der Konfiguration/);
});

test('Reproduzierbarkeit: kein Bauordner-RPATH (eudev, pcre2), X-Folgen nur aus $ORIGIN-RPATHs oder schon vor fix-rpath', () => {
  const e = lies('os/br2-external/external.mk');
  assert.match(e, /EUDEV_CONF_ENV \+= lt_cv_sys_lib_dlsearch_path_spec="\/lib \/usr\/lib \$\(STAGING_DIR\)\/lib \$\(STAGING_DIR\)\/usr\/lib"/);
  assert.match(e, /TARGET_FINALIZE_HOOKS \+= TVS_RPATH_ERFASSEN/);
  const r = lies('os/br2-external/board/tvsmart-arm64-gemeinsam/rpath-erfassen.sh');
  assert.match(r, /'\$ORIGIN' \| '\$ORIGIN\/'\* \| \/lib \| \/usr\/lib\) ;;/);
  assert.match(r, /"\$A\.vorher"/, 'X-Folgen vor fix-rpath (Meson) werden erfasst');
  const p = lies('os/br2-external/board/tvsmart-qemu-aarch64/post-build.sh');
  assert.match(p, /awk -v p="\$r" '\$1 == p \{ print length\(\$2\) \}' "\$REL" "\$VOR"/, 'nur passende Laengen derselben Datei');
  assert.match(p, /rm -f "\$TARGET_DIR\/usr\/bin\/pcre2grep" "\$TARGET_DIR\/usr\/bin\/pcre2test" "\$TARGET_DIR"\/usr\/lib\/libpcre2-posix\.so\*/);
  assert.match(p, /Bauordner \$BASE_DIR im Zielsystem/, 'absoluter Bauordner bleibt verboten');
});

test('GStreamer-Request-Adapter: eigener, herstellerneutraler Adapter, nur mit v4l2codecs gebaut, Software-Rueckfall', () => {
  const g = lies('os/oberflaeche/hal/vdec_gst.c') + lies('os/oberflaeche/hal/vdec_gst.h');
  assert.doesNotMatch(g, /rockchip|rk3399|rkvdec|hantro|amlogic|meson|allwinner|cedrus|mediatek|qualcomm|venus/i);
  assert.match(g, /"v4l2sl"/);
  assert.doesNotMatch(g, /gst_parse_launch|system\(|popen\(/, 'Kette aus Elementen, ohne Textbeschreibung oder Shell');
  const v = lies('os/oberflaeche/hal/video_ffmpeg.c');
  assert.match(v, /"gstreamer-v4l2request"/);
  assert.match(v, /static int hw_rueckfall/);
  assert.match(v, /"software-ersatz"/);
  assert.match(lies('os/oberflaeche/hal/hal.c'), /#ifdef TVS_GSTREAMER\s*\n\s*&tvs_video_gst_request/);
  const m = lies('os/oberflaeche/Makefile');
  assert.match(m, /filter-out hal\/vdec_gst\.c/);
  const pk = lies('os/br2-external/package/tvs-oberflaeche/tvs-oberflaeche.mk');
  assert.match(pk, /ifeq \(\$\(BR2_PACKAGE_GST1_PLUGINS_BAD_PLUGIN_V4L2CODECS\),y\)/);
  const d = lies('os/br2-external/configs/tvsmart_rockpro64_defconfig');
  for (const o of ['GSTREAMER1', 'GST1_PLUGINS_BAD_PLUGIN_V4L2CODECS', 'GST1_PLUGINS_BAD_PLUGIN_VIDEOPARSERS',
    'GST1_PLUGINS_BASE_PLUGIN_APP', 'GST1_PLUGINS_BASE_PLUGIN_VIDEOCONVERTSCALE']) {
    assert.match(d, new RegExp(`^BR2_PACKAGE_${o}=y$`, 'm'), o);
  }
  assert.match(d, /^BR2_ROOTFS_DEVICE_CREATION_DYNAMIC_EUDEV=y$/m);
  assert.doesNotMatch(d, /^BR2_PACKAGE_(GST1_PLUGINS_UGLY|GST1_LIBAV)/m, 'nur LGPL-Teile, kein -ugly, kein gst-libav');
  // Die uebrigen Profile bleiben ohne GStreamer bei Software
  for (const b of ['tvsmart-qemu', 'tvsmart-qemu-aarch64', 'tvsmart-odroid-c4']) {
    assert.match(lies(`os/br2-external/board/${b}/rootfs-overlay/etc/tvs/profil.conf`), /^video=ffmpeg-software$/m, b);
  }
  for (const c of ['tvsmart_qemu_x86_64_defconfig', 'tvsmart_qemu_aarch64_defconfig', 'tvsmart_odroid_c4_defconfig']) {
    assert.doesNotMatch(lies(`os/br2-external/configs/${c}`), /GSTREAMER|EUDEV/, c);
  }
});

test('Profil: Geraetenamen der microSD (mmc1) und HDMI-Tonkarte', () => {
  const p = lies(`${BSP}/rootfs-overlay/etc/tvs/profil.conf`);
  for (const z of ['speicher.geraet=/dev/mmcblk1p5', 'update.steuerung=/dev/mmcblk1p1', 'update.system.A=/dev/mmcblk1p2',
    'update.system.B=/dev/mmcblk1p3', 'wiederherstellung.geraet=/dev/mmcblk1p6', 'audio.geraet=plughw:CARD=hdmisound,DEV=0']) {
    assert.ok(p.includes(z), z);
  }
});
