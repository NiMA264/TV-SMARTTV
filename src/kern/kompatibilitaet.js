// Bewertet eine Beobachtung. Woher sie stammt, ist hier egal, installiert wird hier nichts.
// Fünf getrennte Achsen: Erkennung, technische Möglichkeit, Implementierung, Test, Freigabe.
import { generischesProfil } from './generisch.js';
import { markenschluessel } from './katalog.js';
import { BELASTBAR, TORE, belastbar } from './schema.js';
import { normalisiere } from './text.js';

const TECHNISCH = {
  dokumentiert: 'DOKUMENTIERT',
  'nicht-verifiziert': 'NICHT VERIFIZIERT',
  ungeklaert: 'UNGEKLÄRT',
  'nicht-vorgesehen': 'NICHT VORGESEHEN',
};
const TEST = { offen: 'NICHT GETESTET', bestanden: 'BESTANDEN', gescheitert: 'GESCHEITERT' };
const RANG_TECHNISCH = ['DOKUMENTIERT', 'ANSCHLUSS PRÜFEN'];
const RANG_MODUS = ['app', 'launcher', 'app-befristet', 'firmware'];

function ordneZu(katalog, b) {
  const marke = markenschluessel(katalog, b.marke);
  const modell = normalisiere(b.modell);
  const board = normalisiere(b.board);
  const firmware = normalisiere(b.firmware);

  const derMarke = katalog.geraete.filter((g) => markenschluessel(katalog, g.marke) === marke);
  const treffer = derMarke.filter((g) => normalisiere(g.modell) === modell);
  const familie =
    katalog.familien.find(
      (f) =>
        markenschluessel(katalog, f.hersteller) === marke &&
        f.modell_praefixe.some((p) => modell.startsWith(normalisiere(p))),
    ) ?? null;

  if (!treffer.length) {
    const aehnlich = derMarke
      .filter((g) => modell.length >= 5 && normalisiere(g.modell).slice(0, 5) === modell.slice(0, 5))
      .map((g) => g.modell);
    const hinweis = aehnlich.length ? ` Ähnlich, aber nicht übertragbar: ${aehnlich.join(', ')}.` : '';
    return {
      stufe: familie ? 'FAMILIE' : 'UNBEKANNT',
      grund: `Das Modell steht nicht in der Datenbank.${hinweis}`,
      profil: null, genau: false, geltend: false, familie,
    };
  }

  // Angegebene Werte dürfen dem Profil nie widersprechen, fehlende Profilwerte sind neutral.
  const passt = (angabe, wert) => !angabe || !normalisiere(wert) || normalisiere(wert) === angabe;
  const punkte = (g) => (board && normalisiere(g.board) === board ? 2 : 0) + (firmware && normalisiere(g.firmware) === firmware ? 1 : 0);
  const kandidaten = treffer
    .filter((g) => passt(board, g.board) && passt(firmware, g.firmware))
    .sort((x, y) => punkte(y) - punkte(x));

  let profil = kandidaten[0] ?? null;
  if (kandidaten.length > 1 && punkte(profil) === punkte(kandidaten[1])) {
    // Mehrdeutig: nur ein Profil ohne Variantenangaben darf als allgemeine Auskunft dienen.
    profil = kandidaten.find((g) => !normalisiere(g.board) && !normalisiere(g.firmware)) ?? null;
  }
  if (!profil) {
    return {
      stufe: 'MODELL',
      grund: 'Diese Mainboard- oder Firmware-Variante ist nicht eindeutig erfasst.',
      profil, genau: false, geltend: false, familie,
    };
  }

  // Der Firmwaretext wird für die Exaktheit nicht normalisiert: 1.10 und 11.0 sind verschieden.
  const firmwareGleich = Boolean(firmware) && String(profil.firmware ?? '').trim() === String(b.firmware).trim();
  const genau = Boolean(board) && normalisiere(profil.board) === board && firmwareGleich;
  return { stufe: genau ? 'VARIANTE' : 'MODELL', grund: '', profil, genau, geltend: true, familie };
}

