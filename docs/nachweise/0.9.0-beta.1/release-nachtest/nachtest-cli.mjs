// Nachtest: Installer aus dem Releaseordner installiert die APK aus dem Releaseordner auf einem Emulator.
import { spawn } from 'node:child_process';
const [inst, aktion, ziel, paket] = process.argv.slice(2);
const args = [`${inst}/src/cli.js`, aktion, '--plattform', 'androidtv', '--ziel', ziel];
if (paket) args.push('--paket', paket);
const p = spawn(process.execPath, args, { cwd: inst, env: process.env });
let puffer = '';
let gesendet = false;
const lies = (d) => {
  const t = d.toString('utf8'); process.stdout.write(t); puffer += t;
  const m = /genau eingeben: (.+)\r?\n/.exec(puffer);
  if (m && !gesendet) { gesendet = true; p.stdin.write(`${m[1].trim()}\n`); }
};
p.stdout.on('data', lies); p.stderr.on('data', lies);
p.on('close', (c) => { console.log(`\n[exit ${c}]`); process.exitCode = c; });