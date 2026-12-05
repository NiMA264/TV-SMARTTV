// Übersicht der USB-Wege je TV-Plattform (Priorität A), abgeleitet aus den Plattformadaptern (plattformen/*/adapter.json)
// und ihren Quellen. Keine eigene Datenhaltung: was ein Adapter nicht belegt, bleibt ungeklärt.
const STUFE = {
  dokumentiert: 'dokumentiert',
  'nicht-verifiziert': 'möglich, nicht verifiziert',
  ungeklaert: 'ungeklärt',
  'nicht-vorgesehen': 'nicht vorgesehen',
};

export function usbWege(katalog) {
  const zeilen = [];
  for (const a of [...katalog.adapter.values()].sort((x, y) => x.name.localeCompare(y.name, 'de'))) {
    const eintrag = (k) => {
      const e = a.usb?.[k];
      return {
        stand: STUFE[e?.beleg ?? 'ungeklaert'],
        grund: e?.grund ?? 'Für diese Plattform nicht belegt.',
        quellen: (e?.quellen ?? []).map((q) => a.quellen[q]?.fundstelle).filter(Boolean),
      };
    };
    const installation = eintrag('installation');
    const app = eintrag('datentraeger');
    // Eigenes System per USB: nirgends belegt. Ein dokumentierter Weg der Art 3 (z. B. ADB) installiert eine App,
    // kein Betriebssystem; ein Herstellerupdate nimmt nur Originalfirmware an.
    zeilen.push({
      plattform: a.id,
      name: a.name,
      herstellerupdate: eintrag('update'),
      app,
      installationsweg: installation,
      eigenes_system: {
        stand: 'nicht belegt',
        grund: 'In den Quellen dieses Projekts ist für keine Plattform ein Weg belegt, ein fremdes System per USB zu installieren. Belegte Herstellerupdates nehmen nur Originalfirmware an.',
      },
    });
  }
  return zeilen;
}