function waehlePlattform(katalog, b, profil, familie) {
  const bekannt = (id) => typeof id === 'string' && katalog.adapter.has(id);
  const ausProfil = profil?.plattform
    ? {
        id: profil.plattform.id,
        herkunft: profil.quellen[profil.plattform.quelle].art,
        belegt: belastbar(profil.quellen, profil.plattform.quelle),
      }
    : null;
  const hinweise = [...new Set((b.hinweise ?? []).map((h) => h.plattform).filter(bekannt))];
  const eigene = bekannt(b.plattform) ? b.plattform : null;

  const andere = [...new Set([...hinweise, ...(eigene ? [eigene] : [])])].filter((id) => id !== ausProfil?.id);
  const konflikt = (ausProfil !== null && andere.length > 0) || new Set([...hinweise, ...(eigene ? [eigene] : [])]).size > 1;

  let wahl = { id: null, herkunft: 'keine Angabe', belegt: false };
  if (eigene && eigene === ausProfil?.id && ausProfil.belegt) wahl = ausProfil;
  else if (eigene) wahl = { id: eigene, herkunft: 'eigene Angabe', belegt: false };
  else if (ausProfil) wahl = ausProfil;
  else if (hinweise.length === 1) wahl = { id: hinweise[0], herkunft: 'Erkennungshinweis', belegt: false };
  else if (!hinweise.length && bekannt(familie?.plattform)) wahl = { id: familie.plattform, herkunft: 'Familienhinweis', belegt: false };

  const adapter = katalog.adapter.get(wahl.id) ?? null;
  return { ...wahl, name: adapter?.name ?? 'Unbekannt', konflikt, adapter, hinweise };
}

function bewerteAnschluss(profil, b, id) {
  const bekannt = profil?.anschluesse?.[id];
  const art = bekannt?.quelle ? profil.quellen[bekannt.quelle].art : null;
  const belegt = bekannt?.status === 'vorhanden' && BELASTBAR.includes(art);
  const eigene = b.anschluesse?.[id];
  if (['vorhanden', 'fehlt', 'unbekannt'].includes(eigene)) {
    return { status: eigene, herkunft: 'eigene Angabe', belegt: belegt && eigene === 'vorhanden' };
  }
  return { status: bekannt?.status ?? 'unbekannt', herkunft: art ?? 'keine Angabe', belegt };
}

function hardwareMaengel(profil, anforderungen = {}) {
  return Object.entries(anforderungen)
    .filter(([key, soll]) => {
      const ist = profil?.hardware?.[key]?.wert;
      if (ist === undefined) return soll !== false;
      return key === 'netzwerk' ? soll && !ist : ist < soll;
    })
    .map(([key]) => `Hardwareanforderung ${key} nicht belegt oder nicht erfüllt`);
}

function bildeWege(katalog, b, zu, plattform) {
  const { profil, genau } = zu;
  const adapter = plattform.adapter;
  const offeneTore = Object.keys(TORE).filter((k) => profil?.tore[k].status !== 'bestanden');
  const wege = [];

  for (const transport of katalog.transporte.values()) {
    const anschluss = bewerteAnschluss(profil, b, transport.id);
    const methoden = adapter?.methoden.filter((m) => m.transporte.includes(transport.id)) ?? [];

    for (const m of methoden.length ? methoden : [null]) {
      const beleg = m?.beleg ?? transport.standard;
      let technisch = TECHNISCH[beleg];
      let grund = m?.grund ?? transport.grund;
      if (!m && !adapter && transport.standard === 'ungeklaert') grund = 'Zuerst muss die Plattform des Fernsehers feststehen.';
      if (anschluss.status === 'fehlt') {
        technisch = 'KEIN ANSCHLUSS';
        grund = 'Laut Angabe nicht vorhanden. Ein Adapter hilft nur mit passendem Treiber im TV.';
      } else if (anschluss.status === 'unbekannt' && beleg === 'dokumentiert') {
        technisch = 'ANSCHLUSS PRÜFEN';
      }

      const test = m
        ? profil?.installationstests?.find(
            (t) => t.plattform === adapter.id && t.methode === m.id && t.transport === transport.id,
          )
        : undefined;

      const sperren = [];
      if (!profil || !genau) sperren.push('Modell, Mainboard und Firmware stimmen nicht exakt mit einem Profil überein');
      if (!plattform.belegt) sperren.push('Plattform ist nicht belastbar belegt');
      if (plattform.konflikt) sperren.push('Plattformangaben widersprechen sich');
      if (technisch !== 'DOKUMENTIERT') sperren.push('Weg ist nicht dokumentiert nutzbar');
      if (!anschluss.belegt) sperren.push('Anschluss ist nicht belastbar belegt');
      if (!m?.installer) sperren.push('Installer ist nicht implementiert');
      if (offeneTore.length) sperren.push(`Prüfstufen offen: ${offeneTore.join(', ')}`);
      if (test?.status !== 'bestanden') sperren.push('Dieser Weg ist an diesem Gerät nicht erfolgreich getestet');
      if (m?.modus === 'firmware' && !m.quellen?.some((q) => adapter.quellen[q].art === 'herstellerfreigabe')) {
        sperren.push('Firmwareverfahren ist nicht vom Hersteller freigegeben');
      }
      sperren.push(...hardwareMaengel(profil, m?.anforderungen));

      wege.push({
        transport: transport.id,
        name: transport.name,
        plattform: adapter?.id ?? null,
        methode: m?.id ?? null,
        methodenname: m?.name ?? null,
        modus: m?.modus ?? null,
        startbildschirm: m?.startbildschirm ?? null,
        anschluss,
        technisch,
        grund,
        quellen: m ? (m.quellen ?? []).map((q) => adapter.quellen[q].fundstelle) : (transport.quellen ?? []),
        implementierung: m?.installer ? 'VORHANDEN' : 'NICHT IMPLEMENTIERT',
        test: TEST[test?.status ?? 'offen'],
        sperren,
        freigabe: sperren.length === 0,
      });
    }
  }
  return wege;
}

