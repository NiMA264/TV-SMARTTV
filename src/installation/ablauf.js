// Der eine Schreibablauf für alle Adapter und Richtlinien.
// Wer ihn aufruft, hat vorher entschieden, ob überhaupt geschrieben werden darf.

export async function fuehreAus({
  installer, kontext, istZiel, erwartet, bestaetige, signal, paket, protokoll, ende,
  erfolg = 'INSTALLIERT',
}) {
  const schritt = (name) => protokoll.push(name);

  let sicherung;
  try {
    if (signal?.aborted) return ende('ABGEBROCHEN', 'Vor Beginn abgebrochen');
    if (!(await istZiel(kontext()))) return ende('GESPERRT', 'Angeschlossenes Gerät stimmt nicht überein');
    schritt('gerät bestätigt');

    if ((await bestaetige?.(erwartet)) !== erwartet) return ende('ABGEBROCHEN', 'Nicht bestätigt');
    schritt('zustimmung erteilt');

    sicherung = await installer.sichere(kontext());
    if (sicherung?.verifiziert !== true) return ende('GESPERRT', 'Keine verifizierte Sicherung');
    schritt('gesichert');

    if (!(await istZiel(kontext()))) return ende('GESPERRT', 'Gerät hat sich vor dem Schreiben geändert');
    if (signal?.aborted) return ende('ABGEBROCHEN', 'Vor dem Schreiben abgebrochen');
  } catch (e) {
    return ende('FEHLER', `Vor dem Schreiben fehlgeschlagen, nichts installiert: ${e?.message ?? 'unbekannter Fehler'}`);
  }

  // Ab hier muss jeder Fehler in die Wiederherstellung führen.
  const schreibkontext = () => ({ ...kontext(), sicherung, ...(paket ? { paket: Buffer.from(paket) } : {}) });
  let ursache;
  try {
    schritt('schreiben begonnen');
    await installer.installiere(schreibkontext());
    if (signal?.aborted) ursache = 'Während des Schreibens abgebrochen';
    else if ((await installer.pruefe(schreibkontext())) !== true) ursache = 'Nachprüfung fehlgeschlagen';
  } catch (e) {
    ursache = e?.message || 'Installer meldete einen Fehler';
  }
  if (!ursache) {
    schritt('nachgeprüft');
    return ende(erfolg, 'Ergebnis am Gerät nachgeprüft');
  }

  let hinweis = '';
  try {
    // Eine Wiederherstellung darf das Abbruchsignal nicht erben.
    const ctx = { ...kontext(), signal: undefined };
    await installer.stelleWiederHer(ctx, sicherung);
    if ((await installer.pruefeWiederherstellung(ctx, sicherung)) === true) {
      schritt('wiederhergestellt');
      return ende('WIEDERHERGESTELLT', ursache);
    }
  } catch (e) {
    if (e?.message) hinweis = `. Wiederherstellung: ${e.message}`;
  }
  return ende('WIEDERHERSTELLUNG FEHLGESCHLAGEN', `${ursache}${hinweis}`);
}
