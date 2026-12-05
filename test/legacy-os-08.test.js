// Eigenes TV-System 0.8.0: Bootsteuerung A/B, Partitionen, Profil, Texte und Testmedien passen zusammen.
// Laufzeitverhalten prüfen os/oberflaeche/test/einheit.sh (Bauhost) und werkzeuge/os-abnahme-08.mjs (Emulator).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { WURZEL } from '../src/kern/katalog.js';

const OS = join(WURZEL, 'os');
const BOARD = join(OS, 'br2-external', 'board', 'tvsmart-qemu');
const lies = (...p) => readFileSync(join(...p), 'utf8');
const GRUB = lies(BOARD, 'grub.cfg');
const GENIMAGE = lies(BOARD, 'genimage.cfg');
const DEFCONFIG = lies(OS, 'br2-external', 'configs', 'tvsmart_qemu_x86_64_defconfig');
const UPDATE = lies(BOARD, 'rootfs-overlay', 'usr', 'libexec', 'tvs-update');
const TEXTE = lies(OS, 'oberflaeche', 'app', 'texte.c');
const PROFIL = new Map(lies(BOARD, 'rootfs-overlay', 'etc', 'tvs', 'profil.conf').split('\n')
  .map((z) => z.trim()).filter((z) => z && !z.startsWith('#')).map((z) => [z.slice(0, z.indexOf('=')), z.slice(z.indexOf('=') + 1)]));
