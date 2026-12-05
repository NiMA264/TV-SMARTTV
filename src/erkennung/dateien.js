// Firmware- und Exportdateien lesen. Es wird nichts geschrieben, ausgeführt oder entpackt.
// Übernommen werden nur Kennungen, denn Exporte enthalten teils WLAN-Passwörter und Seriennummern.
import { createHash } from 'node:crypto';
import { closeSync, openSync, readSync, readdirSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';

const GRENZEN = { dateien: 200, bytes: 1024 ** 3, gesamt: 4 * 1024 ** 3, tiefe: 6, block: 8 * 1024 ** 2 };
const UEBERLAPP = 512;
// Optionale Endungen (".PB801") brauchen Platz bis zum Blockrand. Muss kleiner als UEBERLAPP / 2 sein.
const RAND = 64;
const MAX_KENNUNGEN = 100;

function durchsuche(puffer, katalog, funde, { anfang, ende }) {
  const texte = [puffer.toString('latin1'), puffer.toString('utf16le'), puffer.subarray(1).toString('utf16le')];
  for (const text of texte) {
    for (const [art, muster] of katalog.kennungen.muster) {
      for (const treffer of text.matchAll(muster)) {
        if (!treffer[0]) continue;
        // Was einen Blockrand berührt, kann abgeschnitten sein. Der Überlapp liefert es vollständig.
        if (!anfang && treffer.index === 0) continue;
        if (!ende && treffer.index + treffer[0].length > text.length - RAND) continue;
        if (funde.kennungen.size < MAX_KENNUNGEN) funde.kennungen.set(`${art}:${treffer[0]}`, { art, wert: treffer[0] });
      }
    }
    const klein = text.toLowerCase();
    for (const a of katalog.adapter.values()) {
      for (const m of a.erkennung?.dateien ?? []) {
        if (klein.includes(m.toLowerCase())) funde.signale.add(m);
      }
    }
  }
  for (const f of katalog.kennungen.formate) {
    const treffer = f.nurAmAnfang ? anfang && puffer.subarray(0, f.bytes.length).equals(f.bytes) : puffer.includes(f.bytes);
    if (treffer) funde.kennungen.set(`Format:${f.name}`, { art: 'Format', wert: f.name });
  }
}

const neueFunde = () => ({ kennungen: new Map(), signale: new Set() });
const alsListe = (f) => ({ kennungen: [...f.kennungen.values()], signale: [...f.signale] });

export function findeKennungen(puffer, katalog) {
  const funde = neueFunde();
  durchsuche(puffer, katalog, funde, { anfang: true, ende: true });
  return alsListe(funde);
}

function liesDatei(pfad, bytes, katalog, blockgroesse) {
  const fd = openSync(pfad, 'r');
  try {
    const hash = createHash('sha256');
    const funde = neueFunde();
    let rest = Buffer.alloc(0);
    let gelesen = 0;
    do {
      const block = Buffer.alloc(Math.min(blockgroesse, bytes - gelesen));
      const n = readSync(fd, block, 0, block.length, gelesen);
      if (!n && gelesen < bytes) throw new Error('Datei wurde während des Lesens verändert');
      const teil = block.subarray(0, n);
      hash.update(teil);
      const fenster = Buffer.concat([rest, teil]);
      durchsuche(fenster, katalog, funde, { anfang: gelesen === 0, ende: gelesen + n >= bytes });
      rest = fenster.subarray(Math.max(0, fenster.length - UEBERLAPP));
      gelesen += n;
    } while (gelesen < bytes);
    return { sha256: hash.digest('hex'), ...alsListe(funde) };
  } finally {
    closeSync(fd);
  }
}

export function analysiereDateien(start, katalog, eigeneGrenzen = {}) {
  const g = { ...GRENZEN, ...eigeneGrenzen };
  const info = statSync(start);
  const dateien = [];
  const ausgelassen = [];
  let summe = 0;

  const lies = (pfad, name) => {
    try {
      const bytes = statSync(pfad).size;
      if (bytes > g.bytes || summe + bytes > g.gesamt) {
        ausgelassen.push({ name, grund: 'Größengrenze erreicht' });
        return;
      }
      summe += bytes;
      dateien.push({ name, bytes, ...liesDatei(pfad, bytes, katalog, g.block) });
    } catch {
      ausgelassen.push({ name, grund: 'nicht lesbar' });
    }
  };

  const gehe = (pfad, tiefe) => {
    let eintraege;
    try {
      eintraege = readdirSync(pfad, { withFileTypes: true });
    } catch (e) {
      if (tiefe === 0) throw e;
      ausgelassen.push({ name: relative(start, pfad), grund: 'nicht lesbar' });
      return;
    }
    for (const e of eintraege) {
      if (e.name === 'System Volume Information' || e.name.toUpperCase() === '$RECYCLE.BIN') continue;
      const voll = join(pfad, e.name);
      const name = relative(start, voll);
      if (dateien.length >= g.dateien) {
        ausgelassen.push({ name, grund: `mehr als ${g.dateien} Dateien` });
        return;
      }
      if (e.isDirectory()) {
        if (tiefe < g.tiefe) gehe(voll, tiefe + 1);
        else ausgelassen.push({ name, grund: 'zu tief verschachtelt' });
      } else if (e.isFile()) {
        lies(voll, name);
      } else {
        ausgelassen.push({ name, grund: 'Verknüpfung oder Sonderdatei' });
      }
    }
  };

  if (info.isDirectory()) gehe(start, 0);
  else if (info.isFile()) lies(start, basename(start));
  else throw new Error('Bitte eine Datei oder einen Ordner angeben.');

  return { dateien, ausgelassen };
}

export const signaleAus = (analyse) =>
  analyse.dateien.flatMap((d) => d.signale.map((wert) => ({ kanal: 'dateien', wert })));
