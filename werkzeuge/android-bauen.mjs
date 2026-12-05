// Baut die Android-TV-App ohne Gradle und ohne Netz, bytegleich wiederholbar.
//   node werkzeuge/android-bauen.mjs                     Version aus package.json
//   node werkzeuge/android-bauen.mjs --version 0.4.1     z. B. für den Update-Test
//   node werkzeuge/android-bauen.mjs --schluessel-erzeugen   einmalig: lokaler Testschlüssel
//   node werkzeuge/android-bauen.mjs --pruefen           zweimal bauen und vergleichen
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import vm from 'node:vm';
import { WURZEL } from '../src/kern/katalog.js';
import { baueSeite } from '../src/runtime-bauen.js';
import { liesGeheimnis, schreibeGeheimnis } from './geheimnis.mjs';
import { liesZip, schreibeZip } from './zip.mjs';

export const MIN_SDK = 21;
export const ZIEL_SDK = 35;
const PAKET = 'tvsmarttv.app';
const APP = join(WURZEL, 'apps', 'androidtv');

const lock = JSON.parse(readFileSync(new URL('./toolchain.lock.json', import.meta.url), 'utf8')).bau;
const programme = process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)';
const sha = (b) => createHash('sha256').update(b).digest('hex');

export function werkzeuge() {
  const jdk = process.env.TV_SMARTTV_JDK ?? join(programme, 'Android', 'openjdk', `jdk-${lock.jdk}`);
  const sdk = process.env.TV_SMARTTV_SDK ?? join(programme, 'Android', 'android-sdk');
  const bt = join(sdk, 'build-tools', lock.build_tools);
  const w = {
    java: join(jdk, 'bin', 'java.exe'),
    javac: join(jdk, 'bin', 'javac.exe'),
    keytool: join(jdk, 'bin', 'keytool.exe'),
    aapt2: join(bt, 'aapt2.exe'),
    zipalign: join(bt, 'zipalign.exe'),
    d8: join(bt, 'lib', 'd8.jar'),
    apksigner: join(bt, 'lib', 'apksigner.jar'),
    androidJar: join(sdk, 'platforms', lock.plattform, 'android.jar'),
  };
  for (const [name, pfad] of Object.entries(w)) {
    if (!existsSync(pfad)) throw new Error(`Toolchain fehlt: ${name} (${pfad})`);
  }
  if (!readFileSync(join(jdk, 'release'), 'utf8').includes(`JAVA_VERSION="${lock.jdk}"`)) {
    throw new Error(`JDK ${lock.jdk} erwartet`);
  }
  for (const [name, summe] of Object.entries(lock.sha256 ?? {})) {
    if (sha(readFileSync(w[name])) !== summe) throw new Error(`Toolchain weicht von der Sperrdatei ab: ${name}`);
  }
  return w;
}

const lauf = (exe, args) => execFileSync(exe, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const dateien = (dir, endung) =>
  readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(endung)).map((f) => join(dir, f)).sort();

// Eine Quelle für alle Runtimes: Texte, Bereiche und Spalten kommen aus runtime/kern.js.
export function erzeugeTexte() {
  const kern = vm.runInNewContext(`${readFileSync(join(WURZEL, 'runtime', 'kern.js'), 'utf8')};TVS_KERN`);
  const j = (s) => JSON.stringify(s).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  const faelle = Object.entries(kern.texte).flatMap(([sprache, worte]) =>
    Object.entries(worte).map(([key, wert]) => `            case ${j(`${sprache}:${key}`)}:\n                return ${j(wert)};`));
  return `package tvsmarttv.app;

/** Erzeugt aus runtime/kern.js. Nicht von Hand ändern. */
final class Texte {
    static final String[] BEREICHE = {${Array.from(kern.bereiche, j).join(', ')}};
    static final String[] SPRACHEN = {${Array.from(kern.sprachen, j).join(', ')}};
    static final int SPALTEN = ${kern.spalten};

    private Texte() {
    }

    static String text(String sprache, String key) {
        switch (sprache + ":" + key) {
${faelle.join('\n')}
            default:
                return "en".equals(sprache) ? key : text("en", key);
        }
    }
}
`;
}

export function versionscode(version) {
  const m = /^(\d+)\.(\d{1,2})\.(\d{1,2})$/.exec(version);
  if (!m) throw new Error('Version als 1.2.3 angeben');
  return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
}

function schluesselpfade() {
  const dir = join(WURZEL, '.schluessel');
  return {
    dir, speicher: join(dir, 'test.p12'), passwort: join(dir, 'test.pass'), geheim: join(dir, 'test.pass.dpapi'),
    oeffentlich: join(WURZEL, 'vertrauen', 'test-app.pem'),
  };
}

