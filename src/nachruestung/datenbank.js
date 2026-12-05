// Lädt die Kompatibilitätsdatenbank (data/nachruestung/geraete/*.json). Fehlerhafte Einträge werden ausgeschlossen
// und gemeldet; sie können nie eine Freigabe erzeugen. Simulierte Einträge sind hier nicht zulässig.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { WURZEL } from '../kern/katalog.js';
import { pruefeEintrag } from './felder.js';

export function ladeDatenbank(ordner = join(WURZEL, 'data', 'nachruestung', 'geraete')) {
  const eintraege = new Map();
  const fehler = [];
  if (!existsSync(ordner)) return { eintraege, fehler };
  for (const name of readdirSync(ordner).filter((n) => n.endsWith('.json')).sort()) {
    const datei = join(ordner, name);
    try {
      if (statSync(datei).size > 256 * 1024) throw new Error('größer als 256 KB');
      const e = JSON.parse(readFileSync(datei, 'utf8').replace(/^﻿/, ''));
      const f = pruefeEintrag(e);
      if (!f.length && `${e.id}.json` !== name) f.push('Dateiname passt nicht zur id');
      if (!f.length && eintraege.has(e.id)) f.push('id doppelt');
      if (f.length) fehler.push({ datei: name, gruende: f });
      else eintraege.set(e.id, e);
    } catch (x) {
      fehler.push({ datei: name, gruende: [x.message] });
    }
  }
  return { eintraege, fehler };
}
