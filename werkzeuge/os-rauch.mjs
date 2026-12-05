// Rauchtest eines frisch gebauten Abbilds (vor einer Abnahme): Start, Watchdog, Gesundmeldung, Latenzfelder.
//   node werkzeuge/os-rauch.mjs [--arch x86_64|aarch64] [--lauf NAME]
// Ergebnis nur auf der Konsole und im Laufordner; zählt nicht als Abnahme.
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { WURZEL } from '../src/kern/katalog.js';
import { Lauf, Maschine } from './os-abnahme.mjs';

const { values } = parseArgs({ options: { arch: { type: 'string', default: 'x86_64' }, lauf: { type: 'string' } } });
const arm = values.arch === 'aarch64';
const dist = join(WURZEL, 'dist', 'os', '0.8.0', ...(arm ? ['aarch64'] : []));
const lauf = new Lauf(values.lauf ?? `rauch-${values.arch}-${Date.now()}`, { version: '0.8.0', abbild: join(dist, 'disk.img') });
const m = new Maschine(lauf, 'rauch', { ram: 512, schicht: lauf.schicht('rauch'), ...(arm ? { firmware: dist } : {}) });
try {
  await m.start();
  const s = await m.warteAuf('start', () => true, 400000);
  console.log('start', JSON.stringify(s));
  const b = await m.warteAuf('bereit', () => true, 400000);
  console.log('bereit', JSON.stringify(b));
  console.log('wache', JSON.stringify(m.ereignisse().find((e) => e.name === 'wache')?.daten));
  console.log('bootlader', /TVS-(GRUB|UBOOT)[^\n]*/.exec(m.text())?.[0]);
  if (arm) console.log('signatur', /Verifying Hash Integrity[^\n]*/.exec(m.text())?.[0]);
  await m.sende('right');
  console.log('latenz', JSON.stringify(await m.warteAuf('latenz', () => true, 30000)));
  await m.foto('rauch');
  console.log('gesund', JSON.stringify(await m.warteAuf('update', (d) => d.ereignis === 'gesund', 90000)));
  console.log('mess', JSON.stringify(await m.warteAuf('mess', (d) => d.gast_cpu_prozent !== undefined, 30000)));
} catch (e) {
  console.log('FEHLER', e.message);
  console.log(m.text().split('\n').slice(-40).join('\n'));
  process.exitCode = 1;
} finally {
  await m.beenden();
}