// Wie das Passwort an keytool, apksigner und Signiere.java geht: DPAPI-Block -> nur im Speicher und in
// der Umgebung der Kindprozesse; alte Passwortdatei -> Datei; sonst Abfrage im Terminal.
export const UMGEBUNG = 'TVS_KS_PASS';
export function passwortZugang(s) {
  if (s.geheim) {
    return {
      env: { ...process.env, [UMGEBUNG]: liesGeheimnis(s.geheim) },
      apksigner: ['--ks-pass', `env:${UMGEBUNG}`], signiere: `env:${UMGEBUNG}`,
    };
  }
  if (s.passwort) return { env: process.env, apksigner: ['--ks-pass', `file:${s.passwort}`], signiere: s.passwort };
  return { env: process.env, apksigner: [], signiere: '-' };
}

function erzeugeSchluessel(w) {
  const k = schluesselpfade();
  if (existsSync(k.speicher)) throw new Error('Testschlüssel existiert bereits und wird nicht überschrieben');
  if (existsSync(k.geheim) || existsSync(k.passwort)) throw new Error('Passwort des Testschlüssels existiert bereits');
  mkdirSync(k.dir, { recursive: true });
  // Das Passwort entsteht im Speicher und liegt nur verschlüsselt (DPAPI) auf der Platte.
  schreibeGeheimnis(k.geheim, randomBytes(24).toString('hex'));
  execFileSync(w.keytool, [
    '-genkeypair', '-alias', 'tvsmarttv', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '10000',
    '-dname', 'CN=TV-SMARTTV Test', '-storetype', 'PKCS12', '-keystore', k.speicher, '-storepass:env', UMGEBUNG,
  ], { stdio: ['ignore', 'pipe', 'pipe'], env: passwortZugang({ geheim: k.geheim }).env });
}

// Eine Releaseprobe benutzt einen Wegwerfschlüssel im temporären Ordner, nie im Projekt.
// Nur sie darf im Releasekanal eine Passwortdatei haben; ein echter Release fragt im Terminal.
export function istProbe(s) {
  if (s?.probe !== true || s.kanal !== 'release' || !s.speicher) return false;
  const innen = (basis) => {
    const r = relative(basis, s.speicher);
    return r !== '' && !isAbsolute(r) && r !== '..' && !r.startsWith(`..${sep}`);
  };
  return innen(tmpdir()) && !innen(WURZEL);
}

// Nur der Testkanal hat ein hinterlegtes Passwort: bevorzugt als DPAPI-Block, übergangsweise als alte
// Klartextdatei (bis `node werkzeuge/schluessel-dpapi.mjs JA` umgestellt hat). Ohne beides fragen
// apksigner und Signiere.java im Terminal.
export function testsignierer() {
  const { speicher, passwort, geheim, oeffentlich } = schluesselpfade();
  if (existsSync(geheim)) return { kanal: 'test', alias: 'tvsmarttv', speicher, passwort: null, geheim, oeffentlich };
  return { kanal: 'test', alias: 'tvsmarttv', speicher, passwort, oeffentlich };
}

export function signiereManifest(manifest, signatur, s, w = werkzeuge()) {
  const pem = `${signatur}.pem`;
  try {
    const z = passwortZugang(s);
    const optionen = { encoding: 'utf8', stdio: z.signiere !== '-' ? ['ignore', 'pipe', 'pipe'] : 'inherit', env: z.env };
    execFileSync(w.java, [
      fileURLToPath(new URL('./Signiere.java', import.meta.url)), s.speicher, z.signiere, manifest, signatur, pem, s.alias,
    ], optionen);
    const neu = readFileSync(pem, 'utf8');
    // Nur der allererste Testbau legt einen Anker an. Einen Releaseanker legt der Besitzer an.
    if (s.kanal === 'test' && !existsSync(s.oeffentlich)) {
      mkdirSync(join(WURZEL, 'vertrauen'), { recursive: true });
      writeFileSync(s.oeffentlich, neu);
    } else if (readFileSync(s.oeffentlich, 'utf8').replace(/\r/g, '').trim() !== neu.trim()) {
      throw new Error(`Der Schlüssel passt nicht zum Vertrauensanker des Kanals ${s.kanal}`);
    }
  } finally {
    rmSync(pem, { force: true });
  }
}

