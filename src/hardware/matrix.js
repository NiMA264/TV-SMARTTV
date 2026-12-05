// Hardwarematrix und Eignung für ein eigenständiges System. Alles Wissen steht in data/.
// Quellcode oder ein Textfund machen keine Hardware unterstützbar. Das schafft nur ein erprobter Baustein.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WURZEL } from '../kern/katalog.js';

export function ladeHardware(daten = join(WURZEL, 'data')) {
  const lies = (name) => JSON.parse(readFileSync(join(daten, name), 'utf8'));
  return { familien: lies('soc-familien.json').familien, anforderungen: lies('hardware-anforderungen.json') };
}

export function pruefeHardwaredaten({ familien, anforderungen }) {
  const fehler = [];
  const ids = new Set();
  for (const f of familien) {
    if (!/^[a-z0-9-]{3,40}$/.test(f.id ?? '') || ids.has(f.id) || !f.name) fehler.push(`Familie ungültig: ${f.id}`);
    ids.add(f.id);
    try {
      const re = new RegExp(f.regex);
      if (!f.regex || re.test('')) fehler.push(`${f.id}: regex trifft leeren Text`);
    } catch {
      fehler.push(`${f.id}: regex ungültig`);
    }
    for (const [id, b] of Object.entries(f.belege ?? {})) {
      if (!Object.hasOwn(anforderungen.bausteine, id) || !Object.hasOwn(anforderungen.staende, b.stand)) fehler.push(`${f.id}.${id} ungültig`);
      else if (b.stand !== 'unbelegt' && (!b.grund || !f.quellen?.[b.quelle])) fehler.push(`${f.id}.${id} ohne Quelle`);
    }
  }
  for (const f of anforderungen.funktionen) {
    if (!f.bausteine?.length || f.bausteine.some((b) => !Object.hasOwn(anforderungen.bausteine, b))) fehler.push(`Funktion ungültig: ${f.id}`);
  }
  for (const p of anforderungen.profile) {
    if (!(p.ram_mb > 0 && p.flash_mb > 0) || !['entwurf', 'gemessen'].includes(p.grad) || !p.grund) fehler.push(`Profil ungültig: ${p.id}`);
  }
  return fehler;
}

export function hardwarematrix({ familien, anforderungen } = ladeHardware()) {
  return familien.map((f) => {
    const funktionen = anforderungen.funktionen.map((fn) => {
      const bausteine = fn.bausteine.map((id) => {
        const b = f.belege?.[id];
        return { id, stand: b?.stand ?? 'unbelegt', grund: b?.grund ?? '', quelle: b ? f.quellen[b.quelle] : '' };
      });
      return { id: fn.id, name: fn.name, bausteine, unterstuetzt: bausteine.every((b) => b.stand === 'erprobt') };
    });
    return { id: f.id, name: f.name, funktionen, unterstuetzbar: funktionen.every((x) => x.unterstuetzt) };
  });
}

// Auch genügend RAM und Flash ergeben nur "Mindestmaß erreicht", nie eine Zusage.
export function eignung(werte = {}, anforderungen = ladeHardware().anforderungen) {
  const gleich = (ist, soll) => (!Number.isFinite(ist) || ist <= 0 ? 'UNBEKANNT' : ist < soll ? 'ZU WENIG' : 'MINDESTMASS ERREICHT');
  return anforderungen.profile.map((p) => {
    const ram = gleich(werte.ram_mb, p.ram_mb);
    const flash = gleich(werte.flash_mb, p.flash_mb);
    let ergebnis = 'OFFEN: TREIBER UND RECOVERY NICHT ERPROBT';
    if (ram === 'ZU WENIG' || flash === 'ZU WENIG') ergebnis = 'NICHT GEEIGNET';
    else if (ram === 'UNBEKANNT' || flash === 'UNBEKANNT') ergebnis = 'NICHT BEURTEILBAR';
    return { id: p.id, name: p.name, grad: p.grad, soll: { ram_mb: p.ram_mb, flash_mb: p.flash_mb }, ram, flash, ergebnis };
  });
}
