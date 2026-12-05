// Übersetzt Funde in eine Beobachtung. Die Engine bekommt nur diese Form zu sehen.
import { markenschluessel } from '../kern/katalog.js';

export function ausBildschirm(katalog, b) {
  const h = katalog.hersteller.find((x) => x.edid?.includes(b.kennung));
  return { marke: h?.name ?? '', modell: b.name, quelle: 'Bildschirmkennung (EDID)', dienste: ['edid'], hinweise: [] };
}

export function ausNetzwerk(katalog, g) {
  const schluessel = markenschluessel(katalog, g.marke);
  const h = katalog.hersteller.find((x) => markenschluessel(katalog, x.name) === schluessel);
  return { marke: h?.name ?? g.marke, modell: g.modell, quelle: 'Netzwerk', dienste: g.dienste ?? [], hinweise: g.hinweise };
}
