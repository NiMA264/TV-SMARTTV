// Startet einen isolierten Android-TV-Emulator aus .toolchain: node werkzeuge/emulator.mjs 34|23
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { adbUmgebung, sichereServer } from '../plattformen/androidtv/adb.js';
import { WURZEL } from '../src/kern/katalog.js';

const GERAETE = {
  34: { port: 5580, ram: 2048, breite: 1920, hoehe: 1080, dichte: 320 },
  23: { port: 5582, ram: 1536, breite: 1280, hoehe: 720, dichte: 213 },
};

const api = process.argv[2];
const g = GERAETE[api];
if (!g) throw new Error(`API angeben: ${Object.keys(GERAETE).join(' oder ')}`);

const basis = join(WURZEL, '.toolchain');
const sdk = join(basis, 'sdk');
const avdHome = join(basis, 'avd');
const name = `tvsmarttv_api${api}`;
const avd = join(avdHome, `${name}.avd`);
if (!existsSync(join(sdk, 'emulator', 'emulator.exe'))) throw new Error('Zuerst werkzeuge/toolchain-einrichten.ps1 ausführen');

for (const dir of [avd, join(sdk, 'platforms'), join(basis, 'android-home')]) mkdirSync(dir, { recursive: true });
writeFileSync(join(avdHome, `${name}.ini`), `avd.ini.encoding=UTF-8\npath=${avd}\ntarget=android-${api}\n`);

const einstellungen = {
  'AvdId': name,
  'avd.ini.displayname': name,
  'PlayStore.enabled': 'no',
  'abi.type': 'x86',
  'hw.cpu.arch': 'x86',
  'hw.cpu.ncore': 4,
  'hw.ramSize': g.ram,
  'hw.lcd.width': g.breite,
  'hw.lcd.height': g.hoehe,
  'hw.lcd.density': g.dichte,
  'hw.dPad': 'yes',
  'hw.keyboard': 'yes',
  'hw.mainKeys': 'yes',
  'hw.initialOrientation': 'landscape',
  'hw.screen': 'no-touch',
  'hw.camera.back': 'none',
  'hw.camera.front': 'none',
  'hw.gps': 'no',
  'hw.sdCard': 'no',
  'hw.gpu.enabled': 'yes',
  'hw.gpu.mode': 'swiftshader_indirect',
  'disk.dataPartition.size': '2G',
  'image.sysdir.1': `system-images/android-${api}/android-tv/x86/`,
  'tag.id': 'android-tv',
  'tag.display': 'Android TV',
  'target': `android-${api}`,
};
writeFileSync(join(avd, 'config.ini'), Object.entries(einstellungen).map(([k, v]) => `${k}=${v}\n`).join(''));

// Der Emulator würde sonst selbst einen adb-Server ohne USB-Sperre starten.
await sichereServer();
const kind = spawn(
  join(sdk, 'emulator', 'emulator.exe'),
  ['-avd', name, '-port', String(g.port), '-no-window', '-no-audio', '-no-boot-anim', '-no-snapshot', '-no-metrics', '-gpu', 'swiftshader_indirect'],
  {
    env: { ...adbUmgebung(), ANDROID_HOME: sdk, ANDROID_SDK_ROOT: sdk, ANDROID_AVD_HOME: avdHome },
    stdio: 'inherit',
  },
);
kind.on('exit', (code) => { process.exitCode = code ?? 1; });
