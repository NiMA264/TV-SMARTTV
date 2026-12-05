// Baut die webOS-App und verpackt sie mit LGs offiziellem CLI: node werkzeuge/webos-bauen.mjs
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WURZEL, ladeKatalog } from '../src/kern/katalog.js';
import { baueSeite, projektversion } from '../src/runtime-bauen.js';

const CLI = join(WURZEL, '.toolchain', 'webos-cli', 'node_modules', '@webos-tools', 'cli', 'bin', 'ares-package.js');
const QUELLE = join(WURZEL, 'apps', 'webos');
const sha256 = (b) => createHash('sha256').update(b).digest('hex');

export function baueApp(ziel, version = projektversion()) {
  const adapter = ladeKatalog().adapter.get('webos');
  const info = JSON.parse(readFileSync(join(QUELLE, 'appinfo.json'), 'utf8'));
  mkdirSync(ziel, { recursive: true });
  writeFileSync(join(ziel, 'appinfo.json'), `${JSON.stringify({ ...info, version }, null, 2)}\n`);
  for (const bild of [info.icon, info.largeIcon]) copyFileSync(join(QUELLE, bild), join(ziel, bild));
  writeFileSync(join(ziel, 'index.html'), baueSeite({
    version,
    tasten: adapter.runtime.tasten,
    skript: readFileSync(join(adapter.ordner, 'runtime.js'), 'utf8'),
  }));
  return info.id;
}

// Ein IPK ist ein ar-Archiv. Der Simulator soll genau dessen Inhalt starten.
export function entpackeIpk(datei, ziel) {
  const b = readFileSync(datei);
  if (b.toString('latin1', 0, 8) !== '!<arch>\n') throw new Error('Kein IPK');
  let p = 8;
  while (p + 60 <= b.length) {
    const name = b.toString('latin1', p, p + 16).trim().replace(/\/$/, '');
    const laenge = Number(b.toString('latin1', p + 48, p + 58).trim());
    if (name === 'data.tar.gz') {
      mkdirSync(ziel, { recursive: true });
      const archiv = join(ziel, 'data.tar.gz');
      writeFileSync(archiv, b.subarray(p + 60, p + 60 + laenge));
      const tar = process.platform === 'win32' ? join(process.env.windir, 'System32', 'tar.exe') : 'tar';
      execFileSync(tar, ['-xf', archiv, '-C', ziel]);
      return join(ziel, 'usr', 'palm', 'applications');
    }
    p += 60 + laenge + (laenge % 2);
  }
  throw new Error('IPK ohne data.tar.gz');
}

export function baue(ausgabe = join(WURZEL, 'dist', 'webos'), version = projektversion()) {
  if (!existsSync(CLI)) throw new Error('webOS CLI fehlt: node werkzeuge/toolchain-webos.mjs cli');
  const tmp = mkdtempSync(join(tmpdir(), 'tvsmart-webos-'));
  try {
    const app = join(tmp, 'app');
    const id = baueApp(app, version);
    mkdirSync(ausgabe, { recursive: true });
    execFileSync(process.execPath, [CLI, '--check', app], { encoding: 'utf8' });
    execFileSync(process.execPath, [CLI, app, '--outdir', ausgabe], { encoding: 'utf8' });
    const datei = join(ausgabe, `${id}_${version}_all.ipk`);

    // Das CLI schreibt Zeitstempel ins Archiv. Verglichen wird deshalb der Inhalt.
    const inhalt = join(entpackeIpk(datei, join(tmp, 'pruefung')), id);
    for (const name of readdirSync(app)) {
      if (sha256(readFileSync(join(app, name))) !== sha256(readFileSync(join(inhalt, name)))) {
        throw new Error(`IPK-Inhalt weicht ab: ${name}`);
      }
    }
    return {
      datei, id, version,
      bytes: statSync(datei).size,
      sha256: sha256(readFileSync(datei)),
      inhalt: sha256(Buffer.concat(readdirSync(app).sort().map((n) => readFileSync(join(app, n))))),
    };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = baue();
  console.log(`${r.datei}  ${r.bytes} Bytes  SHA-256 ${r.sha256}`);
  const tmp = mkdtempSync(join(tmpdir(), 'tvsmart-webos2-'));
  try {
    if (baue(tmp).inhalt !== r.inhalt) throw new Error('Zweiter Bau mit anderem Inhalt');
    console.log(`Zweiter Bau inhaltsgleich  Inhalt-SHA-256 ${r.inhalt}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