// Bei Gleichstand gilt die Reihenfolge, die der Adapter für seine Methoden festlegt.
function waehleWeg(wege, methoden) {
  const rang = (liste, wert) => (liste.includes(wert) ? liste.indexOf(wert) : liste.length);
  return (
    wege
      .filter((w) => w.methode && RANG_TECHNISCH.includes(w.technisch) && w.test !== 'GESCHEITERT')
      .sort(
        (x, y) =>
          Number(y.freigabe) - Number(x.freigabe) ||
          rang(RANG_TECHNISCH, x.technisch) - rang(RANG_TECHNISCH, y.technisch) ||
          rang(RANG_MODUS, x.modus) - rang(RANG_MODUS, y.modus) ||
          rang(methoden, x.methode) - rang(methoden, y.methode),
      )[0] ?? null
  );
}

export function bewerte(katalog, beobachtung = {}) {
  const b = beobachtung ?? {};
  const zu = ordneZu(katalog, b);
  const plattform = waehlePlattform(katalog, b, zu.profil, zu.familie);
  const wege = bildeWege(katalog, b, zu, plattform);

  const tore = Object.keys(TORE);
  const mit = (status) => tore.filter((k) => zu.profil?.tore[k].status === status);
  const gescheitert = mit('gescheitert');
  const offen = mit('offen');
  const freigegeben = wege.some((w) => w.freigabe);

  let status;
  let grund;
  if (!zu.profil) {
    status = zu.stufe === 'MODELL' ? 'UNGEPRÜFT' : 'UNBEKANNT';
    grund = zu.grund;
  } else if (zu.geltend && gescheitert.length) {
    status = 'NICHT GEEIGNET';
    grund = `Gescheitert: ${gescheitert.join(', ')}.`;
  } else if (offen.length === tore.length) {
    status = 'UNGEPRÜFT';
    grund = 'Noch keine Prüfstufe ist bestanden.';
  } else if (offen.length) {
    status = 'IN PRÜFUNG';
    grund = `Noch offen: ${offen.join(', ')}.`;
  } else if (!zu.genau) {
    status = 'UNGEPRÜFT';
    grund = 'Zur Freigabe müssen Mainboard und Firmware genau übereinstimmen.';
  } else if (!freigegeben) {
    status = 'GEPRÜFT, GESPERRT';
    grund = 'Die Prüfstufen sind bestanden, aber kein Installationsweg erfüllt alle Bedingungen.';
  } else {
    status = 'FREIGEGEBEN';
    grund = 'Prüfstufen und Installationsweg sind für genau diese Variante belegt.';
  }

  return {
    geraet: generischesProfil(katalog, b, zu.profil),
    erprobung: plattform.adapter?.erprobung ?? [],
    erkennung: { stufe: zu.stufe, familie: zu.familie?.name ?? null },
    profil: zu.profil,
    plattform: {
      id: plattform.id,
      name: plattform.name,
      herkunft: plattform.herkunft,
      belegt: plattform.belegt,
      konflikt: plattform.konflikt,
      hinweise: plattform.hinweise,
    },
    runtime: {
      art: plattform.adapter?.runtime.art ?? 'unbekannt',
      grund: plattform.adapter?.runtime.grund ?? 'Plattform unbekannt.',
    },
    status,
    grund,
    wege,
    vorschlag: status === 'NICHT GEEIGNET' ? null : waehleWeg(wege, plattform.adapter?.methoden.map((m) => m.id) ?? []),
    freigegeben,
  };
}
