// USB-Installationsadapter: je dokumentiertes Verfahren ein Eintrag (data/nachruestung/adapter.json) mit Aufruf,
// Paketanforderungen und Wiederherstellungsweg samt Quelle und Guete. Aktivierbar ist ein Adapter nur, wenn
//   - er ein fremdes System installiert (art "fremdsystem"; ein Herstellerupdate nimmt nur Originalfirmware an,
//     ein App-Weg installiert nur eine App),
//   - Aufruf, Paketanforderungen und Wiederherstellung belastbar belegt sind (Herstellerdokument, Guete A),
//   - ein Geraetetest den Weg bestaetigt.
// Signatursperren werden nie umgangen: ein Verfahren, das nur signierte Herstellerpakete annimmt, bleibt gesperrt.
// Marken und Verfahren stehen nur in den Daten.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WURZEL } from '../kern/katalog.js';
import { BELASTBAR } from '../kern/schema.js';

export const STARTARTEN = {
  automatisch: 'automatischer USB-Start (die Firmware erkennt das Medium selbst)',
  manuell: 'manueller USB-Start (Tastenkombination, Menü oder Servicemenü)',
  unbekannt: 'Startart nicht belegt',
};
export const ARTEN = {
  herstellerupdate: 'offizielle Firmwareaktualisierung (nur Originalsoftware des Herstellers)',
  app: 'App-Installation (kein Betriebssystem)',
  fremdsystem: 'Installation eines fremden Betriebssystems',
};

const text = (x) => typeof x === 'string' && x.trim() !== '';
function pruefeAdapter(a) {
  const f = [];
  if (!text(a?.id) || !text(a?.name)) f.push('id oder name fehlt');
  if (!ARTEN[a?.art]) f.push(`${a?.id}: art unbekannt`);
  if (!STARTARTEN[a?.start]) f.push(`${a?.id}: start unbekannt`);
  for (const teil of ['aufruf', 'paket', 'wiederherstellung']) {
    const t = a?.[teil];
    if (!t || !text(t.text)) f.push(`${a?.id}: ${teil} fehlt`);
    else if (t.quelle !== null && (!text(t.quelle?.art) || !text(t.quelle?.fundstelle) || !text(t.quelle?.guete))) f.push(`${a?.id}: ${teil}.quelle unvollständig`);
  }
  return f;
}

export function ladeAdapter(datei = join(WURZEL, 'data', 'nachruestung', 'adapter.json')) {
  const j = JSON.parse(readFileSync(datei, 'utf8').replace(/^﻿/, ''));
  const fehler = [];
  const liste = [];
  for (const a of j.adapter ?? []) {
    const f = pruefeAdapter(a);
    if (f.length) fehler.push(...f);
    else liste.push(a);
  }
  return { adapter: liste, fehler };
}

const belastbar = (quelle) => Boolean(quelle) && BELASTBAR.includes(quelle.art) && quelle.guete === 'A';

// Ob ein Adapter ein fremdes System installieren darf, mit allen Gruenden dagegen.
export function aktivierbar(a, { geraetetest = false } = {}) {
  const gruende = [];
  if (!a) return { ok: false, gruende: ['Kein Installationsadapter für dieses Gerät'] };
  if (a.art !== 'fremdsystem') gruende.push(`${ARTEN[a.art]}: installiert kein fremdes System`);
  if (!belastbar(a.aufruf?.quelle)) gruende.push('Aufrufverfahren nicht belastbar belegt');
  if (!belastbar(a.paket?.quelle)) gruende.push('Paketanforderungen nicht belastbar belegt');
  if (!belastbar(a.wiederherstellung?.quelle)) gruende.push('Wiederherstellungsweg nicht belastbar belegt');
  if (!geraetetest) gruende.push('kein Gerätetest dieses Weges');
  return { ok: gruende.length === 0, gruende, start: a.start };
}

let geladen = null;
export function adapterNach(id) {
  geladen ??= ladeAdapter().adapter;
  return geladen.find((a) => a.id === id) ?? null;
}