export function baue(version, ziel, w = werkzeuge(), s = testsignierer()) {
  const code = versionscode(version);
  if (!existsSync(s.speicher)) throw new Error('Schlüssel fehlt. Testschlüssel: --schluessel-erzeugen');
  if (s.probe && !istProbe(s)) throw new Error('Eine Releaseprobe braucht einen Wegwerfschlüssel außerhalb des Projekts');
  if ((s.kanal === 'test' || istProbe(s)) !== Boolean(s.passwort || s.geheim)) throw new Error('Nur der Testkanal benutzt eine Passwortdatei');

  const tmp = mkdtempSync(join(tmpdir(), 'tvsmart-bau-'));
  try {
    const p = (name) => join(tmp, name);
    for (const d of ['gen', 'klassen', 'dex']) mkdirSync(p(d));
    writeFileSync(p('gen/Texte.java'), erzeugeTexte());

    lauf(w.aapt2, ['compile', '--dir', join(APP, 'res'), '-o', p('res.zip')]);
    lauf(w.aapt2, [
      'link', '-o', p('basis.apk'), '-I', w.androidJar, '--manifest', join(APP, 'AndroidManifest.xml'),
      '--min-sdk-version', String(MIN_SDK), '--target-sdk-version', String(ZIEL_SDK),
      '--version-code', String(code), '--version-name', version, p('res.zip'),
    ]);
    lauf(w.javac, [
      '-nowarn', '-Xlint:-options', '-encoding', 'UTF-8', '-source', '8', '-target', '8', '-g:none',
      '-bootclasspath', w.androidJar, '-d', p('klassen'),
      ...dateien(join(APP, 'java'), '.java'), p('gen/Texte.java'),
    ]);
    lauf(w.java, [
      '-cp', w.d8, 'com.android.tools.r8.D8', '--release', '--min-api', String(MIN_SDK), '--lib', w.androidJar,
      '--output', p('dex'), ...dateien(p('klassen'), '.class'),
    ]);

    const inhalt = liesZip(readFileSync(p('basis.apk')));
    const seite = baueSeite({
      version,
      webMedien: false,
      // Tasten fängt die Activity ab, die Seite bekommt sie über TVS_DRUECKE.
      tasten: {},
      skript: readFileSync(join(WURZEL, 'plattformen', 'androidtv', 'runtime.js'), 'utf8'),
    });
    inhalt.push({ name: 'assets/index.html', daten: Buffer.from(seite), ungepackt: false });
    inhalt.push({ name: 'classes.dex', daten: readFileSync(p('dex/classes.dex')), ungepackt: false });
    writeFileSync(p('roh.apk'), schreibeZip(inhalt));
    lauf(w.zipalign, ['-p', '-f', '4', p('roh.apk'), p('ausgerichtet.apk')]);

    const signiert = p('app.apk');
    const z = passwortZugang(s);
    execFileSync(w.java, [
      '-jar', w.apksigner, 'sign', '--ks', s.speicher, '--ks-key-alias', s.alias, ...z.apksigner,
      '--min-sdk-version', String(MIN_SDK), '--v1-signing-enabled', 'true', '--v2-signing-enabled', 'true',
      '--v3-signing-enabled', 'true', '--v4-signing-enabled', 'false', '--out', signiert, p('ausgerichtet.apk'),
    ], { encoding: 'utf8', stdio: z.apksigner.length ? ['ignore', 'pipe', 'pipe'] : 'inherit', env: z.env });
    lauf(w.java, ['-jar', w.apksigner, 'verify', '--min-sdk-version', String(MIN_SDK), signiert]);

    const apk = readFileSync(signiert);
    const manifest = {
      schema: 1, art: 'app', plattform: 'androidtv', app: PAKET, version: code, versionsname: version,
      min_sdk: MIN_SDK, ziel_sdk: ZIEL_SDK, kanal: s.kanal, sha256: sha(apk),
    };
    writeFileSync(p('manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    signiereManifest(p('manifest.json'), p('manifest.sig'), s, w);

    mkdirSync(ziel, { recursive: true });
    const datei = join(ziel, `tv-smarttv-androidtv-${version}.apk`);
    writeFileSync(datei, apk);
    writeFileSync(`${datei}.manifest.json`, readFileSync(p('manifest.json')));
    writeFileSync(`${datei}.manifest.sig`, readFileSync(p('manifest.sig')));
    return { datei, sha256: manifest.sha256, bytes: apk.length, version: code, unsigniert: sha(readFileSync(p('ausgerichtet.apk'))) };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({
    options: { version: { type: 'string' }, 'schluessel-erzeugen': { type: 'boolean' }, pruefen: { type: 'boolean' } },
  });
  const w = werkzeuge();
  if (values['schluessel-erzeugen']) erzeugeSchluessel(w);
  const version = values.version ?? JSON.parse(readFileSync(join(WURZEL, 'package.json'), 'utf8')).version;
  const r = baue(version, join(WURZEL, 'dist', 'androidtv'), w);
  console.log(`${relative(WURZEL, r.datei)}  ${r.bytes} Bytes  versionCode ${r.version}  SHA-256 ${r.sha256}`);
  if (values.pruefen) {
    const dir = mkdtempSync(join(tmpdir(), 'tvsmart-bau2-'));
    try {
      const zweite = baue(version, dir, w);
      if (zweite.sha256 !== r.sha256) throw new Error(`Nicht reproduzierbar: ${zweite.sha256}`);
      console.log('Zweiter Bau bytegleich');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}
