// Prüfregeln des universellen Datenmodells. Hier stehen weder Marken noch Plattformen.
import { normalisiere } from './text.js';

export const TORE = {
  T1: { titel: 'Genaue Plattform bekannt', belegart: null },
  T2: { titel: 'Eigener Code lässt sich starten', belegart: 'geraetetest' },
  T3: { titel: 'Sicherung und Wiederherstellung erprobt', belegart: 'geraetetest' },
  T4: { titel: 'Speicher, Treiber und Netzwerk reichen aus', belegart: null },
  T5: { titel: 'Installation am Testgerät bestanden', belegart: 'geraetetest' },
};

// Suchauszug, Vermutung und eigene Angabe entscheiden nichts.
export const BELASTBAR = ['datenblatt', 'handbuch', 'herstellerdoku', 'herstellerfreigabe', 'foto', 'export', 'geraetetest'];
export const MODI = {
  app: 'App',
  'app-befristet': 'App, befristet',
  launcher: 'Startoberfläche',
  firmware: 'Firmware',
};
export const BELEGGRADE = ['dokumentiert', 'nicht-verifiziert', 'ungeklaert', 'nicht-vorgesehen'];
export const STARTBILDSCHIRM = {
  bleibt: 'Original-Startbildschirm bleibt',
  moeglich: 'Ersatz des Startbildschirms geräteabhängig',
  ersetzt: 'Startbildschirm wird ersetzt',
  unbekannt: 'Wirkung auf Startbildschirm unbekannt',
};

export const FAEHIGKEITEN = ['installieren', 'aktualisieren', 'entfernen'];
const ANSCHLUSS = ['vorhanden', 'fehlt', 'unbekannt'];
const TEST = ['offen', 'bestanden', 'gescheitert'];
const RUNTIME = ['web', 'nativ', 'unbekannt', 'keine'];

const objekt = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = (x) => typeof x === 'string' && x.trim() !== '';
const texte = (x) => Array.isArray(x) && x.every(text);
const eigen = (o, k) => objekt(o) && Object.hasOwn(o, k);

export const istId = (x) => typeof x === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(x) && x !== 'constructor';

const quelleOk = (quellen, id) => eigen(quellen, id) && text(quellen[id]?.art) && text(quellen[id]?.fundstelle);
export const belastbar = (quellen, id) => quelleOk(quellen, id) && BELASTBAR.includes(quellen[id].art);

export function pruefeTransporte(liste) {
  if (!Array.isArray(liste) || !liste.length) return ['Keine Transportwege definiert'];
  const fehler = [];
  const ids = new Set();
  for (const t of liste) {
    if (!istId(t?.id) || ids.has(t.id) || !text(t.name) || !text(t.grund) || !BELEGGRADE.includes(t.standard)) {
      fehler.push(`Transportweg ungültig: ${t?.id}`);
    } else if (t.standard === 'dokumentiert') {
      fehler.push(`Transportweg ${t.id}: ein Anschluss allein ist nie ein dokumentierter Installationsweg`);
    }
    if (t?.quellen !== undefined && !texte(t.quellen)) fehler.push(`Transportweg ${t.id}: quellen ungültig`);
    ids.add(t?.id);
  }
  return fehler;
}

