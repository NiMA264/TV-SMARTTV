// Paketprüfung für App-Pakete. Das Manifest bindet an Plattform, App und Version.
// Ob das Paket zum Gerät passt, entscheidet danach der Adapter.
import { createHash, createPublicKey, verify } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { WURZEL } from '../kern/katalog.js';

const MAX_PAKET = 512 * 1024 ** 2;
const MIN_RSA_BIT = 3072;

export const KANAELE = ['test', 'release'];

// Der Kanal eines Schlüssels steht im Dateinamen: vertrauen/<kanal>-<name>.pem. Alles andere zählt nicht.
export function ladeSchluessel(ordner = join(WURZEL, 'vertrauen')) {
  if (!existsSync(ordner)) return [];
  return readdirSync(ordner).flatMap((f) => {
    const kanal = KANAELE.find((k) => f.startsWith(`${k}-`) && f.endsWith('.pem'));
    return kanal ? [{ kanal, pem: readFileSync(join(ordner, f), 'utf8') }] : [];
  });
}

// <datei>, <datei>.manifest.json und <datei>.manifest.sig liegen nebeneinander.
export function liesPaket(datei) {
  if (statSync(datei).size > MAX_PAKET) throw new Error('Paket größer als 512 MB');
  return {
    daten: readFileSync(datei),
    manifest: readFileSync(`${datei}.manifest.json`),
    signatur: readFileSync(`${datei}.manifest.sig`),
  };
}

// Der Aufrufer nennt den Kanal, den er annimmt. Er muss zum Schlüssel und zum signierten Manifest passen.
export function pruefeAppPaket(paket, { plattform, schluessel, kanal }) {
  const { daten, manifest, signatur } = paket ?? {};
  if (![daten, manifest, signatur].every(Buffer.isBuffer)) return { fehler: 'Paket, Manifest oder Signatur fehlt' };
  if (!schluessel?.length) return { fehler: 'Kein vertrauenswürdiger Signaturschlüssel hinterlegt' };

  if (!KANAELE.includes(kanal)) return { fehler: 'Signaturkanal nicht angegeben' };

  const kanaeleJe = new Map();
  const eintraege = [];
  for (const s of schluessel) {
    if (!KANAELE.includes(s?.kanal)) continue;
    try {
      const key = createPublicKey(s.pem);
      const id = key.export({ type: 'spki', format: 'der' }).toString('base64');
      kanaeleJe.set(id, (kanaeleJe.get(id) ?? new Set()).add(s.kanal));
      eintraege.push({ kanal: s.kanal, key });
    } catch {
      // Unlesbare Schlüssel zählen nicht.
    }
  }
  if ([...kanaeleJe.values()].some((k) => k.size > 1)) return { fehler: 'Derselbe Schlüssel steht in Test und Release' };

  const gueltig = eintraege.some(({ kanal: von, key }) => {
    if (von !== kanal) return false;
    try {
      if (key.asymmetricKeyType !== 'rsa' || key.asymmetricKeyDetails.modulusLength < MIN_RSA_BIT) return false;
      return verify('sha256', manifest, key, signatur);
    } catch {
      return false;
    }
  });
  if (!gueltig) return { fehler: `Signatur ungültig für den Kanal ${kanal}` };

  let m;
  try {
    m = JSON.parse(manifest.toString('utf8'));
  } catch {
    return { fehler: 'Manifest unlesbar' };
  }
  if (m?.schema !== 1 || m.art !== 'app') return { fehler: 'Manifest ist kein App-Manifest' };
  if (m.kanal !== kanal) return { fehler: 'Manifest passt nicht: kanal' };
  if (m.plattform !== plattform) return { fehler: 'Manifest passt nicht: plattform' };
  if (typeof m.app !== 'string' || !Number.isSafeInteger(m.version) || m.version < 1) {
    return { fehler: 'Manifest ohne gültige App oder Version' };
  }
  if (m.sha256 !== createHash('sha256').update(daten).digest('hex')) return { fehler: 'Prüfsumme stimmt nicht' };
  return { fehler: null, manifest: m };
}
