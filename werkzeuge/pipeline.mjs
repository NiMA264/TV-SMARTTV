// Eine Pipeline für APK und IPK, mit strikt getrennten Kanälen.
//   node werkzeuge/pipeline.mjs test
//   node werkzeuge/pipeline.mjs release --schluesselspeicher PFAD --alias NAME --oeffentlich vertrauen/release-NAME.pem
// Der Releasebau fragt das Passwort im Terminal des Besitzers ab. Es gibt keine Passwortdatei.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative, resolve, isAbsolute, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { KANAELE, ladeSchluessel, liesPaket, pruefeAppPaket } from '../src/installation/paket.js';
import { WURZEL } from '../src/kern/katalog.js';
import { projektversion } from '../src/runtime-bauen.js';
import * as android from './android-bauen.mjs';
import { projektrechte } from './rechte.mjs';
import * as webos from './webos-bauen.mjs';

const git = (...a) => execFileSync('git', ['-C', WURZEL, ...a], { encoding: 'utf8' }).trim();
const sha = (b) => createHash('sha256').update(b).digest('hex');

export function imProjekt(pfad, wurzel = WURZEL) {
  const r = relative(wurzel, resolve(pfad));
  return !isAbsolute(r) && r !== '..' && !r.startsWith(`..${sep}`);
}

// Reine Prüfung, damit jede Sperre einzeln testbar ist.
export function releaseSperren(l) {
  const s = [];
  if (!l.terminal) s.push('Kein interaktives Terminal: Releases werden nicht unbeaufsichtigt signiert');
  if (!l.sauber) s.push('Arbeitsbaum ist nicht sauber');
  if (!l.getaggt) s.push(`HEAD trägt nicht das Tag v${l.version}`);
  if (!l.speicher || !l.alias) s.push('Schlüsselspeicher und Alias fehlen');
  else if (!l.speicherAusserhalb) s.push('Der Releaseschlüssel darf nicht im Projekt liegen');
  if (!l.releaseAnker) s.push('Kein vertrauen/release-*.pem hinterlegt');
  if (l.rechte !== true) s.push('Projekt ist für andere Konten änderbar oder die Rechte sind nicht prüfbar');
  if (l.ausgabeVorhanden) s.push('Diese Releaseversion ist schon gebaut und wird nicht überschrieben');
  return s;
}

