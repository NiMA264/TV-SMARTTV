// Richtet genau das ein, was in toolchain-webos.lock.json steht, alles in .toolchain.
//   node werkzeuge/toolchain-webos.mjs simulator --lizenz-akzeptiert
//   node werkzeuge/toolchain-webos.mjs cli
//   node werkzeuge/toolchain-webos.mjs testfirmware
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = fileURLToPath(new URL('../', import.meta.url));
const BASIS = join(WURZEL, '.toolchain');
const SPERRE = join(WURZEL, 'werkzeuge', 'toolchain-webos.lock.json');
const lock = JSON.parse(readFileSync(SPERRE, 'utf8'));
const sha256 = (b) => createHash('sha256').update(b).digest('hex');

async function hole(url, optionen) {
  const r = await fetch(url, optionen);
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${new URL(url).origin}${new URL(url).pathname}`);
  return r;
}

async function simulator() {
  if (!process.argv.includes('--lizenz-akzeptiert')) {
    throw new Error(`Bitte den Lizenzvertrag lesen (${lock.simulator.lizenztext}) und mit --lizenz-akzeptiert starten.`);
  }
  const ablage = join(BASIS, 'webos', 'downloads');
  mkdirSync(ablage, { recursive: true });
  writeFileSync(join(ablage, 'lizenz-angenommen.txt'),
    `${new Date().toISOString()} ${lock.simulator.lizenz}\n${lock.simulator.lizenztext}\n`);

  for (const p of lock.simulator.pakete) {
    const datei = join(ablage, p.datei);
    if (!existsSync(datei)) {
      // LG liefert nur über den Lizenzdialog im Browser, ein direkter Abruf bekommt eine leere Antwort.
      throw new Error(`Bitte ${p.datei} unter ${lock.simulator.lizenztext} herunterladen und nach ${ablage} legen.`);
    }
    if (statSync(datei).size !== p.bytes) throw new Error(`Größe falsch: ${p.datei}`);
    const summe = sha256(readFileSync(datei));
    if (p.sha256 && p.sha256 !== summe) throw new Error(`Prüfsumme falsch: ${p.datei}`);
    if (!p.sha256) {
      p.sha256 = summe;
      writeFileSync(SPERRE, `${JSON.stringify(lock, null, 2)}\n`);
    }
    const ordner = join(BASIS, 'webos', p.id);
    if (!existsSync(ordner)) {
      mkdirSync(ordner, { recursive: true });
      execFileSync(join(process.env.windir, 'System32', 'tar.exe'), ['-xf', datei, '-C', ordner]);
    }
    console.log(`geprüft: ${p.datei} ${summe}`);
  }
}

function cli() {
  const ordner = join(BASIS, 'webos-cli');
  const sperre = join(WURZEL, 'werkzeuge', 'webos-cli.package-lock.json');
  mkdirSync(ordner, { recursive: true });
  writeFileSync(join(ordner, 'package.json'),
    `${JSON.stringify({ name: 'webos-cli-lokal', private: true, dependencies: { [lock.cli.paket]: lock.cli.version } }, null, 2)}\n`);
  const bekannt = existsSync(sperre);
  if (bekannt) copyFileSync(sperre, join(ordner, 'package-lock.json'));

  const npm = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  execFileSync(process.execPath, [
    npm, bekannt ? 'ci' : 'install', '--ignore-scripts', '--no-audit', '--no-fund', '--save-exact',
    '--cache', join(BASIS, 'npm-cache'), '--registry', 'https://registry.npmjs.org/',
  ], { cwd: ordner, stdio: 'inherit' });

  const installiert = JSON.parse(readFileSync(join(ordner, 'package-lock.json'), 'utf8')).packages[`node_modules/${lock.cli.paket}`];
  if (installiert.integrity !== lock.cli.integrity) throw new Error('Integrität des webOS CLI stimmt nicht');
  if (!bekannt) copyFileSync(join(ordner, 'package-lock.json'), sperre);
  console.log(`geprüft: ${lock.cli.paket} ${installiert.version}`);
}

async function testfirmware() {
  const ablage = join(BASIS, 'testfirmware');
  mkdirSync(ablage, { recursive: true });
  for (const p of lock.testfirmware.pakete) {
    const datei = join(ablage, p.datei);
    const vorhanden = existsSync(datei);
    const daten = vorhanden ? readFileSync(datei) : Buffer.from(await (await hole(lock.testfirmware.basis + p.datei)).arrayBuffer());
    if (sha256(daten) !== p.sha256) throw new Error(`Prüfsumme falsch: ${p.datei}`);
    if (!vorhanden) writeFileSync(datei, daten, { flag: 'wx' });
    console.log(`geprüft: ${p.datei}`);
  }
}

const aufgabe = { simulator, cli, testfirmware }[process.argv[2]];
if (!aufgabe) throw new Error('simulator, cli oder testfirmware angeben');
await aufgabe();
