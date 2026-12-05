// Bewertung eines Fernsehers für die USB-Nachrüstung. Hardware und Software werden getrennt geprüft.
// UNTERSTÜTZT nur, wenn alle zwölf Pflichtfelder belastbar belegt erfüllt sind. Ein belegt nicht erfülltes Feld
// ergibt NICHT UNTERSTÜTZT, ein unbelegtes UNGEPRÜFT. Beides zeigt dieselbe Meldung mit Begründung; empfohlen wird
// nie Zusatzhardware.
import { BEWERTUNGEN, BOOTFELDER, BOOTSTAND, EINSTUFUNGEN, ERMITTLUNG, FELDER, GRUENDE, MELDUNG_NICHT_UNTERSTUETZT, SYSTEMPROFIL, istBelastbar } from './felder.js';

// Sechs Ergebnisklassen (BOOTSTAND). Rein beschreibend, nie eine Freigabe. "profil_ungeeignet" hat Vorrang, weil das
// Geraet so oder so nicht in Frage kommt. Die gespeicherte Bootfaehigkeit (gespeichert) bleibt dabei sichtbar, damit die
// zusammenfassende Klasse keinen technischen Befund verdeckt.
export function bootEinstufung(eintrag, einstufung) {
  const gespeichert = eintrag.bootfaehigkeit?.status ?? 'bootmechanismus_unbekannt';
  const status = einstufung === 'ungeeignet' ? 'profil_ungeeignet' : gespeichert;
  return { status, text: BOOTSTAND[status], gespeichert, gespeichert_text: BOOTSTAND[gespeichert] };
}

// Mehrere technische Merkmale koennen gleichzeitig zutreffen. Abgeleitet aus belastbaren Feldstaenden (robust) und,
// nur fuer den im Quelltext belegten Signaturbefund, aus der Matrix. Feste Regeln, kein unscharfes Raten; so verdeckt
// keine einzelne Klasse einen Befund. standMap: feld -> Stand der dreizehn Pflichtfelder.
const assertImpl = (t) => typeof t === 'string' && /implementiert|vorhanden im (quelltext|lader)|rsa|signatur.*prüf/i.test(t)
  && !/keine angabe|nicht feststellbar|liegt nicht vor|nicht nachgewiesen|unbekannt/i.test(t);
export function bootMerkmale(felderListe, standMap = {}) {
  const g = (k) => felderListe.find((f) => f.feld === k) ?? { implementierung: null, konfiguration: null };
  const m = [];
  const push = (s, t) => m.push({ schluessel: s, text: t });
  if (standMap.usb_update === 'erfuellt') push('usb_update_dokumentiert', 'USB-Herstellerupdate dokumentiert');
  const sigImpl = assertImpl(g('signaturpruefung').implementierung);
  if (sigImpl) push('signatur_implementiert', 'Signaturprüfung implementiert');
  if (sigImpl && !/erzwungen|aktiv|bestätigt/i.test(g('signatur_erzwingung').konfiguration ?? '')) push('signatur_erzwingung_unbekannt', 'Tatsächliche Signaturerzwingung unbekannt');
  if (standMap.installationsweg !== 'erfuellt') push('usb_boot_kernel_unbekannt', 'USB-Boot eines eigenen Kernels unbekannt');
  if (['anzeige_audio', 'netzwerk', 'fernbedienung', 'tuner_treiber'].some((k) => standMap[k] !== 'erfuellt')) push('treiber_unvollstaendig', 'Hardwaretreiber unvollständig');
  return m;
}

