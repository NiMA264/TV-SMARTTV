// Herstellerneutrale Installationsschnittstelle mit der Richtlinie "Testinstallation".
//
// Phase                  Funktion hier       Funktion im Adapter
// Capability Detection   findeZiele          finde()
// Compatibility          plane               identifiziere(), kompatibel()
// Installation Planning  plane               grenzen, plane()
// Package Validation     plane, fuehrePlanAus  (paket.js), kompatibel()
// User Confirmation      fuehrePlanAus       -
// Execution              ablauf.js           sichere(), installiere()
// Result Verification    ablauf.js           pruefe()
// Rollback               ablauf.js           stelleWiederHer(), pruefeWiederherstellung()
//
// Geschrieben wird hier ausschließlich auf Geräte, die der Adapter beweisbar als Emulator erkennt.
// Es gibt absichtlich keinen Schalter, der reale Hardware zulässt.
import { einzeilig } from '../kern/text.js';
import { fuehreAus } from './ablauf.js';
import { FUNKTIONEN, ladeInstaller } from './engine.js';
import { ladeSchluessel, pruefeAppPaket } from './paket.js';

// Drei getrennte Fähigkeiten. Ein Installer nennt ausdrücklich, welche er beherrscht.
export const AKTIONEN = {
  installieren: { erfolg: 'INSTALLIERT', paket: true, vorhanden: false },
  aktualisieren: { erfolg: 'AKTUALISIERT', paket: true, vorhanden: true },
  entfernen: { erfolg: 'ENTFERNT', paket: false, vorhanden: true },
};
// Diese Richtlinie schreibt nur in Emulatoren. Ihr Erfolg ist deshalb nie ein Erfolg an einem Gerät.
export const SIMULATION = Object.freeze({
  umgebung: 'simulation',
  geraeteerfolg: false,
  text: 'SIMULATION. Kein Nachweis für eine Installation auf einem echten Fernseher',
});
export const ERFOLGE = Object.values(AKTIONEN).map((a) => a.erfolg);
const ZUSATZ = ['finde', 'kompatibel', 'plane', 'entferne', 'pruefeEntfernt', 'status'];

export async function ladeAdapterInstaller(katalog, plattform, lade = ladeInstaller) {
  const adapter = katalog.adapter.get(plattform);
  const methode = adapter?.methoden.find((m) => m.installer);
  if (!methode) throw new Error('Für diese Plattform ist kein Installer implementiert');
  const installer = await lade(adapter, methode);
  if (![...FUNKTIONEN, ...ZUSATZ].every((f) => typeof installer?.[f] === 'function') || !installer.grenzen?.length) {
    throw new Error('Installer unvollständig');
  }
  return { adapter, installer };
}

export async function findeZiele(katalog, lade = ladeInstaller) {
  const ziele = [];
  const warnungen = [];
  for (const a of katalog.adapter.values()) {
    if (!a.methoden.some((m) => m.installer)) continue;
    try {
      const { installer } = await ladeAdapterInstaller(katalog, a.id, lade);
      const r = await installer.finde();
      for (const z of r.ziele) ziele.push({ ...z, plattform: a.id });
      warnungen.push(...r.warnungen);
    } catch (e) {
      warnungen.push(`${a.name}: ${e.message}`);
    }
  }
  return { ziele, warnungen };
}

export const testbestaetigung = (plan) =>
  [plan.aktion.toUpperCase(), plan.plattform, plan.ziel, plan.app, ...(plan.version ? [plan.version] : [])].join(' ');

