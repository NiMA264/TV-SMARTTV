// Einziger Dateizugang des Analysators. Öffnet ausschließlich lesend.
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { crc32 } from 'node:zlib';

const BLOCK = 4 * 1024 ** 2;

export function oeffne(pfad) {
  const fd = openSync(pfad, 'r');
  const info = fstatSync(fd);
  if (!info.isFile()) {
    closeSync(fd);
    throw new Error('Bitte eine Datei angeben.');
  }
  const groesse = info.size;

  // Außerhalb der Datei gibt es null, Formatprüfer können also nicht überlaufen.
  function lies(ab, laenge) {
    if (!Number.isSafeInteger(ab) || !Number.isSafeInteger(laenge) || ab < 0 || laenge < 0 || ab + laenge > groesse || laenge > 2 * BLOCK) {
      return null;
    }
    const b = Buffer.alloc(laenge);
    let n = 0;
    while (n < laenge) {
      const m = readSync(fd, b, n, laenge - n, ab + n);
      if (!m) return null;
      n += m;
    }
    return b;
  }

  function* bloecke(ab = 0, laenge = groesse - ab, schritt = BLOCK) {
    for (let p = 0; p < laenge; p += schritt) {
      const b = lies(ab + p, Math.min(schritt, laenge - p));
      if (!b) return;
      yield { ab: ab + p, b };
    }
  }

  function pruefsumme(ab, laenge) {
    if (!Number.isSafeInteger(laenge) || laenge < 0 || ab < 0 || ab + laenge > groesse) return null;
    let c = 0;
    for (const { b } of bloecke(ab, laenge)) c = crc32(b, c);
    return c >>> 0;
  }

  return { groesse, lies, bloecke, pruefsumme, schliesse: () => closeSync(fd) };
}
