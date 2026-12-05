// Impressum und Datenschutzhinweis aus data/rechtliches.json (einzige Quelle der Anbieterangaben).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WURZEL } from './katalog.js';

export const ladeRechtliches = (datei = join(WURZEL, 'data', 'rechtliches.json')) => JSON.parse(readFileSync(datei, 'utf8'));

export function rechtstext(r = ladeRechtliches()) {
  return [
    'Impressum', `  ${r.anbieter}`, `  ${r.zeile}`, '',
    'Datenschutz', `  ${r.datenschutz}`, `  Vollständiger Text: ${r.volltext}`,
  ].join('\n');
}
