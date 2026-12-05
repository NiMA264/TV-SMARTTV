// Generisches Profil: gilt für jedes Gerät, auch von unbekannten Herstellern.
// Es enthält nur Erkanntes und sichere Diagnose, nie einen Installationsweg.
import { markenschluessel } from './katalog.js';
import { belastbar } from './schema.js';

export function klassifiziere(katalog, beobachtung, profil = null) {
  const { klassen, regeln } = katalog.geraeteklassen;
  const b = beobachtung ?? {};
  const ergebnis = (id, herkunft, belegt = false) => ({
    id,
    name: klassen.get(id)?.name ?? 'Unbekannte Geräteklasse',
    // null heißt: unbekannt, ob im Fernseher oder daneben.
    extern: klassen.get(id)?.extern ?? null,
    herkunft,
    belegt,
  });

  if (klassen.has(profil?.klasse?.wert)) {
    const { wert, quelle } = profil.klasse;
    return ergebnis(wert, profil.quellen[quelle].art, belastbar(profil.quellen, quelle));
  }
  if (klassen.has(b.klasse) && b.klasse !== 'unbekannt') return ergebnis(b.klasse, b.klassenherkunft ?? 'eigene Angabe');

  const modell = String(b.modell ?? '').slice(0, 300);
  const treffer = regeln.filter(
    (r) => (!r.marke || markenschluessel(katalog, r.marke) === markenschluessel(katalog, b.marke)) && r.muster.test(modell),
  );
  const arten = new Set(treffer.map((r) => r.klasse));
  if (arten.size > 1) return ergebnis('unbekannt', 'widersprüchliche Hinweise');
  if (!arten.size) return ergebnis('unbekannt', 'keine Angabe');
  return ergebnis(treffer[0].klasse, `Hinweis aus Modellname (${treffer[0].art})`);
}

export function generischesProfil(katalog, beobachtung, profil = null) {
  const b = beobachtung ?? {};
  const dienste = Array.isArray(b.dienste) ? b.dienste.map((d) => String(d).toLowerCase()) : [];
  const faehigkeiten = katalog.faehigkeiten
    .filter((f) => f.muster.some((m) => dienste.some((d) => d.includes(m.toLowerCase()))))
    .map(({ id, name }) => ({ id, name }));
  const ids = new Set(faehigkeiten.map((f) => f.id));
  const diagnose = katalog.diagnose.filter((d) => !d.wenn || ids.has(d.wenn)).map(({ id, text }) => ({ id, text }));
  return { klasse: klassifiziere(katalog, b, profil), faehigkeiten, diagnose };
}
