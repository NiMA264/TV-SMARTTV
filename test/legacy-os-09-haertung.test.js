// Quelltests der ARM64-Härtung (0.9.0-Entwicklung, nur Emulator): dm-verity, signierter Devicetree und signierte
// Angaben im FIT, Anti-Rollback-Zähler in U-Boot, Reproduzierbarkeit (Befund 0.8.0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WURZEL } from '../src/kern/katalog.js';

const OS = join(WURZEL, 'os');
const B = join(OS, 'br2-external', 'board', 'tvsmart-qemu-aarch64');
const lies = (...p) => readFileSync(join(...p), 'utf8');
const ohneKommentar = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '');

test('FIT signiert Kernel, Devicetree und die Angaben der Konfiguration', () => {
  const its = lies(B, 'tvs.its');
  assert.match(its, /sign-images = "kernel", "fdt";/);
  assert.match(its, /type = "flat_dt";/);
  for (const a of ['tvs,folge', 'tvs,folge-min', 'tvs,verity-sektoren', 'tvs,verity-bloecke', 'tvs,verity-hashstart', 'tvs,verity-wurzel', 'tvs,verity-salz'])
    assert.ok(its.includes(`${a} = "@`), a);
});

test('U-Boot: Angaben erst nach der Prüfung, Anti-Rollback vor dem Start, dm-verity als Wurzel', () => {
  const env = ohneKommentar(lies(B, 'tvsmart.env'));
  // env2string.awk maskiert keinen Backslash (Bauabbruch 2026-11-27)
  assert.doesNotMatch(env, /\\/, 'kein Backslash in der Umgebung');
  const versuch = env.slice(env.indexOf('tvs_versuch='));
  const i = (s) => { const n = versuch.indexOf(s); assert.ok(n >= 0, s); return n; };
  assert.ok(i('bootm start ${tvs_fit}#tvs') < i('run tvs_angaben'), 'Signatur vor dem Lesen der Angaben');
  assert.ok(i('run tvs_angaben') < i('bootm ${tvs_fit}#tvs;'), 'Rollback-Prüfung vor dem Start');
  // Ab S3 vergleicht tvs_angaben gegen tvs_min: tvs_minfolge für Systeme, tvs_minwh für die Wiederherstellung.
  assert.match(env, /setenv tvs_min \$\{tvs_minfolge\}; if test "\$\{tvs_rolle_soll\}" = "wiederherstellung"; then setenv tvs_min \$\{tvs_minwh\}; fi;/);
  assert.match(env, /elif test \$\{tvs_folge\} -lt \$\{tvs_min\}; then\s+echo "TVS-UBOOT veraltet/);
  assert.match(env, /root=\/dev\/dm-0/);
  assert.match(env, /dm-mod\.create='"'\$\{tvs_dm\}'"'/);
  assert.match(env, /setenv tvs_dm system,,,ro,0 \$\{tvs_vsek\} verity 1 /);
  // Anheben nur auf der bestätigten aktiven Partition, nie im Probestart
  assert.match(env, /if test "\$\{ziel\}" = "\$\{aktiv\}" -a -z "\$\{probe\}" -a "\$\{tvs_gut\}" = "1"; then/);
  // Zählerspeicher ungültig: Halt
  // ab S3 ausdrücklich Halt ohne Versuch der Wiederherstellung
  assert.match(env, /zaehlerspeicher_ungueltig"; run tvs_halt/);
});

test('S3: Wiederherstellung nur signiert, in ihrer Rolle, mit eigenem Mindestzähler; intern vor Medium', () => {
  const env = ohneKommentar(lies(B, 'tvsmart.env'));
  assert.doesNotMatch(env, /\\/, 'kein Backslash in der Umgebung');
  const wh = env.slice(env.indexOf('tvs_wh_versuch='), env.indexOf('tvs_kein_system='));
  const i = (s) => { const n = wh.indexOf(s); assert.ok(n >= 0, s); return n; };
  assert.ok(i('setenv tvs_rolle_soll wiederherstellung') < i('bootm start ${tvs_fit}#tvs'));
  assert.ok(i('bootm start ${tvs_fit}#tvs') < i('run tvs_angaben'), 'Signatur vor den Angaben');
  assert.ok(i('run tvs_angaben') < i('bootm ${tvs_fit}#tvs;'), 'Angaben und Zähler vor dem Start');
  assert.match(wh, /setenv wache_an 0; setenv panik 0;/);
  assert.doesNotMatch(wh, /tvs_anheben/, 'Wiederherstellung hebt keinen Zähler an');
  const kein = env.slice(env.indexOf('tvs_kein_system='));
  assert.ok(kein.indexOf('tvs_quelle intern') < kein.indexOf('tvs_quelle medium') && kein.indexOf('tvs_quelle medium') < kein.indexOf('run tvs_halt'));
  // Systeme verlangen die Rolle "system"; Zählerspeicher kennt tvs_minwh
  assert.match(env, /setenv tvs_rolle_soll system;/);
  assert.match(env, /if test "\$\{tvs_rolle\}" != "\$\{tvs_rolle_soll\}"; then\s+echo "TVS-UBOOT rolle_falsch/);
  assert.match(env, /env import -t \$\{tvs_puffer\} 0x380 tvs_sicher tvs_minfolge tvs_minwh;/);
  assert.match(env, /env export -t \$\{tvs_puffer\} tvs_sicher tvs_minfolge tvs_minwh;/);
  // Bei dm-verity-Fehler ausserhalb des Normalbetriebs: Halt statt Neustart
  assert.match(env, /if test "\$\{modus\}" != "normal"; then setenv tvs_vfehler panic_on_corruption; fi;/);
});

test('S3: FIT mit gzip-Kernel und Rolle, Slot-Format für die Wiederherstellung', () => {
  const its = lies(B, 'tvs.its');
  assert.match(its, /compression = "gzip";/);
  assert.ok(its.includes('tvs,rolle = "@ROLLE@";'));
  const slot = lies(B, 'slot-bauen.sh');
  assert.match(slot, /wiederherstellung\) DATEN_MIB=8 FIT_MIB=10 FIT_MAX_MIB=14 SLOT_MIB=24 ;;/);
  assert.match(slot, /= 1f8b \] \|\| \{ echo "Kernel/);
  const env = lies(B, 'tvsmart.env');
  assert.match(env, /^tvs_wh_fit_blk=0x5000$/m, 'FIT der Wiederherstellung ab 10 MiB (0x5000 Blöcke)');
  const pi = lies(B, 'post-image.sh');
  assert.match(pi, /gzip -9 -n -c "\$BINARIES_DIR\/Image"/);
  assert.match(pi, /printf 'tvs_sicher=1\\ntvs_minfolge=0\\ntvs_minwh=0\\n'/);
});

test('S3: Datenträger MBR mit logischen Partitionen, Daten auf 5, Wiederherstellung auf 6', () => {
  const g = lies(B, 'genimage.cfg');
  assert.match(g, /extended-partition = 4/);
  assert.ok(g.indexOf('partition daten') < g.indexOf('partition wiederherstellung'));
  const profil = lies(B, 'rootfs-overlay', 'etc', 'tvs', 'profil.conf');
  assert.match(profil, /^speicher\.geraet=\/dev\/vda5$/m);
  assert.match(profil, /^wiederherstellung\.geraet=\/dev\/vda6$/m);
});

test('S3: Wiederherstellung schreibt nichts ohne Bestätigung und prüft alles vor dem ersten Schreiben', () => {
  const wh = lies(B, 'rootfs-overlay', 'usr', 'libexec', 'tvs-wiederherstellung');
  const inst = wh.slice(wh.indexOf('installieren() {'), wh.indexOf('werkseinstellungen() {'));
  const i = (s) => { const n = inst.indexOf(s); assert.ok(n >= 0, s); return n; };
  // Frage vor allem anderen, Vorgabe "nein"
  assert.match(wh, /frage\(\) \{\n\twahl=nein/);
  assert.ok(i('frage installieren') < i('pruefe_paket'));
  // alle Prüfungen (beide Pakete, Folge, Prüfsumme der Kopie, Platz) vor dem ersten Schreibzugriff
  const erstes = Math.min(i('of="$ZIEL"'), i('"$UPDATE" setze'), i('medium-schreibe'));
  for (const s of ['pruefe_paket "$(teil "$MEDIUM" 2)" system', 'pruefe_paket "$(teil "$MEDIUM" 3)" installation', '-ge "$MINFOLGE"', '= "$i_sha"', 'ziel_zu_klein'])
    assert.ok(i(s) < erstes, s);
  const werk = wh.slice(wh.indexOf('werkseinstellungen() {'), wh.indexOf('neustart() {'));
  assert.ok(werk.indexOf('frage werkseinstellungen') < werk.indexOf('of="$DATEN"'));
});

test('Kernel: dm-verity ohne initramfs, kein /dev/mem', () => {
  const f = lies(B, 'linux.fragment');
  for (const k of ['CONFIG_BLK_DEV_DM=y', 'CONFIG_DM_INIT=y', 'CONFIG_DM_VERITY=y']) assert.ok(f.includes(k), k);
  assert.ok(f.includes('# CONFIG_DEVMEM is not set'));
});

test('Reproduzierbarkeit: ffmpeg ohne Bauordner, gdb.py entfernt, Wächter gegen Bauordnerpfade', () => {
  const mk = lies(OS, 'br2-external', 'external.mk');
  assert.match(mk, /FFMPEG_POST_CONFIGURE_HOOKS \+= TVS_FFMPEG_PFADFREI/);
  const pb = lies(B, 'post-build.sh');
  assert.match(pb, /rm -f "\$TARGET_DIR"\/usr\/lib\/\*-gdb\.py/);
  assert.match(pb, /grep -rl "\$BASE_DIR" "\$TARGET_DIR"/);
});