const mb = (b) => `${(b / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;

// Welcher konkrete neue Beleg koennte die Bewertung aendern? Je Bootklasse ein fester, pruefbarer Nachweis.
const AUSLOESER = {
  usb_start_nachgewiesen: 'Nachweis der vollständigen Treiber (C) und eines belegten Rückwegs (Recovery)',
  herstellerupdate_nachgewiesen: 'Bootlader-Quelltext oder -Abbild, der den USB-Start eines eigenen Kernels ohne erzwungene Signatur zeigt, sowie Treiber und Recovery',
  fremdsystem_nachgewiesen: 'Vollständige Treiber- und Recovery-Nachweise für dieses Gerät',
  bootmechanismus_unbekannt: 'Eine belastbare Quelle (Servicehandbuch oder GPL-Quellcode) zu Boot- und Updateweg',
  schutz_ungeprueft: 'Nachweis des OTP-/Secure-Boot-Zustands eines realen Geräts (Güte A) und veröffentlichte Treiber',
  profil_ungeeignet: 'Ein verkleinertes Systemprofil oder ein auf dem USB-Stick verbleibendes System',
};

// Abgleich belegter Hardwaredaten mit dem gemessenen Bedarf des aktuellen Systemprofils. Nur ein belastbarer Beleg
// kann "ungeeignet" ergeben; "ausreichend" bleibt rechnerisch (Treiber echter Hardware sind nicht mitgemessen).
export function profilAbgleich(eintrag, profil = SYSTEMPROFIL) {
  const z = eintrag.kennzahlen;
  const aus = { profil: profil.id, stand: 'ungeprueft', unterschritten: [], ausreichend: [], offen: [] };
  if (!z || !istBelastbar(eintrag, z.beleg)) { aus.offen.push('flash', 'ram'); return aus; }
  for (const [k, name] of [['flash_bytes', 'Flash'], ['ram_bytes', 'RAM']]) {
    if (z[k] == null) aus.offen.push(name);
    else if (z[k] < profil[k]) aus.unterschritten.push(`${name} ${mb(z[k])} < ${mb(profil[k])} gemessener Bedarf`);
    else aus.ausreichend.push(`${name} ${mb(z[k])} ≥ ${mb(profil[k])} (rechnerisch)`);
  }
  if (aus.unterschritten.length) aus.stand = 'ungeeignet';
  else if (!aus.offen.length) aus.stand = 'rechnerisch_ausreichend';
  return aus;
}

// Gerätetest als Nachweis: installationsweg.nachweise.<art> = Quellen-ID eines belastbaren Gerätetests
export function geraetetestNachweis(eintrag, art) {
  const q = eintrag.installationsweg?.nachweise?.[art];
  return Boolean(q) && istBelastbar(eintrag, q) && eintrag.quellen[q].art === 'geraetetest';
}

// Die drei getrennten Bewertungen A, B, C (siehe BEWERTUNGEN)
function dreiBewertungen(eintrag, felder) {
  const aus = {};
  for (const [id, d] of Object.entries(BEWERTUNGEN)) {
    const teil = felder.filter((f) => d.felder.includes(f.feld));
    let status = gruppe(teil);
    let hinweis = null;
    if (d.geraetetest && status === 'ERFÜLLT' && !geraetetestNachweis(eintrag, d.geraetetest)) {
      status = 'UNGEPRÜFT';
      hinweis = 'Herstellerupdate per USB belegt (nur Originalpakete); Erkennung des TV-SMARTTV-Mediums ohne Gerätetest nicht nachgewiesen';
    }
    aus[id] = { kurz: d.kurz, titel: d.titel, status, hinweis, offen: teil.filter((f) => f.stand !== 'erfuellt').map((f) => f.titel) };
  }
  return aus;
}

function feldstand(eintrag, k) {
  const w = eintrag.felder[k];
  const belastbar = istBelastbar(eintrag, w.beleg);
  let stand = 'ungeprueft';
  if (w.erfuellt === true && belastbar) stand = 'erfuellt';
  else if (w.erfuellt === false && belastbar) stand = 'nicht_erfuellt';
  const hinweis = w.erfuellt !== null && !belastbar ? 'Beleg nicht belastbar (Suchauszug, Vermutung oder eigene Angabe)' : null;
  return {
    feld: k,
    titel: FELDER[k].titel,
    wert: w.wert,
    stand,
    beleg: w.beleg ? eintrag.quellen[w.beleg] : null,
    hinweis: hinweis ?? w.hinweis ?? null,
  };
}

function gruppe(felder) {
  if (felder.some((f) => f.stand === 'nicht_erfuellt')) return 'NICHT ERFÜLLT';
  if (felder.every((f) => f.stand === 'erfuellt')) return 'ERFÜLLT';
  return 'UNGEPRÜFT';
}

export function bewerteNachruestung(eintrag) {
  const felder = Object.keys(FELDER).map((k) => feldstand(eintrag, k));
  const hw = felder.filter((f) => FELDER[f.feld].gruppe === 'hardware');
  const sw = felder.filter((f) => FELDER[f.feld].gruppe === 'software');
  const hardware = gruppe(hw), software = gruppe(sw);

  let status = 'UNGEPRÜFT';
  if (hardware === 'NICHT ERFÜLLT' || software === 'NICHT ERFÜLLT') status = 'NICHT UNTERSTÜTZT';
  else if (hardware === 'ERFÜLLT' && software === 'ERFÜLLT') status = 'UNTERSTÜTZT';

  const gruende = new Set();
  for (const f of felder) {
    if (f.stand === 'nicht_erfuellt') gruende.add(FELDER[f.feld].grund);
    else if (f.stand === 'ungeprueft') gruende.add(FELDER[f.feld].grund_ungeprueft ?? FELDER[f.feld].grund);
  }
  const reihenfolge = Object.keys(GRUENDE);
  const begruendung = [...gruende].sort((a, b) => reihenfolge.indexOf(a) - reihenfolge.indexOf(b)).map((g) => GRUENDE[g]);

  const naechste = felder
    .filter((f) => f.stand === 'ungeprueft')
    .map((f) => ({ feld: f.feld, titel: f.titel, wege: FELDER[f.feld].ermittlung.map((m) => ERMITTLUNG[m]) }));

  const bewertungen = dreiBewertungen(eintrag, felder);
  const freigabe = status === 'UNTERSTÜTZT' && Object.values(bewertungen).every((b) => b.status === 'ERFÜLLT');
  if (status === 'UNTERSTÜTZT' && !freigabe) status = 'UNGEPRÜFT';
  if (bewertungen.usb_erkennung.hinweis) begruendung.push(GRUENDE.usb_erkennung);
  // Einstufung: nur die Freigabe ergibt "kompatibel"; der Profilabgleich aendert den Status nicht (kein allgemeiner
  // Ausschluss allein wegen der heutigen Systemgroesse), sperrt aber jede Freigabe.
  const profil = profilAbgleich(eintrag);
  let einstufung = 'ungeprueft';
  if (status === 'NICHT UNTERSTÜTZT' || profil.stand === 'ungeeignet') einstufung = 'ungeeignet';
  else if (freigabe) einstufung = 'kompatibel';
  if (profil.stand === 'ungeeignet') begruendung.push(`${EINSTUFUNGEN.ungeeignet}: ${profil.unterschritten.join('; ')}`);
  const frei = freigabe && einstufung === 'kompatibel';
  if (freigabe && !frei) status = 'UNGEPRÜFT';
  // Bootfaehigkeitsmatrix nur zur Anzeige aufbereiten; sie hat keinen Einfluss auf Status, Bewertungen oder Freigabe.
  const bf = eintrag.bootfaehigkeit;
  const bootFelder = Object.entries(BOOTFELDER).map(([k, titel]) => ({
    feld: k, titel,
    implementierung: bf?.felder?.[k]?.implementierung ?? null,
    konfiguration: bf?.felder?.[k]?.konfiguration ?? null,
    beleg: bf?.felder?.[k]?.beleg ? eintrag.quellen[bf.felder[k].beleg] : null,
  }));
  const standMap = Object.fromEntries(felder.map((f) => [f.feld, f.stand]));
  const boot = { ...bootEinstufung(eintrag, einstufung), merkmale: bootMerkmale(bootFelder, standMap), felder: bootFelder };
  // Entscheidungslogik je Gerät (USB-08): vier Fragen, automatisch aus den Feldständen und dem Profilabgleich.
  const entscheidungslogik = {
    nachgewiesen: felder.filter((f) => f.stand === 'erfuellt').map((f) => f.titel),
    unbekannt: felder.filter((f) => f.stand === 'ungeprueft').map((f) => f.titel),
    nicht_erfuellt_profil: profil.unterschritten,
    ausloeser: AUSLOESER[boot.status],
  };
  return {
    id: eintrag.id,
    status,
    einstufung,
    einstufung_text: EINSTUFUNGEN[einstufung],
    boot,
    entscheidungslogik,
    profil,
    bewertungen,
    freigabe: frei,
    befunde: (eintrag.befunde ?? []).map((b) => ({ ...b, quelle: eintrag.quellen[b.beleg] })),   // nur Anzeige, ohne Einfluss
    entscheidung: eintrag.entscheidung ?? { stand: 'offen', grund: 'Noch nicht entschieden' },   // ebenfalls ohne Einfluss
    hardware: { status: hardware, felder: hw },
    software: { status: software, felder: sw },
    meldung: status === 'UNTERSTÜTZT' ? null : MELDUNG_NICHT_UNTERSTUETZT,
    begruendung,
    naechste,
    simulation: eintrag.simulation === true,
  };
}
