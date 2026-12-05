import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = fileURLToPath(new URL('../../', import.meta.url));
const EXE = process.platform === 'win32' ? 'adb.exe' : 'adb';
const PORT = '5137';
// Keine echte Kennung: der Server nimmt damit kein einziges USB-Gerät an.
export const OHNE_USB = 'tvsmarttv-kein-usb-geraet';
// Würden den Server umlenken, ein Ziel vorgeben oder weitere Schlüssel laden.
const FREMD = ['ADB_SERVER_SOCKET', 'ANDROID_ADB_SERVER_ADDRESS', 'ANDROID_SERIAL', 'ADB_VENDOR_KEYS'];

export function findeAdb(env = process.env) {
  if (env.TV_SMARTTV_ADB) return env.TV_SMARTTV_ADB;
  const eigen = join(WURZEL, '.toolchain', 'sdk', 'platform-tools', EXE);
  return existsSync(eigen) ? eigen : null;
}

// Eigener Server, kein automatisches Verbinden mit Geräten im Netz.
// KEINE eigene Schlüsselablage: adb lädt trotz ANDROID_USER_HOME den Schlüssel aus dem Benutzerprofil.
export function adbUmgebung(env = process.env) {
  return {
    ...Object.fromEntries(Object.entries(env).filter(([name]) => !FREMD.includes(name.toUpperCase()))),
    ANDROID_ADB_SERVER_PORT: PORT,
    ANDROID_USER_HOME: join(WURZEL, '.toolchain', 'android-home'),
    ADB_MDNS_AUTO_CONNECT: '0',
  };
}

// Ein adb-Server meldet sich mit dem persönlichen Schlüssel bei allem an, was er findet.
// Deshalb: nur ein Server, der kein USB-Gerät annimmt. Läuft ein anderer, wird nichts ausgeführt.
export function istBeschraenkt(prozesse) {
  const server = prozesse.split('\n').map((z) => z.trim())
    .filter((z) => /\bserver\b/.test(z) && new RegExp(`tcp:(?:[^ ]+:)?${PORT}(?: |$)`).test(z));
  return server.length === 1 && server[0].includes(`--one-device ${OHNE_USB}`);
}

function liesProzesse() {
  const windows = process.platform === 'win32';
  const [exe, argumente] = windows
    ? [join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-Command',
        "Get-CimInstance Win32_Process -Filter \"Name='adb.exe'\" | ForEach-Object { $_.CommandLine }"]]
    : ['ps', ['-A', '-o', 'args']];
  return new Promise((fertig, fehler) => {
    execFile(exe, argumente, { timeout: 20000, windowsHide: true, encoding: 'utf8' },
      (e, stdout) => (e ? fehler(new Error(`adb-Server nicht prüfbar: ${e.message}`)) : fertig(stdout.replace(/\r/g, ''))));
  });
}

let geprueft = false;
export async function sichereServer() {
  const start = await starteAdb(['--one-device', OHNE_USB, 'start-server']);
  if (start.code !== 0) throw new Error(`adb-Server startet nicht: ${start.stderr.trim()}`);
  // Nur ein frisch gestarteter Server schreibt auf stderr, dann und beim ersten Mal wird nachgesehen.
  if (geprueft && !start.stderr) return;
  geprueft = false;
  if (!istBeschraenkt(await liesProzesse())) {
    throw new Error(`Auf Port ${PORT} läuft ein adb-Server ohne USB-Sperre. Er wird nicht benutzt.`);
  }
  geprueft = true;
}

export async function adb(argumente, optionen) {
  await sichereServer();
  return starteAdb(argumente, optionen);
}

function starteAdb(argumente, { timeout = 30000, binaer = false } = {}) {
  const exe = findeAdb();
  if (!exe) return Promise.reject(new Error('adb fehlt. werkzeuge/toolchain-einrichten.ps1 richtet es ein.'));
  return new Promise((fertig, fehler) => {
    execFile(
      exe,
      argumente,
      { env: adbUmgebung(), timeout, windowsHide: true, encoding: 'buffer', maxBuffer: 600 * 1024 ** 2 },
      (e, stdout, stderr) => {
        if (e?.killed) return fehler(new Error(`adb: Zeitüberschreitung bei ${argumente.join(' ')}`));
        if (e && typeof e.code !== 'number') return fehler(e);
        return fertig({
          code: e?.code ?? 0,
          stdout: binaer ? stdout : stdout.toString('utf8').replace(/\r/g, ''),
          stderr: stderr.toString('utf8').replace(/\r/g, ''),
        });
      },
    );
  });
}

// Die Verbindungsart ergibt sich aus der Seriennummer, die adb vergibt.
export function verbindungsart(serial) {
  if (/^emulator-\d+$/.test(serial)) return 'emulator';
  if (serial.includes('_adb-tls-connect._tcp')) return 'wlan-debugging';
  if (/^.+:\d+$/.test(serial)) return 'netzwerk';
  return 'usb';
}

export function parseGeraete(text) {
  const liste = [];
  for (const zeile of text.split('\n')) {
    const m = /^(\S+)\s+(device|offline|unauthorized|authorizing|connecting|recovery|sideload|bootloader)(?:\s|$)/.exec(zeile.trim());
    if (m) liste.push({ ziel: m[1], zustand: m[2], verbindung: verbindungsart(m[1]) });
  }
  return liste;
}
