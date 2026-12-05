// Übersetzt Engine-Ergebnisse in die sechs Antworten, die der Anwender braucht:
// Gerät, Zuverlässigkeit, technische Möglichkeit, Änderungen, Startbildschirm, Risiken und Rückwege.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WURZEL } from '../kern/katalog.js';
import { eignung } from '../hardware/matrix.js';
import { bewerte } from '../kern/kompatibilitaet.js';
import { bewerteUsb } from '../usb/manager.js';
import { hardware, identitaet, ordneEin } from './einordnung.js';

const ladeFolgen = (daten = join(WURZEL, 'data')) => JSON.parse(readFileSync(join(daten, 'folgen.json'), 'utf8'));

const SELBSTAUSKUNFT = ['Bildschirmkennung (EDID)', 'Netzwerk', 'USB', 'Debug-Verbindung'];
const ERSETZBAR = {
  bleibt: { wert: 'nein', text: 'Nein, der ursprüngliche Startbildschirm bleibt.' },
  moeglich: { wert: 'unsicher', text: 'Nur auf manchen Geräten. Nicht belegt, bevor es an diesem Gerät getestet ist.' },
  ersetzt: { wert: 'ja', text: 'Ja, er wird ersetzt.' },
  unbekannt: { wert: 'unbekannt', text: 'Unbekannt.' },
};

export function zuverlaessigkeit(b, ergebnis) {
  const selbst = SELBSTAUSKUNFT.includes(b.quelle);
  const was = [];
  if (selbst) was.push(`Gerät meldet sich selbst (${b.quelle})`);
  else if (b.marke || b.modell) was.push('Angaben von Hand');
  if (ergebnis.profil) was.push('Modell steht in der Datenbank');
  if (ergebnis.erkennung.stufe === 'VARIANTE') {
    was.push('Mainboard und Firmware stimmen mit dem Profil überein');
    return selbst
      ? { stufe: 'hoch', begruendung: was }
      : { stufe: 'mittel', begruendung: [...was, 'nicht vom Gerät bestätigt'] };
  }
  if (ergebnis.profil && selbst) return { stufe: 'mittel', begruendung: [...was, 'Mainboard und Firmware unbekannt'] };
  if (b.modell) {
    if (!ergebnis.profil) was.push('Modell nicht in der Datenbank');
    if (selbst) was.push('Kennungen können vom Zulieferer stammen');
    return { stufe: 'gering', begruendung: was };
  }
  return { stufe: 'keine', begruendung: ['Kein Modell bekannt'] };
}

// Eine angelegte Adapterstruktur ist keine Unterstützung.
export function unterstuetzung(adapter) {
  if (!adapter) return { stufe: 'keine', text: 'Plattform unbekannt, keine Unterstützung' };
  const erprobt = (adapter.erprobung ?? []).filter((e) => e.ergebnis === 'bestanden');
  if (erprobt.length && adapter.methoden.some((m) => m.installer)) {
    return { stufe: 'installierbar-test', text: 'Nur Simulation: App im Emulator installierbar. Echte Geräte gesperrt und ungetestet' };
  }
  if (erprobt.length) {
    return { stufe: 'prototyp', text: 'Ausführbarer App-Prototyp in der Testumgebung. Installation auf dem Gerät nicht implementiert' };
  }
  return { stufe: 'keine', text: 'Nur beschrieben, nicht unterstützt' };
}

export function matrix(katalog) {
  return [...katalog.adapter.values()].map((a) => ({
    id: a.id,
    name: a.name,
    ...unterstuetzung(a),
    erprobung: (a.erprobung ?? []).map((e) => e.version ?? `${e.umgebung} API ${e.api}`),
    grenzen: a.grenzen ?? [],
  }));
}

export function stelleDar(katalog, beobachtung, { folgen = ladeFolgen() } = {}) {
  const b = beobachtung ?? {};
  const e = bewerte(katalog, b);
  const adapter = katalog.adapter.get(e.plattform.id) ?? null;

  const wege = e.wege.map((w) => {
    const f = Object.hasOwn(folgen, w.modus ?? '') ? folgen[w.modus] : folgen.kein;
    return {
      transport: w.name,
      verfahren: w.methodenname ?? 'kein Verfahren',
      methode: w.methode,
      technisch: w.technisch,
      grund: w.grund,
      implementierung: w.implementierung,
      test: w.test,
      freigabe: w.freigabe ? 'FREIGEGEBEN' : 'GESPERRT',
      sperren: w.sperren,
      aendert: f.aendert,
      bleibt: f.bleibt,
      startbildschirm: w.methode ? ERSETZBAR[w.startbildschirm] : ERSETZBAR.unbekannt,
      risiken: f.risiken,
      rueckweg: f.rueckweg,
      quellen: w.quellen,
    };
  });

  const usb = bewerteUsb(adapter, e.wege.find((w) => w.transport === 'usb')?.anschluss.status);
  return {
    geraet: {
      name: `${b.marke ?? ''} ${b.modell ?? ''}`.trim() || 'Gerät ohne Namen',
      quelle: b.quelle ?? 'manuelle Eingabe',
      klasse: e.geraet.klasse,
      plattform: e.plattform,
      faehigkeiten: e.geraet.faehigkeiten,
      diagnose: e.geraet.diagnose,
    },
    identifikation: { ...zuverlaessigkeit(b, e), merkmale: identitaet(b, e) },
    hardware: hardware(e.profil),
    systemeignung: eignung(Object.fromEntries(hardware(e.profil).map((h) => [h.id, h.wert]))),
    stufen: ordneEin(e, adapter),
    unterstuetzung: unterstuetzung(adapter),
    grenzen: adapter?.grenzen ?? [],
    status: e.status,
    grund: e.grund,
    freigegeben: e.freigegeben,
    vorschlag: e.vorschlag ? { transport: e.vorschlag.name, verfahren: e.vorschlag.methodenname, freigabe: e.vorschlag.freigabe } : null,
    usb: { arten: usb.arten, menueAufTv: usb.menueAufTv },
    wege,
  };
}