export function pruefeAdapter(a, { transporte, vorhandeneDateien = new Set() }) {
  if (!objekt(a) || a.schema !== 1 || !istId(a.id) || !text(a.name)) return ['schema, id oder name ungültig'];
  const fehler = [];
  const quellen = a.quellen ?? {};

  const e = a.erkennung ?? {};
  if (!objekt(e)) fehler.push('erkennung ungültig');
  else {
    for (const key of ['ssdp_suche', 'ssdp', 'mdns', 'dateien']) {
      if (e[key] !== undefined && (!texte(e[key]) || e[key].some((s) => s.trim().length < 3 || /[\r\n]/.test(s)))) {
        fehler.push(`erkennung.${key} ungültig`);
      }
    }
  }

  if (!Array.isArray(a.methoden)) return [...fehler, 'methoden fehlt'];
  const ids = new Set();
  for (const m of a.methoden) {
    if (!istId(m?.id) || ids.has(m.id) || !text(m.name) || !text(m.grund)) {
      fehler.push(`Methode ungültig: ${m?.id}`);
      continue;
    }
    ids.add(m.id);
    if (!Object.hasOwn(MODI, m.modus)) fehler.push(`${m.id}: modus ungültig`);
    if (!BELEGGRADE.includes(m.beleg)) fehler.push(`${m.id}: beleg ungültig`);
    if (!Object.hasOwn(STARTBILDSCHIRM, m.startbildschirm)) fehler.push(`${m.id}: startbildschirm ungültig`);
    if (!texte(m.transporte) || !m.transporte.length || m.transporte.some((t) => !transporte.has(t))) {
      fehler.push(`${m.id}: unbekannter Transportweg`);
    }
    if (m.quellen !== undefined && (!texte(m.quellen) || m.quellen.some((q) => !quelleOk(quellen, q)))) {
      fehler.push(`${m.id}: Quelle fehlt`);
    } else if (
      m.beleg === 'dokumentiert' &&
      !(m.quellen ?? []).some((q) => ['herstellerdoku', 'herstellerfreigabe'].includes(quellen[q].art))
    ) {
      fehler.push(`${m.id}: dokumentiert verlangt eine Herstellerquelle`);
    }
    if (m.installer !== undefined) {
      const name = typeof m.installer === 'string' && /^[a-z0-9-]+\.js$/.test(m.installer);
      if (!name || !vorhandeneDateien.has(m.installer)) fehler.push(`${m.id}: Installer-Datei fehlt`);
    }
    if (m.faehigkeiten !== undefined) {
      const ok = m.installer && texte(m.faehigkeiten) && m.faehigkeiten.length && m.faehigkeiten.every((f) => FAEHIGKEITEN.includes(f));
      if (!ok) fehler.push(`${m.id}: faehigkeiten ungültig`);
    }
    if (m.anforderungen !== undefined) {
      const ok =
        objekt(m.anforderungen) &&
        Object.entries(m.anforderungen).every(([k, v]) =>
          k === 'netzwerk' ? typeof v === 'boolean' : ['ram_mb', 'flash_mb'].includes(k) && v > 0);
      if (!ok) fehler.push(`${m.id}: anforderungen ungültig`);
    }
  }

  const r = a.runtime;
  if (!objekt(r) || !RUNTIME.includes(r.art)) fehler.push('runtime ungültig');
  else if (r.art === 'web') {
    const richtig = (key) => Array.isArray(r.tasten?.[key]) && r.tasten[key].length && r.tasten[key].every(Number.isInteger);
    if (!['links', 'rechts', 'hoch', 'runter', 'ok', 'zurueck'].every(richtig)) fehler.push('runtime.tasten unvollständig');
    if (!vorhandeneDateien.has('runtime.js')) fehler.push('runtime.js fehlt');
  }
  fehler.push(...pruefeUsb(a));
  return fehler;
}

function pruefeUsb(a) {
  if (a.usb === undefined) return [];
  if (!objekt(a.usb)) return ['usb ungültig'];
  const fehler = [];
  for (const [art, e] of Object.entries(a.usb)) {
    if (!['datentraeger', 'update', 'installation'].includes(art) || !BELEGGRADE.includes(e?.beleg) || !text(e.grund)) {
      fehler.push(`usb.${art} ungültig`);
      continue;
    }
    if (e.quellen !== undefined && (!texte(e.quellen) || e.quellen.some((q) => !quelleOk(a.quellen, q)))) {
      fehler.push(`usb.${art}: Quelle fehlt`);
    } else if (
      e.beleg === 'dokumentiert' &&
      !(e.quellen ?? []).some((q) => ['herstellerdoku', 'herstellerfreigabe'].includes(a.quellen[q].art))
    ) {
      fehler.push(`usb.${art}: dokumentiert verlangt eine Herstellerquelle`);
    }
    if (e.menue_auf_tv && (art !== 'installation' || e.beleg !== 'dokumentiert')) {
      fehler.push('Ein Menü auf dem TV verlangt einen dokumentierten Installationsweg');
    }
  }
  return fehler;
}

export function pruefeHersteller(h) {
  if (!objekt(h) || !istId(h.id) || !normalisiere(h.name)) return ['id oder name ungültig'];
  if (h.aliase !== undefined && (!texte(h.aliase) || h.aliase.some((a) => !normalisiere(a)))) return ['aliase ungültig'];
  if (h.edid !== undefined && (!texte(h.edid) || h.edid.some((c) => !/^[A-Z]{3}$/.test(c)))) return ['edid ungültig'];
  return [];
}

export function pruefeFamilie(f, { adapter }) {
  if (!objekt(f) || !istId(f.id) || !normalisiere(f.hersteller) || !text(f.name)) return ['id, hersteller oder name ungültig'];
  const fehler = [];
  if (!texte(f.modell_praefixe) || f.modell_praefixe.some((p) => normalisiere(p).length < 3)) fehler.push('modell_praefixe ungültig');
  if (f.plattform !== undefined && !adapter.has(f.plattform)) fehler.push('Plattform ohne Adapter');
  if (!quelleOk(f.quellen, f.quelle)) fehler.push('Quelle fehlt');
  return fehler;
}

