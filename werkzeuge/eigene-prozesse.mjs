// Prozesse, die eine Testsitzung selbst gestartet hat, eindeutig erkennen.
// Regel: Beendet wird nur, was nachweislich zum eigenen, frisch erzeugten Arbeitsordner gehört
// (Programmpfad oder Befehlszeile enthalten ihn). Gleichnamige fremde Prozesse bleiben unberührt.
import { execFileSync } from 'node:child_process';

export function eigeneAusListe(liste, ordner) {
  if (!ordner || ordner.length < 8) throw new Error('Arbeitsordner fehlt oder ist zu unspezifisch');
  // Mit Trenner am Ende, damit ein gleich beginnender fremder Ordner (abnahme-X1 und abnahme-X1-b) nicht passt.
  const k = (/[\\/]$/.test(ordner) ? ordner : `${ordner}\\`).toLowerCase();
  return liste
    .filter((p) => `${p.ExecutablePath ?? ''}\n${p.CommandLine ?? ''}`.toLowerCase().includes(k))
    .map((p) => p.ProcessId);
}

// Windows-Prozesse mit Namensanfang samt Pfad und Befehlszeile (nur lesen).
export function prozesseMitAnfang(anfang) {
  if (!/^[\w.\- ]+$/.test(anfang)) throw new Error('unzulässiger Prozessname');
  const roh = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command',
    `Get-CimInstance Win32_Process -Filter "Name LIKE '${anfang}%'" | Select-Object ProcessId,ExecutablePath,CommandLine | ConvertTo-Json -Compress`],
  { encoding: 'utf8', windowsHide: true }).trim();
  return roh ? [].concat(JSON.parse(roh)) : [];
}
