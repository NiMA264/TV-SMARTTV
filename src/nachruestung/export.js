// Kompatibilitäts-Export für das Installationsmenü auf dem Gerät (USB-INSTALLER-V1).
//
// Die Bewertungslogik bleibt ausschließlich hier in JS (bewerteNachruestung); auf dem Zielgerät läuft kein
// Node. Darum erzeugt dieser Export eine kompakte Datendatei (kompatibilitaet.json), die das native C-Menü
// liest. So gibt es nur eine Quelle der Wahrheit (src/nachruestung, durch die Regressionstests gedeckt);
// das Gerät bildet keine Logik nach, sondern vergleicht die erkannte Hardware gegen diese Tabelle.
//
// Wichtig: Das Feld "installierbar" ist die echte Freigabe (A, B und C erfüllt). Für reale Geräte ist sie
// derzeit nirgends gegeben. Ein Bootmerkmal oder ein Herstellerupdate erzeugt niemals eine Freigabe.
import { bewerteNachruestung } from './bewertung.js';
import { EINSTUFUNGEN, SYSTEMPROFIL } from './felder.js';

export const SPERRE_UNBEKANNT =
  'Unbekanntes Gerät: keine nachgewiesene Kompatibilität. Installation gesperrt.';

function geraet(eintrag) {
  const b = bewerteNachruestung(eintrag);
  const grund = (b.entscheidung && b.entscheidung.grund) || '';
  return {
    id: eintrag.id,
    bezeichnung: eintrag.bezeichnung ?? '',
    modelle: eintrag.kennung?.modelle ?? [],
    soc: eintrag.felder?.mainboard_soc?.wert ?? null,
    status: b.status,
    einstufung: b.einstufung,
    einstufung_text: b.einstufung_text,
    freigabe: b.freigabe,
    // Echtes Gerät installierbar nur bei echter Freigabe (A+B+C). Kein Bootmerkmal hebt das auf.
    installierbar: b.freigabe,
    boot: { status: b.boot.status, text: b.boot.text },
    entscheidung: b.entscheidung?.stand ?? 'offen',
    sperre: b.freigabe ? null : `${b.einstufung_text}. ${grund}`.trim(),
  };
}

// Flaches, tabulatorgetrenntes Format für das native C-Menü auf dem Gerät. Bewusst ohne JSON-Parser:
// eine Zeile je Datensatz, Felder durch Tab getrennt, Text ohne Tab/Zeilenumbruch. So liest das Gerät die
// Daten mit wenigen Zeilen C, ohne zusätzliche Bibliothek. Erzeugt aus demselben Datensatz wie der JSON-Export.
const sauber = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim();

export function kompatibilitaetTabelle(daten) {
  const z = [];
  z.push(`schema\t${daten.schema}`);
  z.push(`version\t${sauber(daten.version)}`);
  z.push(`profil_flash\t${daten.systemprofil.flash_bytes}`);
  z.push(`profil_ram\t${daten.systemprofil.ram_bytes}`);
  z.push(`profil_titel\t${sauber(daten.systemprofil.titel)}`);
  z.push(`sperre_unbekannt\t${sauber(daten.sperre_unbekannt)}`);
  for (const g of daten.geraete) {
    z.push([
      'geraet',
      sauber(g.id),
      sauber(g.einstufung),
      g.installierbar ? 1 : 0,
      sauber(g.boot.status),
      sauber(g.einstufung_text),
      sauber(g.soc),
      (g.modelle ?? []).map(sauber).join(','),
      sauber(g.sperre),
    ].join('\t'));
  }
  return `${z.join('\n')}\n`;
}

// Baut den vollständigen Datensatz. `erzeugt` ist überschreibbar, damit Tests deterministisch bleiben.
export function kompatibilitaetsExport(db, { version = '0.0.0', erzeugt } = {}) {
  const geraete = [...db.eintraege.values()].map(geraet);
  geraete.sort((a, b) => a.id.localeCompare(b.id));
  return {
    schema: 1,
    projekt: 'TV-SMARTTV',
    version,
    erzeugt: erzeugt ?? new Date().toISOString(),
    systemprofil: {
      id: SYSTEMPROFIL.id,
      titel: SYSTEMPROFIL.titel,
      flash_bytes: SYSTEMPROFIL.flash_bytes,
      ram_bytes: SYSTEMPROFIL.ram_bytes,
    },
    einstufungen: { ...EINSTUFUNGEN },
    sperre_unbekannt: SPERRE_UNBEKANNT,
    geraete,
  };
}
