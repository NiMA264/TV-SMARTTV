// Bau mit Speicherwächter: startet os/bauhost/bauen.sh in der WSL-Distribution in einer eigenen Prozessgruppe,
// misst alle 30 s die vhdx und den freien Platz ihres Laufwerks und bricht den eigenen Bau sicher ab, bevor der
// Rahmen aus os/bauhost/speicherrahmen.conf überschritten würde. Beendet wird ausschließlich diese Prozessgruppe.
//   node werkzeuge/bau.mjs --name x86-1 [--arch x86_64|aarch64] [--ausgabe /opt/tvsmart/vollbau-0.8/x86-1]
//                          [--pruefbau] [--medien /opt/.../target/usr/share/tvs/medien] [--intervall 30]
//                          [--quelle /opt/tvsmart/quelle-0.8.0-HASH]  (Projektstand aus git archive statt Arbeitsordner)
// Ergebnis: docs/nachweise/VERSION/vollbau-MAJOR.MINOR/NAME-speicher.json (Verlauf, Spitze, Zuwachs, Abbruch).
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as warte } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { WURZEL } from '../src/kern/katalog.js';
import { leseRahmen, laufwerkFrei, pruefeRahmen } from './speicherrahmen.mjs';

const DISTRO = 'TVSMART-Bau';
const wsl = (p) => `/mnt/${p[0].toLowerCase()}${p.slice(2).replace(/\\/g, '/')}`;
const imWsl = (args) => execFileSync('wsl.exe', ['-d', DISTRO, '-u', 'root', '--', ...args], { encoding: 'utf8' });

// Befehlszeile für bauen.sh in eigener Sitzung; "exec" hält die PID der Gruppe gleich der gemeldeten.
// version: Systemversion für bauen.sh (TVS_VERSION, bestimmt den Zielordner dist/os/VERSION); ohne Angabe gilt
// die Vorgabe von bauen.sh.
export function baubefehl({ arch, ausgabe, pruefbau, medien, skript, version }) {
  const env = [`TVS_ARCH=${arch}`];
  if (version) {
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`unzulässige Version ${version}`);
    env.push(`TVS_VERSION=${version}`);
  }
  if (pruefbau) env.push('TVS_PRUEFBAU=1');
  if (medien) env.push(`TVS_MEDIEN_QUELLE=${medien}`);
  for (const w of [ausgabe, medien ?? '', skript]) if (/[^\w./-]/.test(w)) throw new Error(`unzulässiges Zeichen in ${w}`);
  return ['setsid', '--wait', 'sh', '-c', `echo "TVS-BAU-PGID $$"; exec env ${env.join(' ')} sh ${skript} ${ausgabe}`];
}