export async function plane(
  { katalog, plattform, ziel, aktion = 'installieren', paket, schluessel = ladeSchluessel() },
  { lade = ladeInstaller } = {},
) {
  const sperren = [];
  const plan = { plattform, ziel, aktion, sperren, erlaubt: false, grenzen: [], schritte: [], wiederherstellung: null };
  const fertig = () => ({ ...plan, erlaubt: sperren.length === 0 });

  if (!Object.hasOwn(AKTIONEN, aktion)) {
    sperren.push('Unbekannte Aktion');
    return fertig();
  }
  try {
    const { installer } = await ladeAdapterInstaller(katalog, plattform, lade);
    plan.grenzen = installer.grenzen;
    if (!installer.faehigkeiten?.includes(aktion)) {
      sperren.push(`Der Installer beherrscht diese Fähigkeit nicht: ${aktion}`);
      return fertig();
    }

    const geraet = await installer.identifiziere({ ziel });
    plan.geraet = geraet;
    if (!geraet?.kennung) sperren.push('Gerät ist nicht eindeutig identifizierbar');
    if (geraet?.testumgebung !== true) {
      sperren.push('Reale Hardware ist gesperrt, bis eine separate Freigabe vorliegt');
      // Auf realer Hardware endet es hier, ohne weitere Zugriffe auf das Gerät.
      return fertig();
    }

    let manifest = null;
    let daten = null;
    if (AKTIONEN[aktion].paket) {
      const r = pruefeAppPaket(paket, { plattform, schluessel, kanal: 'test' });
      if (r.fehler) {
        sperren.push(r.fehler);
        return fertig();
      }
      manifest = r.manifest;
      daten = paket.daten;
      plan.app = manifest.app;
      plan.version = manifest.version;
      plan.sha256 = manifest.sha256;
      plan.kanal = manifest.kanal;
    } else {
      plan.app = installer.app;
    }

    const stand = await installer.status({ ziel });
    if (typeof stand?.installiert !== 'boolean') {
      sperren.push('Installationszustand nicht lesbar');
      return fertig();
    }
    plan.vorher = { installiert: stand.installiert, version: stand.version ?? null };
    if (stand.installiert !== AKTIONEN[aktion].vorhanden) {
      sperren.push(stand.installiert
        ? 'App ist schon installiert, dafür ist "aktualisieren" vorgesehen'
        : `App ist nicht installiert, "${aktion}" ist nicht möglich`);
      return fertig();
    }
    if (aktion === 'aktualisieren' && stand.version === manifest.version) {
      sperren.push('Diese Version ist schon installiert');
    }
    sperren.push(...(await installer.kompatibel({ ziel, geraet, manifest, paket: daten, aktion })));
    const details = await installer.plane({ ziel, geraet, manifest, aktion });
    plan.schritte = details.schritte;
    plan.wiederherstellung = details.wiederherstellung;
    if (!details.wiederherstellung) sperren.push('Kein dokumentierter Wiederherstellungsweg');
  } catch (e) {
    sperren.push(einzeilig(e?.message ?? 'Planung fehlgeschlagen'));
  }
  return fertig();
}

export async function fuehrePlanAus(
  { katalog, plan: gezeigt, paket, schluessel = ladeSchluessel(), bestaetige, signal },
  { lade = ladeInstaller } = {},
) {
  const protokoll = [];
  const ende = (status, grund) => ({ status, grund: einzeilig(grund), geltung: SIMULATION, protokoll });
  if (!gezeigt) return ende('GESPERRT', 'Kein Plan');

  // Eigene Kopie und neu planen: ein mitgebrachter oder veralteter Plan zählt nicht.
  const eigenes = paket && Object.fromEntries(
    Object.entries(paket).map(([k, v]) => [k, Buffer.isBuffer(v) ? Buffer.from(v) : v]),
  );
  const { plattform, ziel, aktion } = gezeigt;
  const plan = await plane({ katalog, plattform, ziel, aktion, paket: eigenes, schluessel }, { lade });
  if (!plan.erlaubt) return ende('GESPERRT', plan.sperren.join('; '));
  if (plan.sha256 !== gezeigt.sha256 || plan.geraet.kennung !== gezeigt.geraet?.kennung) {
    return ende('GESPERRT', 'Plan ist veraltet');
  }
  protokoll.push('plan geprüft');

  const { installer } = await ladeAdapterInstaller(katalog, plattform, lade);
  if (plan.vorher.installiert !== gezeigt.vorher?.installiert || plan.vorher.version !== gezeigt.vorher?.version) {
    return ende('GESPERRT', 'Installationszustand hat sich seit dem Plan geändert');
  }
  const entfernen = !AKTIONEN[aktion].paket;
  const manifest = entfernen ? null : JSON.parse(eigenes.manifest.toString('utf8'));
  const treiber = entfernen
    ? {
        sichere: (c) => installer.sichere(c),
        installiere: (c) => installer.entferne(c),
        pruefe: (c) => installer.pruefeEntfernt(c),
        stelleWiederHer: (c, s) => installer.stelleWiederHer(c, s),
        pruefeWiederherstellung: (c, s) => installer.pruefeWiederherstellung(c, s),
      }
    : installer;

  return fuehreAus({
    installer: treiber,
    istZiel: async (ctx) => {
      const g = await installer.identifiziere(ctx);
      if (g?.testumgebung !== true || g.kennung !== plan.geraet.kennung) return false;
      // Aus einem Update darf während der Bestätigung keine Erstinstallation werden.
      const s = await installer.status(ctx);
      return s?.installiert === plan.vorher.installiert && (s.version ?? null) === plan.vorher.version;
    },
    kontext: () => ({ ziel, aktion, manifest: structuredClone(manifest), geraet: structuredClone(plan.geraet), signal }),
    erwartet: testbestaetigung(plan),
    erfolg: AKTIONEN[aktion].erfolg,
    paket: entfernen ? null : eigenes.daten,
    bestaetige,
    signal,
    protokoll,
    ende,
  });
}
