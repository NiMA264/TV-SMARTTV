// Lädt Adapter und Datenbank. Ein defekter Eintrag wird ausgeschlossen und gemeldet,
// er legt das Programm nicht lahm und kann nie eine Freigabe erzeugen.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pruefeAdapter, pruefeFamilie, pruefeGeraet, pruefeHardware, pruefeHersteller, pruefeTransporte } from './schema.js';
import { normalisiere } from './text.js';

export const WURZEL = fileURLToPath(new URL('../../', import.meta.url));
const MAX_JSON = 1024 * 1024;

function liesJson(datei) {
  if (statSync(datei).size > MAX_JSON) throw new Error('größer als 1 MB');
  return JSON.parse(readFileSync(datei, 'utf8').replace(/^﻿/, ''));
}

export function markenschluessel(katalog, marke) {
  const n = normalisiere(marke);
  return katalog.marken.get(n) ?? n;
}

export function ladeKatalog({
  plattformen = join(WURZEL, 'plattformen'),
  daten = join(WURZEL, 'data'),
} = {}) {
  const fehler = [];
  const melde = (datei, gruende) => {
    for (const grund of gruende) fehler.push({ datei, grund });
  };

  // Schließt alle Beteiligten einer Dublette aus, nicht nur den zweiten Eintrag.
  const eindeutig = (eintraege, schluessel, was) => {
    const gruppen = new Map();
    for (const e of eintraege) {
      for (const k of new Set(schluessel(e.wert))) gruppen.set(k, [...(gruppen.get(k) ?? []), e]);
    }
    const raus = new Set([...gruppen.values()].filter((g) => g.length > 1).flat());
    for (const e of raus) melde(e.datei, [`${was} doppelt`]);
    return eintraege.filter((e) => !raus.has(e));
  };

  const ordner = (name, pruefe) => {
    const pfad = join(daten, name);
    if (!existsSync(pfad)) return [];
    const eintraege = [];
    for (const datei of readdirSync(pfad).filter((f) => f.endsWith('.json')).sort()) {
      try {
        const wert = liesJson(join(pfad, datei));
        const gruende = pruefe(wert);
        if (gruende.length) melde(`${name}/${datei}`, gruende);
        else eintraege.push({ wert, datei: `${name}/${datei}` });
      } catch (e) {
        melde(`${name}/${datei}`, [`nicht lesbar: ${e.message}`]);
      }
    }
    return eindeutig(eintraege, (w) => [w.id], 'id');
  };

  let transporte = new Map();
  try {
    const liste = liesJson(join(daten, 'transporte.json'));
    const gruende = pruefeTransporte(liste);
    if (gruende.length) melde('transporte.json', gruende);
    else transporte = new Map(liste.map((t) => [t.id, t]));
  } catch (e) {
    melde('transporte.json', [`nicht lesbar: ${e.message}`]);
  }

  const adapter = new Map();
  if (existsSync(plattformen)) {
    for (const eintrag of readdirSync(plattformen, { withFileTypes: true })) {
      if (!eintrag.isDirectory()) continue;
      const pfad = join(plattformen, eintrag.name);
      try {
        const wert = liesJson(join(pfad, 'adapter.json'));
        const vorhandeneDateien = new Set(
          readdirSync(pfad, { withFileTypes: true }).filter((f) => f.isFile()).map((f) => f.name),
        );
        const gruende = pruefeAdapter(wert, { transporte, vorhandeneDateien });
        if (wert?.id !== eintrag.name) gruende.push('id muss dem Ordnernamen entsprechen');
        if (gruende.length) melde(`plattformen/${eintrag.name}`, gruende);
        else adapter.set(wert.id, { ...wert, ordner: pfad });
      } catch (e) {
        melde(`plattformen/${eintrag.name}`, [`nicht lesbar: ${e.message}`]);
      }
    }
  }

  const hersteller = eindeutig(
    ordner('hersteller', pruefeHersteller),
    (h) => [h.name, ...(h.aliase ?? [])].map(normalisiere),
    'Herstellername',
  ).map((e) => e.wert);
  const marken = new Map();
  for (const h of hersteller) {
    for (const name of [h.name, ...(h.aliase ?? [])]) marken.set(normalisiere(name), normalisiere(h.name));
  }

  const geraeteklassen = { klassen: new Map(), regeln: [] };
  let faehigkeiten = [];
  let diagnose = [];
  const optional = (name, verarbeite) => {
    if (!existsSync(join(daten, name))) return;
    try {
      verarbeite(liesJson(join(daten, name)));
    } catch (e) {
      melde(name, [`nicht lesbar: ${e.message}`]);
    }
  };
  optional('geraeteklassen.json', (roh) => {
    for (const k of roh.klassen) geraeteklassen.klassen.set(k.id, k);
    for (const r of roh.regeln) {
      try {
        if (!geraeteklassen.klassen.has(r.klasse) || !r.art || !r.muster || r.muster.length > 200) throw new Error('ungültig');
        geraeteklassen.regeln.push({ ...r, muster: new RegExp(r.muster, 'i') });
      } catch {
        melde('geraeteklassen.json', [`Regel ungültig: ${r?.muster}`]);
      }
    }
  });
  optional('diagnose.json', (roh) => {
    const ok =
      roh.faehigkeiten.every((f) => f.id && f.name && f.muster.length && f.muster.every((m) => typeof m === 'string' && m)) &&
      roh.diagnose.every((d) => d.id && d.text);
    if (!ok) throw new Error('Einträge ungültig');
    ({ faehigkeiten, diagnose } = roh);
  });

  const familien = ordner('familien', (f) => pruefeFamilie(f, { adapter })).map((e) => e.wert);
  const hardware = new Map(ordner('hardware', pruefeHardware).map((e) => [e.wert.id, e.wert]));
  const geraete = eindeutig(
    ordner('geraete', (g) => pruefeGeraet(g, { adapter, transporte, hardware, geraeteklassen })),
    (g) => [[markenschluessel({ marken }, g.marke), ...[g.modell, g.board, g.firmware].map(normalisiere)].join('|')],
    'Gerätevariante',
  ).map((e) => e.wert);

  const kennungen = { muster: [], formate: [] };
  const datei = join(daten, 'kennungen.json');
  if (existsSync(datei)) {
    try {
      const roh = liesJson(datei);
      for (const m of roh.muster ?? []) {
        try {
          if (typeof m.art !== 'string' || !m.regex || m.regex.length > 200) throw new Error('ungültig');
          kennungen.muster.push([m.art, new RegExp(m.regex, 'g')]);
        } catch {
          melde('kennungen.json', [`Muster ungültig: ${m?.art}`]);
        }
      }
      for (const f of roh.formate ?? []) {
        if (typeof f?.name !== 'string' || !/^(?:[0-9a-f]{2}){4,16}$/i.test(f.hex)) {
          melde('kennungen.json', [`Format ungültig: ${f?.name}`]);
        } else {
          kennungen.formate.push({ name: f.name, bytes: Buffer.from(f.hex, 'hex'), nurAmAnfang: f.nur_am_anfang === true });
        }
      }
    } catch (e) {
      melde('kennungen.json', [`nicht lesbar: ${e.message}`]);
    }
  }

  return { adapter, transporte, hersteller, marken, familien, hardware, geraete, kennungen, geraeteklassen, faehigkeiten, diagnose, fehler };
}
