// Trennt App, Launcher und Betriebssystem. Nennt je Stufe Voraussetzungen, Methoden, Risiko, Rückweg und Nachweis.
// Eine Simulation zählt hier nie als Installation auf einem Gerät.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WURZEL } from '../kern/katalog.js';
import { belastbar } from '../kern/schema.js';
import { normalisiere } from '../kern/text.js';

export const ladeStufen = (daten = join(WURZEL, 'data')) =>
  JSON.parse(readFileSync(join(daten, 'installationsstufen.json'), 'utf8')).stufen;

const SELBST = ['Bildschirmkennung (EDID)', 'Netzwerk', 'USB', 'Debug-Verbindung'];
const HARDWARE = {
  soc: 'SoC', plattform: 'Hardwareplattform', ram_mb: 'Arbeitsspeicher (MB)', flash_mb: 'Flashspeicher (MB)', netzwerk: 'Netzwerk',
};

// Je Merkmal einzeln: ein bekanntes Modell macht das Mainboard nicht bekannt.
export function identitaet(b, e) {
  const selbst = SELBST.includes(b.quelle);
  const felder = [['marke', 'Marke'], ['modell', 'Modell'], ['board', 'Mainboard'], ['firmware', 'Firmware']].map(([id, name]) => {
    const wert = b[id];
    if (!normalisiere(wert)) return { id, name, wert: 'unbekannt', vertrauen: 'keine' };
    const imProfil = normalisiere(e.profil?.[id]) === normalisiere(wert);
    const vertrauen = selbst && imProfil ? 'hoch' : selbst || imProfil ? 'mittel' : 'gering';
    return { id, name, wert: String(wert).slice(0, 120), vertrauen };
  });
  const p = e.plattform;
  felder.push({
    id: 'plattform', name: 'Plattform', wert: p.name,
    vertrauen: !p.id ? 'keine' : p.konflikt ? 'gering' : p.belegt ? 'hoch' : p.herkunft === 'Erkennungshinweis' ? 'mittel' : 'gering',
  });
  return felder;
}

export function hardware(profil) {
  return Object.entries(HARDWARE).map(([id, name]) => {
    const feld = profil?.hardware?.[id];
    const belegt = feld !== undefined && belastbar(profil.quellen, feld.quelle);
    return { id, name, wert: belegt ? feld.wert : null, stand: belegt ? 'BELEGT' : 'UNBEKANNT' };
  });
}

export function ordneEin(e, adapter, stufen = ladeStufen()) {
  return stufen.map((s) => {
    const wege = e.wege.filter((w) => w.methode && s.modi.includes(w.modus));
    const methoden = [...new Map(wege.map((w) => [w.methode, w])).values()].map((w) => {
      const m = adapter.methoden.find((x) => x.id === w.methode);
      const gleiche = wege.filter((x) => x.methode === w.methode);
      return {
        id: m.id,
        name: m.name,
        beleg: m.beleg,
        transporte: gleiche.map((x) => x.name),
        implementiert: Boolean(m.installer),
        faehigkeiten: m.installer ? (m.faehigkeiten ?? []) : [],
      };
    });

    const installer = methoden.some((m) => m.implementiert);
    const erprobt = (adapter?.erprobung ?? []).some((x) => x.ergebnis === 'bestanden' && (x.stufe ?? 'app') === s.id);
    const amGeraet = wege.some((w) => w.test === 'BESTANDEN');
    const nachweis = {
      dokumentiert: methoden.some((m) => m.beleg === 'dokumentiert') ? 'DOKUMENTIERT' : 'NICHT BELEGT',
      implementierung: installer ? 'VORHANDEN' : 'NICHT IMPLEMENTIERT',
      simulation: !erprobt ? 'NICHT GETESTET' : installer ? 'INSTALLATION SIMULIERT' : 'NUR PROGRAMMLAUF SIMULIERT',
      geraet: amGeraet ? 'BESTANDEN' : 'NICHT GETESTET',
    };

    const pruefung = {
      geraet: ['Genaue Gerätevariante erkannt', e.erkennung.stufe === 'VARIANTE'],
      plattform: ['Plattform belastbar belegt', Boolean(e.plattform.belegt && !e.plattform.konflikt)],
      weg: ['Dokumentierter Installationsweg', wege.some((w) => w.technisch === 'DOKUMENTIERT')],
      installer: ['Installer implementiert', installer],
      hardware: ['Hardware reicht nachweislich aus (T4)', e.profil?.tore.T4.status === 'bestanden'],
      rueckweg: ['Sicherung und Wiederherstellung am Gerät erprobt (T3)', e.profil?.tore.T3.status === 'bestanden'],
      geraetetest: ['Installation am Gerät bestanden', amGeraet],
    };
    const voraussetzungen = [
      ...s.voraussetzungen.map((id) => ({ text: pruefung[id]?.[0] ?? id, erfuellt: pruefung[id]?.[1] === true })),
      // Für diese Punkte gibt es noch kein Prüfverfahren, also gelten sie nie als erfüllt.
      ...s.zusatz.map((text) => ({ text, erfuellt: false })),
    ];
    const freigegeben = wege.some((w) => w.freigabe) && voraussetzungen.every((v) => v.erfuellt);

    let aussage = 'Kein Verfahren bekannt';
    if (freigegeben) aussage = 'Für genau diese Variante freigegeben';
    else if (installer && erprobt) aussage = 'In der Simulation installierbar. Auf diesem Gerät gesperrt';
    else if (methoden.length) aussage = 'Verfahren beschrieben, hier nicht installierbar';

    return {
      id: s.id, name: s.name, ist: s.ist, ist_nicht: s.ist_nicht,
      risiko: s.risiko, sicherung: s.sicherung, wiederherstellung: s.wiederherstellung,
      methoden, voraussetzungen, nachweis, freigegeben, aussage,
    };
  });
}
