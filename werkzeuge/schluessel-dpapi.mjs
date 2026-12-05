// Stellt das Passwort des Testschlüssels von Klartext (.schluessel/test.pass) auf DPAPI um.
//   node werkzeuge/schluessel-dpapi.mjs        zeigt nur den Zustand, ändert nichts
//   node werkzeuge/schluessel-dpapi.mjs JA     verschlüsselt, prüft, entfernt danach die Klartextdatei
// Reihenfolge: DPAPI-Block schreiben -> Block entschlüsseln und vergleichen -> Schlüsselspeicher mit dem
// entschlüsselten Passwort öffnen (keytool -list) -> erst dann test.pass löschen. Scheitert ein Schritt,
// bleibt test.pass unverändert und ein neuer Block wird wieder entfernt.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { WURZEL } from '../src/kern/katalog.js';
import { passwortZugang, UMGEBUNG, werkzeuge } from './android-bauen.mjs';
import { liesGeheimnis, schreibeGeheimnis } from './geheimnis.mjs';

export function umstellen(dir, keytool, { ja = false, log = console.log } = {}) {
  const k = { speicher: join(dir, 'test.p12'), passwort: join(dir, 'test.pass'), geheim: join(dir, 'test.pass.dpapi') };
  const zustand = { speicher: existsSync(k.speicher), klartext: existsSync(k.passwort), dpapi: existsSync(k.geheim) };
  log(`Schlüsselspeicher ${zustand.speicher ? 'vorhanden' : 'fehlt'}; Klartextdatei ${zustand.klartext ? 'vorhanden' : 'keine'}; DPAPI-Block ${zustand.dpapi ? 'vorhanden' : 'keiner'}`);
  if (!ja) return { ...zustand, geaendert: false };
  if (!zustand.speicher || !zustand.klartext) throw new Error('Nichts umzustellen: Schlüsselspeicher oder test.pass fehlt');
  if (zustand.dpapi) throw new Error('DPAPI-Block existiert schon; test.pass bleibt unberührt');

  const klar = readFileSync(k.passwort, 'utf8').trim();
  schreibeGeheimnis(k.geheim, klar);
  try {
    if (liesGeheimnis(k.geheim) !== klar) throw new Error('Entschlüsselter Block weicht ab');
    execFileSync(keytool, ['-list', '-storetype', 'PKCS12', '-keystore', k.speicher, '-storepass:env', UMGEBUNG],
      { stdio: ['ignore', 'pipe', 'pipe'], env: passwortZugang({ geheim: k.geheim }).env });
  } catch (e) {
    rmSync(k.geheim, { force: true });
    throw new Error(`Umstellung abgebrochen, test.pass unverändert: ${e.message}`);
  }
  rmSync(k.passwort);
  log('Umgestellt: Passwort nur noch als DPAPI-Block, Schlüsselspeicher damit geöffnet, test.pass entfernt.');
  return { speicher: true, klartext: false, dpapi: true, geaendert: true };
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}`) {
  try {
    const r = umstellen(join(WURZEL, '.schluessel'), werkzeuge().keytool, { ja: process.argv[2] === 'JA' });
    if (!r.geaendert && process.argv[2] !== 'JA') console.log('Ohne das Wort JA wird nichts geändert.');
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
