// Liest nur das Inhaltsverzeichnis einer APK. Nichts wird entpackt.
const ENDE = 0x06054b50;
const EINTRAG = 0x02014b50;

export function eintraege(apk) {
  for (let i = apk.length - 22; i >= Math.max(0, apk.length - 22 - 65535); i -= 1) {
    if (apk.readUInt32LE(i) !== ENDE || i + 22 + apk.readUInt16LE(i + 20) !== apk.length) continue;
    const anzahl = apk.readUInt16LE(i + 10);
    let p = apk.readUInt32LE(i + 16);
    const namen = [];
    for (let n = 0; n < anzahl; n += 1) {
      if (p + 46 > apk.length || apk.readUInt32LE(p) !== EINTRAG) throw new Error('APK-Verzeichnis beschädigt');
      const laenge = apk.readUInt16LE(p + 28);
      if (p + 46 + laenge > apk.length) throw new Error('APK-Verzeichnis beschädigt');
      namen.push(apk.toString('utf8', p + 46, p + 46 + laenge));
      p += 46 + laenge + apk.readUInt16LE(p + 30) + apk.readUInt16LE(p + 32);
    }
    return namen;
  }
  throw new Error('Keine gültige APK');
}

// Leere Liste: kein nativer Code, läuft auf jeder CPU-Architektur.
export function architekturen(namen) {
  return [...new Set(namen.map((n) => /^lib\/([^/]+)\/[^/]+\.so$/.exec(n)?.[1]).filter(Boolean))];
}
