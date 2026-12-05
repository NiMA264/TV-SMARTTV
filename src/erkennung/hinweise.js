// Macht aus Signalen Plattformhinweise. Ein Hinweis ist nie ein Nachweis.
export function plattformHinweise(adapter, signale) {
  const funde = [];
  for (const a of adapter.values()) {
    for (const signal of signale) {
      const muster = a.erkennung?.[signal.kanal] ?? [];
      const wert = String(signal.wert).toLowerCase();
      const passend = muster.find((m) => wert.includes(m.toLowerCase()));
      if (!passend) continue;
      funde.push({ plattform: a.id, kanal: signal.kanal, beleg: passend, allgemein: a.allgemein === true });
      break;
    }
  }
  // Eine spezielle Plattform (z. B. auf Linux-Basis) geht der allgemeinen vor.
  const speziell = funde.filter((f) => !f.allgemein);
  return (speziell.length ? speziell : funde).map(({ plattform, kanal, beleg }) => ({ plattform, kanal, beleg }));
}