export function pruefeHardware(h) {
  if (!objekt(h) || !istId(h.id) || !text(h.name)) return ['id oder name ungültig'];
  const fehler = [];
  if (h.soc !== undefined && !text(h.soc)) fehler.push('soc ungültig');
  if (h.kennungen !== undefined && (!texte(h.kennungen) || h.kennungen.some((k) => !normalisiere(k)))) fehler.push('kennungen ungültig');
  if (!quelleOk(h.quellen, h.quelle)) fehler.push('Quelle fehlt');
  return fehler;
}

export function pruefeGeraet(g, { adapter, transporte, hardware = new Map(), geraeteklassen }) {
  if (!objekt(g) || !istId(g.id) || !normalisiere(g.marke) || !normalisiere(g.modell)) return ['id, marke oder modell fehlt'];
  if (g.schema !== 1) return ['Unbekanntes Datenformat'];
  const fehler = [];
  const q = g.quellen;

  for (const key of ['board', 'firmware']) {
    if (g[key] !== undefined && g[key] !== null && !text(g[key])) fehler.push(`${key} ungültig`);
  }

  if (g.merkmale !== undefined && !Array.isArray(g.merkmale)) fehler.push('merkmale ungültig');
  else {
    for (const m of g.merkmale ?? []) {
      if (!text(m?.name) || !text(m?.wert) || !quelleOk(q, m.quelle)) fehler.push(`Merkmal "${m?.name}" ohne Quelle`);
    }
  }

  if (g.klasse !== undefined) {
    if (geraeteklassen && !geraeteklassen.klassen.has(g.klasse?.wert)) fehler.push('Geräteklasse ungültig');
    if (!quelleOk(q, g.klasse?.quelle)) fehler.push('Geräteklasse ohne Quelle');
  }

  if (g.plattform !== undefined) {
    if (!adapter.has(g.plattform?.id)) fehler.push('Plattform ungültig');
    if (!quelleOk(q, g.plattform?.quelle)) fehler.push('Plattform ohne Quelle');
  }

  if (g.anschluesse !== undefined && !objekt(g.anschluesse)) fehler.push('anschluesse ungültig');
  else {
    for (const [id, a] of Object.entries(g.anschluesse ?? {})) {
      if (!transporte.has(id) || !ANSCHLUSS.includes(a?.status)) fehler.push(`Anschluss ${id} ungültig`);
      else if (a.status !== 'unbekannt' && !quelleOk(q, a.quelle)) fehler.push(`Anschluss ${id} ohne Quelle`);
    }
  }

  if (g.hardware !== undefined && !objekt(g.hardware)) fehler.push('hardware ungültig');
  else {
    const gueltig = {
      plattform: (v) => hardware.has(v),
      soc: text,
      ram_mb: (v) => Number.isFinite(v) && v > 0,
      flash_mb: (v) => Number.isFinite(v) && v > 0,
      netzwerk: (v) => typeof v === 'boolean',
    };
    for (const [key, feld] of Object.entries(g.hardware ?? {})) {
      if (!Object.hasOwn(gueltig, key) || !gueltig[key](feld?.wert)) fehler.push(`Hardware ${key} ungültig`);
      else if (!belastbar(q, feld.quelle)) fehler.push(`Hardware ${key} ohne belastbaren Beleg`);
    }
  }

  const pruefeBeleg = (eintrag, name, belegart) => {
    if (!TEST.includes(eintrag?.status)) {
      fehler.push(`${name} hat keinen gültigen Status`);
      return;
    }
    if (eintrag.status === 'offen') return;
    const belege = (Array.isArray(eintrag.belege) ? eintrag.belege : []).filter((id) => belastbar(q, id));
    if (!belege.length) fehler.push(`${name} ohne belastbaren Beleg`);
    if (eintrag.status === 'bestanden' && belegart && !belege.some((id) => q[id].art === belegart)) {
      fehler.push(`${name} verlangt einen Gerätetest`);
    }
  };

  for (const [key, regel] of Object.entries(TORE)) {
    pruefeBeleg(g.tore?.[key], key, regel.belegart);
    if (key === 'T1' && g.tore?.T1?.status === 'bestanden' && !normalisiere(g.board)) fehler.push('T1 verlangt ein Mainboard');
  }

  if (g.installationstests !== undefined && !Array.isArray(g.installationstests)) fehler.push('installationstests ungültig');
  else {
    const gesehen = new Set();
    for (const t of g.installationstests ?? []) {
      const methode = adapter.get(t?.plattform)?.methoden.find((m) => m.id === t.methode);
      if (!methode?.transporte.includes(t.transport)) {
        fehler.push('Installationstest für unbekannten Weg');
        continue;
      }
      const key = [t.plattform, t.methode, t.transport].join('|');
      if (gesehen.has(key)) fehler.push(`Installationstest doppelt: ${key}`);
      gesehen.add(key);
      pruefeBeleg(t, `Installationstest ${key}`, 'geraetetest');
    }
  }
  return fehler;
}
