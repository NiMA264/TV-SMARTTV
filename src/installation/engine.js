// Richtlinie "Gerätefreigabe": installiert nur, was für genau diese Gerätevariante freigegeben ist.
// Die Testinstallation in Emulatoren regelt testinstallation.js. Beide nutzen ablauf.js.
//
// Schnittstelle von plattformen/<id>/<installer>.js (Standardexport):
//   identifiziere(ctx)                      -> { marke, modell, board, firmware }, frisch vom Gerät gelesen
//   sichere(ctx)                            -> { verifiziert: true, ... }
//   installiere(ctx)                        -> schreibt ctx.paket
//   pruefe(ctx)                             -> true, wenn die Installation läuft
//   stelleWiederHer(ctx, sicherung)
//   pruefeWiederherstellung(ctx, sicherung) -> true, wenn der Ausgangszustand zurück ist
// Installer dürfen keine Signatur- oder Schutzmechanismen des Geräts umgehen.
import { createHash, createPublicKey, verify } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { markenschluessel } from '../kern/katalog.js';
import { bewerte } from '../kern/kompatibilitaet.js';
import { einzeilig, normalisiere } from '../kern/text.js';
import { fuehreAus } from './ablauf.js';

export const FUNKTIONEN = ['identifiziere', 'sichere', 'installiere', 'pruefe', 'stelleWiederHer', 'pruefeWiederherstellung'];

export const bestaetigungstext = (profilId, weg) => `INSTALLIEREN ${profilId} ${weg.methode} ${weg.transport}`;

// Das Manifest bindet ein Paket an genau eine Gerätevariante und einen Weg.
export function pruefePaket({ paket, manifest, signatur, schluessel, erwartet }) {
  if (!Buffer.isBuffer(paket) || !Buffer.isBuffer(manifest) || !Buffer.isBuffer(signatur)) {
    return 'Paket, Manifest oder Signatur fehlt';
  }
  if (!schluessel?.length) return 'Kein vertrauenswürdiger Signaturschlüssel hinterlegt';
  const gueltig = schluessel.some((s) => {
    try {
      const key = createPublicKey(s);
      return key.asymmetricKeyType === 'ed25519' && verify(null, manifest, key, signatur);
    } catch {
      return false;
    }
  });
  if (!gueltig) return 'Signatur ungültig';
  let m;
  try {
    m = JSON.parse(manifest.toString('utf8'));
  } catch {
    return 'Manifest unlesbar';
  }
  for (const [key, wert] of Object.entries(erwartet)) {
    if (m?.[key] !== wert) return `Manifest passt nicht: ${key}`;
  }
  if (m.sha256 !== createHash('sha256').update(paket).digest('hex')) return 'Prüfsumme stimmt nicht';
  return null;
}

export async function ladeInstaller(adapter, methode) {
  return (await import(pathToFileURL(join(adapter.ordner, methode.installer)).href)).default;
}

export async function installiere(
  { katalog, beobachtung, auswahl, paket, manifest, signatur, schluessel = [], bestaetige, signal },
  { lade = ladeInstaller } = {},
) {
  const protokoll = [];
  const ende = (status, grund) => ({ status, grund: einzeilig(grund), protokoll });

  // Nie einer mitgebrachten Freigabe trauen, immer selbst neu bewerten.
  const ergebnis = bewerte(katalog, beobachtung);
  const weg = ergebnis.wege.find(
    (w) =>
      w.plattform === auswahl?.plattform && w.methode === auswahl?.methode && w.transport === auswahl?.transport,
  );
  if (!weg?.methode) return ende('GESPERRT', 'Diesen Installationsweg gibt es nicht');
  if (ergebnis.status !== 'FREIGEGEBEN' || !weg.freigabe) return ende('GESPERRT', weg.sperren.join('; ') || ergebnis.grund);
  protokoll.push('freigabe geprüft');

  const profil = ergebnis.profil;
  // Eigene Kopie, damit nach der Prüfung niemand den Inhalt austauschen kann.
  const eigenesPaket = Buffer.isBuffer(paket) ? Buffer.from(paket) : null;
  const paketFehler = pruefePaket({
    paket: eigenesPaket,
    manifest,
    signatur,
    schluessel,
    erwartet: {
      geraet: profil.id,
      board: profil.board,
      firmware: profil.firmware,
      plattform: weg.plattform,
      methode: weg.methode,
      transport: weg.transport,
    },
  });
  if (paketFehler) return ende('GESPERRT', paketFehler);
  protokoll.push('paket geprüft');

  let installer;
  try {
    const adapter = katalog.adapter.get(weg.plattform);
    installer = await lade(adapter, adapter.methoden.find((m) => m.id === weg.methode));
  } catch (e) {
    return ende('GESPERRT', `Installer nicht ladbar: ${e.message}`);
  }
  if (!FUNKTIONEN.every((f) => typeof installer?.[f] === 'function')) return ende('GESPERRT', 'Installer unvollständig');

  // Vergleicht mit dem, was das angeschlossene Gerät jetzt meldet.
  const istZiel = async (ctx) => {
    const g = await installer.identifiziere(ctx);
    return (
      markenschluessel(katalog, g?.marke) === markenschluessel(katalog, profil.marke) &&
      normalisiere(g?.modell) === normalisiere(profil.modell) &&
      normalisiere(g?.board) === normalisiere(profil.board) &&
      String(g?.firmware ?? '').trim() === String(profil.firmware).trim()
    );
  };

  return fuehreAus({
    installer,
    istZiel,
    bestaetige,
    signal,
    paket: eigenesPaket,
    protokoll,
    ende,
    erwartet: bestaetigungstext(profil.id, weg),
    kontext: () => ({ profil: structuredClone(profil), weg: structuredClone(weg), signal }),
  });
}