async function hauptprogramm() {
  const { values } = parseArgs({ options: {
    name: { type: 'string' }, arch: { type: 'string', default: 'x86_64' }, ausgabe: { type: 'string' },
    pruefbau: { type: 'boolean', default: false }, medien: { type: 'string' }, intervall: { type: 'string', default: '30' },
    version: { type: 'string', default: '0.8.0' }, quelle: { type: 'string' },
  } });
  if (!values.name || !/^[\w.-]+$/.test(values.name)) throw new Error('--name fehlt oder ungültig');
  if (!['x86_64', 'aarch64'].includes(values.arch)) throw new Error('--arch x86_64 oder aarch64');
  if (values.quelle && !/^\/opt\/tvsmart\/quelle-[\w.-]+$/.test(values.quelle)) throw new Error('--quelle muss /opt/tvsmart/quelle-... sein');
  const ausgabe = values.ausgabe ?? (values.arch === 'aarch64' ? '/opt/tvsmart/bau-aarch64' : '/opt/tvsmart/bau');
  if (!/^\d+\.\d+\.\d+$/.test(values.version)) throw new Error(`unzulässige Version ${values.version}`);
  // Nachweisordner je Stand (0.8.0 -> vollbau-0.8, 0.9.0 -> vollbau-0.9); 0.8.0 bleibt dadurch unverändert.
  const ordner = join(WURZEL, 'docs', 'nachweise', values.version, `vollbau-${values.version.split('.').slice(0, 2).join('.')}`);
  mkdirSync(ordner, { recursive: true });
  const ziel = join(ordner, `${values.name}-speicher.json`);
  if (existsSync(ziel)) throw new Error(`${ziel} existiert schon und wird nicht überschrieben`);
  if (values.pruefbau && imWsl(['sh', '-c', `test -e ${ausgabe} && echo ja || echo nein`]).trim() === 'ja') {
    throw new Error(`Prüfbau verlangt einen frischen Ordner, ${ausgabe} existiert schon`);
  }
  const r = leseRahmen();
  const start = pruefeRahmen(r);
  const verlauf = [{ t: new Date().toISOString(), vhdx: start.groesse, frei: start.frei }];
  console.log(`Rahmen ${r.rahmen / 1e9} GB, Reserve ${r.reserve / 1e9} GB; vhdx ${(start.groesse / 1e9).toFixed(2)} GB, frei ${(start.frei / 1e9).toFixed(1)} GB`);

  const befehl = baubefehl({ arch: values.arch, ausgabe, pruefbau: values.pruefbau, medien: values.medien, version: values.version, skript: values.quelle ? `${values.quelle}/os/bauhost/bauen.sh` : wsl(join(WURZEL, 'os', 'bauhost', 'bauen.sh')) });
  const proz = spawn('wsl.exe', ['-d', DISTRO, '-u', 'root', '--', ...befehl], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let pgid = null;
  let ausgabeText = '';
  const lies = (d) => {
    const s = String(d);
    ausgabeText += s;
    const m = /TVS-BAU-PGID (\d+)/.exec(ausgabeText);
    if (m && !pgid) { pgid = Number(m[1]); console.log(`Bau läuft, eigene Prozessgruppe ${pgid}`); }
    process.stdout.write(s.replace(/TVS-BAU-PGID \d+\n?/, ''));
  };
  proz.stdout.on('data', lies);
  proz.stderr.on('data', lies);
  let code = null;
  const ende = new Promise((f) => proz.on('exit', (c) => { code = c; f(c); }));
  let abbruch = null;
  const intervall = Number(values.intervall) * 1000;
  while (code === null) {
    await Promise.race([ende, warte(intervall)]);
    if (code !== null) break;
    let m;
    try { m = { groesse: statSync(r.vhdx).size, frei: laufwerkFrei(r.vhdx) }; } catch (e) { console.log(`Messung gescheitert: ${e.message}`); continue; }
    verlauf.push({ t: new Date().toISOString(), vhdx: m.groesse, frei: m.frei });
    try { pruefeRahmen(r, m); } catch (e) {
      abbruch = { zeit: new Date().toISOString(), grund: e.message, pgid };
      console.log(`ABBRUCH: ${e.message}`);
      if (pgid) {
        try { imWsl(['kill', '-TERM', '--', `-${pgid}`]); } catch { /* schon beendet */ }
        await Promise.race([ende, warte(60000)]);
        if (code === null) { try { imWsl(['kill', '-KILL', '--', `-${pgid}`]); } catch { /* schon beendet */ } }
      }
      await ende;
    }
  }
  const nachher = { groesse: statSync(r.vhdx).size, frei: laufwerkFrei(r.vhdx) };
  verlauf.push({ t: new Date().toISOString(), vhdx: nachher.groesse, frei: nachher.frei });
  const spitze = Math.max(...verlauf.map((v) => v.vhdx));
  const ergebnis = {
    name: values.name, arch: values.arch, ausgabe, pruefbau: values.pruefbau, rahmen_gb: r.rahmen / 1e9, reserve_gb: r.reserve / 1e9,
    exitcode: code, abbruch, vhdx_start_gb: start.groesse / 1e9, vhdx_ende_gb: nachher.groesse / 1e9, vhdx_spitze_gb: spitze / 1e9,
    zuwachs_gb: (nachher.groesse - start.groesse) / 1e9, frei_ende_gb: nachher.frei / 1e9, verlauf,
  };
  writeFileSync(ziel, `${JSON.stringify(ergebnis, null, 2)}\n`);
  console.log(`\nBau ${values.name}: Exitcode ${code}${abbruch ? ', ABGEBROCHEN (Speicherrahmen)' : ''}; vhdx ${ergebnis.vhdx_start_gb.toFixed(2)} -> ${ergebnis.vhdx_ende_gb.toFixed(2)} GB, Spitze ${ergebnis.vhdx_spitze_gb.toFixed(2)} GB. ${ziel}`);
  process.exitCode = abbruch ? 3 : code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await hauptprogramm();
