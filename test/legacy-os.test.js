// Legacy-System: Profil gegen Hardware-Abstraktion, Neutralität des Kerns, Sicherheitsgrenzen des Abbilds.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { WURZEL } from '../src/kern/katalog.js';

const OS = join(WURZEL, 'os');
const BOARD = join(OS, 'br2-external', 'board', 'tvsmart-qemu');
const lies = (...p) => readFileSync(join(...p), 'utf8');
const quellen = (ordner) => readdirSync(join(OS, 'oberflaeche', ordner)).filter((f) => /\.[ch]$/.test(f))
  .map((f) => ({ datei: `${ordner}/${f}`, text: lies(OS, 'oberflaeche', ordner, f) }));
const KERN = [...quellen('app'), ...quellen('hal')];
const SCHNITTSTELLEN = ['anzeige', 'eingabe', 'audio', 'netz', 'speicher', 'video', 'bootloader', 'update', 'bsp'];

function profil(datei) {
  const p = new Map();
  for (const z of lies(datei).split('\n')) {
    const t = z.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    p.set(t.slice(0, i), t.slice(i + 1));
  }
  return p;
}
const PROFIL = profil(join(BOARD, 'rootfs-overlay', 'etc', 'tvs', 'profil.conf'));

// Umsetzungen, die die Oberfläche mitbringt: const tvs_<schnittstelle>_t tvs_x = { "art", ...
function umsetzungen() {
  const m = new Map(SCHNITTSTELLEN.map((s) => [s, new Set()]));
  for (const { text } of quellen('hal')) {
    for (const t of text.matchAll(/const tvs_(\w+)_t tvs_\w+ = \{\s*"([\w-]+)"/g)) m.get(t[1])?.add(t[2]);
  }
  return m;
}

test('das Profil wählt für jede Schnittstelle eine vorhandene Umsetzung', () => {
  const vorhanden = umsetzungen();
  for (const s of SCHNITTSTELLEN) {
    assert.ok(PROFIL.has(s), `Profil nennt ${s} nicht`);
    assert.ok(vorhanden.get(s).has(PROFIL.get(s)), `${s}=${PROFIL.get(s)} ist nicht umgesetzt`);
  }
});

test('jede Tastenzuordnung im Profil nennt eine bekannte Funktion', () => {
  const funktionen = [...lies(OS, 'oberflaeche', 'hal', 'profil.c').matchAll(/"(\w+)"/g)].map((m) => m[1]);
  const tasten = [...PROFIL].filter(([k]) => k.startsWith('taste.'));
  assert.ok(tasten.length >= 10);
  for (const [k, v] of tasten) {
    assert.match(k, /^taste\.\d+$/);
    assert.ok(funktionen.includes(v), `${k}=${v}`);
  }
  for (const f of ['hoch', 'runter', 'links', 'rechts', 'ok', 'zurueck', 'start', 'seite_vor', 'seite_zurueck', 'menue']) {
    assert.ok(tasten.some(([, v]) => v === f), `keine Taste für ${f}`);
  }
});

test('der Kern der Oberfläche nennt keine Geräte, Emulatoren oder Treiber', () => {
  const verboten = /qemu|bochs|virtio|vda\d|sda\d|eth0|intel|hda|ps\/2|x86|orion|dyon|mstar|mediatek|realtek|amlogic|novatek|hisilicon/i;
  for (const { datei, text } of KERN) {
    const ohneKommentar = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(ohneKommentar, verboten, datei);
  }
});

test('jeder benutzte Text ist auf Deutsch und Englisch vorhanden', () => {
  const texte = lies(OS, 'oberflaeche', 'app', 'texte.c');
  const eintraege = new Map([...texte.matchAll(/\{ "(\w+)", \{ "([^"]*)",\s*"([^"]*)" \} \}/g)].map((m) => [m[1], [m[2], m[3]]]));
  const benutzt = new Set();
  for (const { text } of KERN) for (const m of text.matchAll(/tx\("(\w+)"\)/g)) benutzt.add(m[1]);
  for (const m of lies(OS, 'oberflaeche', 'app', 'ansichten.c').matchAll(/(?:frage|titel)\W*\("?(\w+)"/g)) benutzt.add(m[1]);
  for (const k of ['medien', 'netzwerk', 'einstellungen', 'system', 'neustart', 'ausschalten', 'frage_neustart']) benutzt.add(k);
  for (const k of benutzt) {
    if (!eintraege.has(k)) continue;
    const [de, en] = eintraege.get(k);
    assert.ok(de && en, k);
  }
  assert.deepEqual([...benutzt].filter((k) => !eintraege.has(k) && !['A', 'normal'].includes(k)), []);
});

test('Abbild: kein Anmelden, keine Shell, System nur lesend', () => {
  const defconfig = lies(OS, 'br2-external', 'configs', 'tvsmart_qemu_x86_64_defconfig');
  assert.match(defconfig, /^# BR2_TARGET_ENABLE_ROOT_LOGIN is not set$/m);
  assert.match(defconfig, /^# BR2_TARGET_GENERIC_GETTY is not set$/m);
  assert.match(defconfig, /^# BR2_TARGET_GENERIC_REMOUNT_ROOTFS_RW is not set$/m);
  assert.doesNotMatch(defconfig, /DROPBEAR|OPENSSH|TELNET|BR2_PACKAGE_BASH=y/);
  const inittab = lies(BOARD, 'rootfs-overlay', 'etc', 'inittab');
  assert.doesNotMatch(inittab, /getty|\/bin\/sh|askfirst/);
  const grub = lies(BOARD, 'grub.cfg');
  for (const z of grub.split('\n').filter((l) => l.trim().startsWith('linux '))) assert.match(z, / ro /);
  assert.match(lies(BOARD, 'rootfs-overlay', 'etc', 'init.d', 'S05daten'), /nosuid,nodev/);
  assert.match(defconfig, /^BR2_DOWNLOAD_FORCE_CHECK_HASHES=y$/m);
  assert.match(defconfig, /^BR2_REPRODUCIBLE=y$/m);
});

test('Testeingriffe nur über das Profil, mit fester Quelle', () => {
  assert.equal(PROFIL.get('klasse'), 'emulator');
  assert.equal(PROFIL.get('testeingriffe'), 'ja');
  assert.match(PROFIL.get('testeingriffe.quelle'), /^\/sys\/firmware\//);
  const bsp = lies(OS, 'oberflaeche', 'hal', 'system_linux.c');
  assert.match(bsp, /testeingriffe", ""\), "ja"/);
});

test('jedes heruntergeladene Fremdpaket hat eine Prüfsumme', () => {
  for (const paket of readdirSync(join(OS, 'br2-external', 'package'))) {
    const mk = lies(OS, 'br2-external', 'package', paket, `${paket}.mk`);
    if (/_SITE_METHOD = local/.test(mk)) continue;
    assert.match(lies(OS, 'br2-external', 'package', paket, `${paket}.hash`), /^sha256 {2}[0-9a-f]{64} {2}\S+$/m, paket);
  }
});
