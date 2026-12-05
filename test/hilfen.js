import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { WURZEL, ladeKatalog } from '../src/kern/katalog.js';
import { TORE } from '../src/kern/schema.js';

export function tempordner(t) {
  const dir = mkdtempSync(join(tmpdir(), 'tvsmart-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

export function schreibe(datei, wert) {
  mkdirSync(dirname(datei), { recursive: true });
  writeFileSync(datei, typeof wert === 'string' ? wert : JSON.stringify(wert));
}

export function kopieDerDaten(t) {
  const dir = tempordner(t);
  const pfade = { plattformen: join(dir, 'plattformen'), daten: join(dir, 'data') };
  cpSync(join(WURZEL, 'plattformen'), pfade.plattformen, { recursive: true });
  cpSync(join(WURZEL, 'data'), pfade.daten, { recursive: true });
  return pfade;
}

export function cli(argumente, { input = '', env = {} } = {}) {
  return spawnSync(process.execPath, [join(WURZEL, 'src', 'cli.js'), ...argumente], {
    input, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 30000,
  });
}

// Vollständig erfundene Plattform und Gerät, bei denen alles belegt ist.
export function fertig() {
  const basis = ladeKatalog();
  const adapter = {
    schema: 1,
    id: 'testos',
    name: 'Test OS',
    quellen: {
      doku: { art: 'herstellerdoku', fundstelle: 'Testdoku' },
      frei: { art: 'herstellerfreigabe', fundstelle: 'Testfreigabe' },
    },
    methoden: [{
      id: 'sideload', name: 'Sideload', modus: 'app', transporte: ['lan'], beleg: 'dokumentiert',
      startbildschirm: 'bleibt', grund: 'Test', quellen: ['doku'], installer: 'installation.js',
    }],
    runtime: { art: 'keine' },
  };
  const geraet = {
    schema: 1, id: 'test', marke: 'Test', modell: 'MODELL100', board: 'TP.TEST123', firmware: '1.10',
    quellen: { t: { art: 'geraetetest', fundstelle: 'Protokoll' } },
    plattform: { id: 'testos', quelle: 't' },
    anschluesse: { lan: { status: 'vorhanden', quelle: 't' } },
    tore: Object.fromEntries(Object.keys(TORE).map((k) => [k, { status: 'bestanden', belege: ['t'] }])),
    installationstests: [{ plattform: 'testos', methode: 'sideload', transport: 'lan', status: 'bestanden', belege: ['t'] }],
  };
  return {
    ...basis,
    adapter: new Map([...basis.adapter, ['testos', adapter]]),
    geraete: [geraet],
    familien: [],
    testAdapter: adapter,
    testGeraet: geraet,
  };
}

export const exakt = () => ({ marke: 'test', modell: 'MODELL100', board: 'TP.TEST123', firmware: '1.10' });