function signiereIpk(paket, version, signierer, w) {
  const manifest = {
    schema: 1, art: 'app', plattform: 'webos', app: paket.id, version: android.versionscode(version),
    versionsname: version, kanal: signierer.kanal, sha256: sha(readFileSync(paket.datei)), inhalt_sha256: paket.inhalt,
  };
  writeFileSync(`${paket.datei}.manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);
  android.signiereManifest(`${paket.datei}.manifest.json`, `${paket.datei}.manifest.sig`, signierer, w);
}

// vertrauen und basis nur für eine Releaseprobe: Wegwerfschlüssel und Ausgabe außerhalb des Projekts.
export function baueKanal({ kanal, signierer, version = projektversion(), commit, sauber, vertrauen, basis: probeBasis }) {
  if (!KANAELE.includes(kanal) || signierer.kanal !== kanal) throw new Error('Kanal und Signierer passen nicht zusammen');
  const probe = android.istProbe(signierer);
  if (signierer.probe && !probe) throw new Error('Eine Releaseprobe braucht einen Wegwerfschlüssel außerhalb des Projekts');
  if ((vertrauen || probeBasis) && !probe) throw new Error('Eigener Vertrauensordner und Ausgabeort nur für eine Releaseprobe');
  if (probe && (!vertrauen || !probeBasis || imProjekt(vertrauen) || imProjekt(probeBasis))) {
    throw new Error('Eine Releaseprobe schreibt und vertraut nur außerhalb des Projekts');
  }
  const w = android.werkzeuge();
  const tmp = mkdtempSync(join(tmpdir(), 'tvsmart-pipeline-'));
  try {
    const aus = { androidtv: join(tmp, 'androidtv'), webos: join(tmp, 'webos') };
    const apk = android.baue(version, aus.androidtv, w, signierer);
    const ipk = webos.baue(aus.webos, version);
    signiereIpk(ipk, version, signierer, w);

    let reproduzierbar = null;
    if (kanal === 'test') {
      const apk2 = android.baue(version, join(tmp, 'a2'), w, signierer);
      const ipk2 = webos.baue(join(tmp, 'w2'), version);
      if (apk2.sha256 !== apk.sha256 || ipk2.inhalt !== ipk.inhalt) throw new Error('Zweiter Bau weicht ab');
      reproduzierbar = { apk: 'bytegleich', ipk: 'inhaltsgleich, Zeitstempel im Archiv' };
    }

    const schluessel = ladeSchluessel(vertrauen);
    for (const [plattform, datei] of [['androidtv', apk.datei], ['webos', ipk.datei]]) {
      const r = pruefeAppPaket(liesPaket(datei), { plattform, schluessel, kanal });
      if (r.fehler) throw new Error(`${plattform}: ${r.fehler}`);
    }

    // Erst wenn alles geprüft ist, verlässt etwas den Arbeitsordner.
    const basis = probe ? probeBasis : kanal === 'test' ? join(WURZEL, 'dist') : join(WURZEL, 'dist', 'release', version);
    const dateien = [];
    for (const [plattform, ordner] of Object.entries(aus)) {
      mkdirSync(join(basis, plattform), { recursive: true });
      for (const name of readdirSync(ordner).sort()) {
        copyFileSync(join(ordner, name), join(basis, plattform, name));
        dateien.push({ datei: `${plattform}/${name}`, sha256: sha(readFileSync(join(ordner, name))) });
      }
    }
    const bericht = {
      version, kanal, commit, arbeitsbaum_sauber: sauber,
      unsigniert_apk_sha256: apk.unsigniert, ipk_inhalt_sha256: ipk.inhalt,
      reproduzierbar, dateien,
      releaseprobe: probe,
      geraete_getestet: false,
      hinweis: 'Ein Bau ist weder eine Installation noch eine Gerätefreigabe.',
    };
    const datei = join(basis, `pipeline-${kanal}-${version}.json`);
    writeFileSync(datei, `${JSON.stringify(bericht, null, 2)}\n`);
    return { datei, bericht };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

async function hauptprogramm() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { schluesselspeicher: { type: 'string' }, alias: { type: 'string' }, oeffentlich: { type: 'string' } },
  });
  const kanal = positionals[0];
  if (!KANAELE.includes(kanal)) throw new Error('Kanal angeben: test oder release');
  const version = projektversion();
  const commit = git('rev-parse', 'HEAD');
  const sauber = git('status', '--porcelain') === '';

  let signierer = android.testsignierer();
  if (kanal === 'release') {
    const { schluesselspeicher: speicher, alias } = values;
    const anker = readdirSync(join(WURZEL, 'vertrauen')).filter((f) => /^release-.+\.pem$/.test(f));
    const gewaehlt = values.oeffentlich ? basename(values.oeffentlich) : '';
    const sperren = releaseSperren({
      version, sauber,
      terminal: process.stdin.isTTY === true && process.stdout.isTTY === true,
      getaggt: git('tag', '--points-at', 'HEAD').split(/\r?\n/).includes(`v${version}`),
      speicher, alias,
      speicherAusserhalb: Boolean(speicher) && existsSync(speicher) && !imProjekt(speicher),
      releaseAnker: anker.includes(gewaehlt),
      rechte: (await projektrechte()).sicher,
      ausgabeVorhanden: existsSync(join(WURZEL, 'dist', 'release', version)),
    });
    if (sperren.length) {
      console.log(`RELEASE GESPERRT\n${sperren.map((s) => `- ${s}`).join('\n')}`);
      process.exitCode = 1;
      return;
    }
    signierer = { kanal, speicher: resolve(speicher), alias, passwort: null, oeffentlich: join(WURZEL, 'vertrauen', gewaehlt) };
  }

  const r = baueKanal({ kanal, signierer, version, commit, sauber });
  console.log(`${kanal.toUpperCase()} ${version}`);
  for (const d of r.bericht.dateien) console.log(`${d.sha256}  ${d.datei}`);
  console.log(`${r.datei}\n${r.bericht.hinweis}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await hauptprogramm();