const textschluessel = new Set([...TEXTE.matchAll(/\{ "(\w+)", \{ "/g)].map((m) => m[1]));

// Die Entscheidungslogik aus grub.cfg in JavaScript nachgestellt, um alle Zustände durchzuspielen.
// haupt/sicherung: Inhalt der beiden Umgebungsdateien oder null, wenn GRUB sie nicht lesen kann (beschädigt).
// kernel: Partitionen, deren Kernel GRUB lesen kann (Vorgabe beide).
function grubStart(haupt, sicherung = haupt, kernel = { A: true, B: true }) {
  let steuer = 'haupt';
  let e = haupt && haupt.tvs_env === '1' ? { ...haupt } : null;
  if (!e) {
    steuer = 'sicherung';
    e = sicherung && sicherung.tvs_env === '1' ? { ...sicherung } : null;
    if (!e) { steuer = 'keine'; e = { tvs_env: '1', aktiv: 'A', gut_A: '1' }; }
  }
  if (e.aktiv !== 'B') e.aktiv = 'A';
  let ziel = e.aktiv;
  let modus = 'normal', wacheAn = '1', panik = '5';
  if (e.probe === 'A' || e.probe === 'B') {
    if (e.probe_rest === '3') { e.probe_rest = '2'; ziel = e.probe; }
    else if (e.probe_rest === '2') { e.probe_rest = '1'; ziel = e.probe; }
    else if (e.probe_rest === '1') { e.probe_rest = '0'; ziel = e.probe; }
    else { e.probe = ''; e.probe_rest = ''; e.rueckfall = '1'; }
  }
  if (ziel === e.aktiv) {
    if (!e.zaehler || e.zaehler === '0') e.zaehler = '1';
    else if (e.zaehler === '1') e.zaehler = '2';
    else if (e.zaehler === '2') e.zaehler = '3';
    else e.zaehler = 'voll';
    if (e.wache === '3') e.zaehler = 'voll';
    if (e.zaehler === 'voll') {
      const anderer = e.aktiv === 'A' ? 'B' : 'A';
      const andererGut = anderer === 'B' ? e.gut_B : e.gut_A;
      if (e.wechsel !== '1' && andererGut === '1') {
        Object.assign(e, { aktiv: anderer, zaehler: '1', wache: '0', wechsel: '1', rueckfall: '2' });
        ziel = anderer;
      } else { modus = 'wiederherstellung'; wacheAn = '0'; panik = '0'; }
    }
  }
  let kernelFehlt = false;
  if (!kernel[ziel]) {
    kernelFehlt = true;
    if (ziel !== e.aktiv) { Object.assign(e, { probe: '', probe_rest: '', rueckfall: '1' }); ziel = e.aktiv; }
    else {
      const anderer = e.aktiv === 'A' ? 'B' : 'A';
      if ((anderer === 'B' ? e.gut_B : e.gut_A) === '1') {
        Object.assign(e, { aktiv: anderer, zaehler: '1', wache: '0', wechsel: '1', rueckfall: '2' });
        ziel = anderer;
      }
    }
  }
  const keinSystem = !kernel[ziel];
  return { ziel, teil: ziel === 'B' ? 3 : 2, env: e, modus, wacheAn, panik, steuer, kernelFehlt, keinSystem };
}

test('grub.cfg enthält genau die nachgestellte Start-Logik', () => {
  for (const muster of [
    /load_env tvs_env aktiv gut_A gut_B probe probe_rest rueckfall zaehler wache wechsel/,
    /if \[ "\$tvs_env" != "1" \]; then\s+set steuer="sicherung"\s+load_env -f \$prefix\/grubenv\.b tvs_env/,
    /set steuer="keine"; set tvs_env="1"; set aktiv="A"; set gut_A="1"/,
    /if \[ "\$aktiv" != "B" \]; then set aktiv="A"; fi/,
    /if \[ "\$probe_rest" = "3" \]; then\s+set probe_rest="2"; set ziel="\$probe"/,
    /elif \[ "\$probe_rest" = "2" \]; then\s+set probe_rest="1"; set ziel="\$probe"/,
    /elif \[ "\$probe_rest" = "1" \]; then\s+set probe_rest="0"; set ziel="\$probe"/,
    /else\s+set probe=""; set probe_rest=""; set rueckfall="1"/,
    /if \[ "\$ziel" = "\$aktiv" \]; then/,
    /if \[ "\$zaehler" = "" -o "\$zaehler" = "0" \]; then\s+set zaehler="1"\s+elif \[ "\$zaehler" = "1" \]; then\s+set zaehler="2"\s+elif \[ "\$zaehler" = "2" \]; then\s+set zaehler="3"\s+else\s+set zaehler="voll"/,
    /if \[ "\$wache" = "3" \]; then set zaehler="voll"; fi/,
    /if \[ "\$wechsel" != "1" -a "\$anderer_gut" = "1" \]; then\s+set aktiv="\$anderer"; set ziel="\$anderer"; set zaehler="1"; set wache="0"; set wechsel="1"; set rueckfall="2"\s+else\s+set modus="wiederherstellung"; set wache_an="0"; set panik="0"/,
    /save_env tvs_env aktiv probe probe_rest rueckfall zaehler wache wechsel/,
    /save_env -f \$prefix\/grubenv\.b tvs_env aktiv gut_A gut_B probe probe_rest rueckfall zaehler wache wechsel/,
    /if \[ "\$ziel" = "B" \]; then set teil="3"; else set teil="2"; fi/,
  ]) assert.match(GRUB, muster);
});

const START = { tvs_env: '1', aktiv: 'A', gut_A: '1' };

test('Probestart: drei Versuche, danach Rückfall auf die bestätigte Partition', () => {
  let env = { ...START, probe: 'B', probe_rest: '3' };
  const ziele = [];
  for (let i = 0; i < 5; i++) {
    const r = grubStart(env);
    ziele.push(r.ziel);
    env = r.env;
  }
  assert.deepEqual(ziele, ['B', 'B', 'B', 'A', 'A']);
  assert.equal(env.rueckfall, '1');
  assert.equal(env.probe, '');
  assert.equal(grubStart({ ...START, aktiv: 'B' }).teil, 3);
  assert.equal(grubStart({ ...START, aktiv: 'X' }).ziel, 'A');
  assert.equal(grubStart({ ...START, probe: 'Z', probe_rest: '3' }).ziel, 'A');
});

// Bootschleife: n Starts, nach denen nie eine Gesundmeldung kommt (Oberfläche friert ein oder Kernel-Panik).
function starts(env, n) {
  const folge = [];
  for (let i = 0; i < n; i++) {
    const r = grubStart(env);
    folge.push(`${r.ziel}:${r.modus}`);
    env = r.env;
    // In der Wiederherstellung gibt es keinen Watchdog und keine Panik-Neustarts: Hier endet die Schleife.
    if (r.modus === 'wiederherstellung') break;
  }
  return { folge, env };
}

test('Watchdog: drei Fehlstarts, dann einmal auf die andere gültige Partition, dann Wiederherstellung', () => {
  const { folge, env } = starts({ ...START, aktiv: 'B', gut_B: '1' }, 50);
  assert.deepEqual(folge, ['B:normal', 'B:normal', 'B:normal', 'A:normal', 'A:normal', 'A:normal', 'A:wiederherstellung']);
  assert.equal(env.wechsel, '1');
  const w = grubStart({ ...START, aktiv: 'B', gut_B: '1', zaehler: '3' });
  assert.equal(w.env.rueckfall, '2');
  assert.equal(w.ziel, 'A');
});

test('Watchdog: ohne gültige zweite Partition direkt Wiederherstellung, ohne Panik-Neustart und ohne Watchdog', () => {
  const { folge } = starts({ ...START }, 50);
  assert.deepEqual(folge, ['A:normal', 'A:normal', 'A:normal', 'A:wiederherstellung']);
  const r = grubStart({ ...START, zaehler: '3' });
  assert.equal(r.panik, '0');
  assert.equal(r.wacheAn, '0');
  // Auch nach einem manuellen Neustart bleibt es bei der Wiederherstellung, bis sie bereit war.
  assert.equal(grubStart(r.env).modus, 'wiederherstellung');
});

test('Watchdog: drei Auslösungen trotz zurückgesetztem Startzähler führen ebenfalls zum Wechsel', () => {
  const r = grubStart({ ...START, gut_B: '1', zaehler: '0', wache: '3' });
  assert.equal(r.ziel, 'B');
  assert.equal(r.env.rueckfall, '2');
});

test('Watchdog: gesunde Starts setzen den Zähler zurück, es gibt nie einen Wechsel', () => {
  let env = { ...START, gut_B: '1' };
  for (let i = 0; i < 20; i++) {
    const r = grubStart(env);
    assert.equal(r.ziel, 'A');
    assert.equal(r.modus, 'normal');
    env = { ...r.env, zaehler: '0' };  // tvs-update gesund kurz
  }
});

test('beschädigte Bootsteuerung: Sicherung, sonst sicherer Start von A', () => {
  const b = { ...START, aktiv: 'B', gut_B: '1' };
  const r1 = grubStart(null, b);
  assert.equal(r1.steuer, 'sicherung');
  assert.equal(r1.ziel, 'B');
  const r2 = grubStart({ aktiv: 'B' }, null);  // ohne Kennzeichen tvs_env gilt die Datei als ungültig
  assert.equal(r2.steuer, 'keine');
  assert.equal(r2.ziel, 'A');
  assert.equal(r2.modus, 'normal');
});

test('beschädigte Systempartition (Kernel nicht lesbar): sofort auf die gültige Partition, sonst Stillstand', () => {
  const r = grubStart({ ...START, aktiv: 'B', gut_B: '1' }, undefined, { A: true, B: false });
  assert.equal(r.ziel, 'A');
  assert.equal(r.env.rueckfall, '2');
  assert.equal(r.keinSystem, false);
  const p = grubStart({ ...START, probe: 'B', probe_rest: '3' }, undefined, { A: true, B: false });
  assert.equal(p.ziel, 'A');
  assert.equal(p.env.probe, '');
  assert.equal(p.env.rueckfall, '1');
  const k = grubStart({ ...START }, undefined, { A: false, B: false });
  assert.equal(k.keinSystem, true, 'ohne startfähiges System kein automatischer Start');
  // Auch ohne lesbares A und ohne gültiges B: Stillstand statt Schleife
  assert.equal(grubStart({ ...START }, undefined, { A: false, B: true }).keinSystem, true);
});

test('Kernelzeilen: nur lesend, init fest, Panikverhalten und Watchdog aus der Startlogik', () => {
  const zeilen = GRUB.split('\n').filter((z) => z.trim().startsWith('linux '));
  assert.equal(zeilen.length, 2);
  for (const z of zeilen) {
    assert.match(z, /\(hd0,msdos\$teil\)\/boot\/bzImage root=\/dev\/vda\$teil ro /);
    assert.match(z, / init=\/sbin\/init /);
    assert.match(z, / tvs\.slot=\$ziel /);
  }
  assert.match(zeilen[0], / panic=\$panik .* tvs\.modus=\$modus .* tvs\.wache=\$wache_an /);
  assert.match(zeilen[1], / panic=0 .*tvs\.modus=wiederherstellung .*tvs\.wache=0 /);
});
test('Partitionen: Steuerung, System A, System B gleich groß, Daten zuletzt', () => {
  const teile = [...GENIMAGE.matchAll(/partition ([\w-]+) \{([^}]*)\}/g)]
    .filter(([, , rumpf]) => !/in-partition-table = "no"/.test(rumpf)).map(([, name, rumpf]) => ({ name, rumpf }));
  assert.deepEqual(teile.map((t) => t.name), ['steuerung', 'system-a', 'system-b', 'daten']);
  assert.match(teile[1].rumpf, /size = 96M/);
  assert.match(teile[2].rumpf, /size = 96M/);
  assert.doesNotMatch(teile[2].rumpf, /image =/, 'System B ist anfangs leer');
  assert.match(DEFCONFIG, /^BR2_TARGET_ROOTFS_EXT2_SIZE="96M"$/m);
  assert.match(teile[0].rumpf, /image = "steuerung.ext4"/);
});

test('Profil, GRUB und Partitionen nennen dieselben Geräte', () => {
  assert.equal(PROFIL.get('update'), 'ab-grub');
  assert.equal(PROFIL.get('update.steuerung'), '/dev/vda1');
  assert.equal(PROFIL.get('update.system.A'), '/dev/vda2');
  assert.equal(PROFIL.get('update.system.B'), '/dev/vda3');
  assert.equal(PROFIL.get('speicher.geraet'), '/dev/vda4');
  assert.match(DEFCONFIG, /^BR2_TARGET_GRUB2_BOOT_PARTITION="hd0,msdos1"$/m);
  assert.match(DEFCONFIG, /^BR2_TARGET_GRUB2_BUILTIN_MODULES_PC="[^"]*\bloadenv\b[^"]*"$/m);
  assert.match(DEFCONFIG, /post-image\.sh support\/scripts\/genimage\.sh/);
});

test('Aktualisierungshelfer schreibt nie die Datenpartition und setzt den Probestart zuletzt', () => {
  assert.doesNotMatch(UPDATE, /speicher\.geraet/);
  const i = UPDATE.indexOf('installiere() {');
  const rumpf = UPDATE.slice(i, UPDATE.indexOf('\n}\n', i));
  // Ab S3 vergleicht nutzdaten_pruefe die Prüfsumme der Nutzdaten (auch für die Wiederherstellung)
  assert.match(UPDATE, /nutzdaten_pruefe\(\) \{\n[^}]*\[ "\$ist" = "\$soll" \] \|\| abbruch update_pruefsumme/);
  const pruefen = rumpf.indexOf('nutzdaten_pruefe');
  const schreiben = rumpf.indexOf('of="$geraet"');
  const kontrolle = rumpf.indexOf('abbruch update_kontrollfehler');
  const probe = rumpf.indexOf('env_setze "probe=$ziel"');
  assert.ok(pruefen > 0 && schreiben > pruefen && kontrolle > schreiben && probe > kontrolle,
    'Reihenfolge: Medium prüfen, schreiben, Partition prüfen, erst dann Probestart');
  assert.match(rumpf, /ziel=\$\(anderer "\$aktiv"\)/);
  // Nach außen nie PID 1 außerhalb des Geräts
  assert.match(UPDATE, /neustart\(\) \{ if \[ -n "\$\{TVS_NEUSTART:-\}" \]/);
});

test('jeder Fehlergrund des Helfers und der Wiedergabe hat einen Text', () => {
  const gruende = new Set([...UPDATE.matchAll(/abbruch (update_\w+)/g)].map((m) => m[1]));
  assert.ok(gruende.size >= 8);
  const video = lies(OS, 'oberflaeche', 'hal', 'video_ffmpeg.c');
  for (const m of video.matchAll(/"(medien_\w+)"/g)) gruende.add(m[1]);
  for (const n of ['flach', 'glas', 'milchglas', 'raum', 'update_abbruch']) gruende.add(n);
  for (const g of gruende) assert.ok(textschluessel.has(g), `Text fehlt: ${g}`);
});

test('Testmedien: jede Datei hat einen eigenen Ton, Fehlerfälle sind dabei', () => {
  const av = lies(OS, 'oberflaeche', 'medien', 'erzeuge-av.sh');
  const toene = [...av.matchAll(/sine=frequency=(\d+)/g)].map((m) => Number(m[1]));
  assert.deepEqual(toene, [1000, 440, 660]);
  for (const d of ['film-mpeg4-aac.mp4', 'clip-mjpeg-mp2.avi', 'musik-flac.flac', 'defekt-abgeschnitten.mp4', 'nur-untertitel.mkv']) {
    assert.match(av, new RegExp(d.replace('.', '\\.')));
  }
  assert.match(lies(OS, 'oberflaeche', 'medien', 'erzeuge.py'), /unbekannt\.mp4/);
  // Der Testton der Oberfläche (440, 660, 880 Hz) bleibt von den Filmtönen unterscheidbar.
  assert.doesNotMatch(av, /frequency=880/);
});

test('Darstellungsstufen: Effekte nur nach Probezeichnung, Grenze wie in den Abnahmen', () => {
  const a = lies(OS, 'oberflaeche', 'app', 'ansichten.c');
  assert.match(a, /#define GRENZE_MS 100/);
  assert.match(a, /lv_snapshot_take\(probe/);
  assert.match(a, /hoechste = !kann\.deckkraft \? 0 : !kann\.unschaerfe \? 1 : !\(kann\.schatten && kann\.transformation\) \? 2 : 3;/);
  assert.match(a, /if\(s > hoechste\) s = hoechste;/);
  assert.match(lies(OS, 'oberflaeche', 'lv_conf.h'), /#define LV_USE_SNAPSHOT 1/);
});

test('Einstellungen: Format mit Prüfsumme, Sicherung, Übernahme aus 0.7.0', () => {
  const e = lies(OS, 'oberflaeche', 'app', 'einstellungen.c');
  assert.match(e, /#define FORMAT 2/);
  assert.match(e, /#define SICHERUNG "einstellungen\.alt"/);
  assert.match(e, /TVS_EINST_FORMAT1/);
  for (const k of ['sprache', 'schrift', 'lautstaerke', 'darstellung', 'netz.modus', 'netz.adresse', 'netz.gateway', 'netz.dns']) {
    assert.match(e, new RegExp(`"${k.replace('.', '\\.')}`), k);
  }
});

test('Signatur: Prüfung vor jedem Schreibzugriff, etablierte Bibliothek, nur Testschlüssel im Projekt', () => {
  // Ab S3 steht die Prüfung des Manifests in manifest_pruefe (auch für die Wiederherstellung); installiere ruft sie
  // als Erstes auf. Reihenfolge: Signatur (vor allen Angaben), Rückschritt, erst dann schreiben.
  const rumpfVon = (f) => { const i = UPDATE.indexOf(`${f}() {`); assert.ok(i >= 0, f); return UPDATE.slice(i, UPDATE.indexOf('\n}\n', i)); };
  const pruef = rumpfVon('manifest_pruefe');
  const rumpf = rumpfVon('installiere');
  const signatur = pruef.indexOf('$SIGNATUR pruefe "$SCHLUESSEL" "$MANIFEST"');
  assert.ok(signatur > 0 && signatur < pruef.indexOf('kv geraet'), 'Signatur vor den Angaben des Manifests');
  const aufruf = rumpf.indexOf('manifest_pruefe system');
  const rueckschritt = rumpf.indexOf('abbruch update_rueckschritt');
  const ersteSchreib = Math.min(...['env_setze', 'of="$geraet"'].map((s) => rumpf.indexOf(s)));
  assert.ok(aufruf > 0 && rueckschritt > aufruf && ersteSchreib > rueckschritt, 'Reihenfolge: Signatur, Rückschritt, erst dann schreiben');
  assert.ok(rumpf.indexOf('nutzdaten_pruefe') < ersteSchreib, 'Prüfsumme der Nutzdaten vor dem ersten Schreiben');
  assert.match(pruef, /TVS-UPDATE-1\) abbruch update_unsigniert/);
  const c = lies(OS, 'oberflaeche', 'dienste', 'signatur.c');
  assert.match(c, /#include <sodium\.h>/);
  assert.match(c, /crypto_sign_verify_detached\(/);
  assert.match(DEFCONFIG, /^BR2_PACKAGE_LIBSODIUM=y$/m);
  const schluessel = lies(BOARD, 'rootfs-overlay', 'etc', 'tvs', 'update-schluessel');
  assert.match(schluessel, /^schluessel=[0-9a-f]{64}$/m);
  assert.match(schluessel, /TESTSCHLUESSEL/);
  // Kein privater Schlüssel im Projekt
  const dateien = execFileSync('git', ['ls-files', 'os'], { cwd: WURZEL, encoding: 'utf8' }).split('\n').filter(Boolean);
  for (const d of dateien) {
    if (/\.(png|wav|gz)$/.test(d)) continue;
    assert.doesNotMatch(readFileSync(join(WURZEL, d), 'latin1'), /BEGIN (ENCRYPTED )?PRIVATE KEY/, d);
  }
});

test('Watchdog: Treiber, Gerät im Emulator, Dienst, Puls der Oberfläche, Profilwerte', () => {
  const frag = lies(BOARD, 'linux.fragment');
  assert.match(frag, /^CONFIG_I6300ESB_WDT=y$/m);
  assert.match(frag, /^# CONFIG_WATCHDOG_NOWAYOUT is not set$/m);
  assert.match(lies(OS, 'bauhost', 'qemu-lauf.sh'), /-device i6300esb -action watchdog=reset/);
  const s08 = lies(BOARD, 'rootfs-overlay', 'etc', 'init.d', 'S08wache');
  assert.match(s08, /tvs\\\.wache=0/);
  assert.match(s08, /\/usr\/sbin\/tvs-wache/);
  assert.match(lies(OS, 'oberflaeche', 'app', 'main.c'), /puls\(\);/);
  const w = lies(OS, 'oberflaeche', 'dienste', 'wache.c');
  assert.match(w, /WDIOC_KEEPALIVE/);
  assert.match(w, /helfer\(update, "wache", grund, 10\)/);
  for (const k of ['wache.zeit_s', 'wache.start_s', 'wache.puls_max_s', 'wache.gesund_s', 'wache.gesund_lang_s']) {
    assert.ok(Number(PROFIL.get(k)) > 0, k);
  }
  // Die Oberfläche muss vor Ablauf der Startfrist bereit sein, die Hardware-Zeit liegt über dem Pulsabstand.
  assert.ok(Number(PROFIL.get('wache.zeit_s')) > Number(PROFIL.get('wache.puls_max_s')) / 2);
  const mk = lies(OS, 'br2-external', 'package', 'tvs-oberflaeche', 'tvs-oberflaeche.mk');
  assert.match(mk, /usr\/sbin\/tvs-wache/);
  assert.match(mk, /usr\/bin\/tvs-signatur/);
});