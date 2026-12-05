// Bindet ein Geheimnis (Passwort des Testschlüssels) per Windows-DPAPI an das angemeldete Konto.
// Auf der Platte liegt nur der verschlüsselte Block; entschlüsselt wird ausschließlich im Speicher.
// Klartext und Block laufen nur über stdin/stdout (Base64), nie über die Befehlszeile.
// Grenze: Wer als dasselbe Konto Code ausführt, kann entschlüsseln. Andere Konten, Administratoren
// ohne das Konto-Passwort und kopierte Dateien können es nicht.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const KOPF = 'TVS-DPAPI-1';
// Zusatzwert: ein Block aus einem anderen Zusammenhang lässt sich hier nicht entschlüsseln.
const ZWECK = 'TV-SMARTTV Testschluessel';

function ps(skript, eingabe) {
  if (process.platform !== 'win32') throw new Error('DPAPI gibt es nur unter Windows');
  const kopf = `$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; $z=[Text.Encoding]::UTF8.GetBytes('${ZWECK}'); $i=[Convert]::FromBase64String([Console]::In.ReadToEnd().Trim());`;
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', kopf + skript], {
    input: eingabe, encoding: 'ascii', stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
  }).trim();
}

export function schuetze(text) {
  return ps("[Console]::Out.Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($i,$z,'CurrentUser')))",
    Buffer.from(text, 'utf8').toString('base64'));
}

export function entschluessele(block) {
  const b64 = ps("[Console]::Out.Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Unprotect($i,$z,'CurrentUser')))", block);
  return Buffer.from(b64, 'base64').toString('utf8');
}

export function schreibeGeheimnis(datei, text) {
  writeFileSync(datei, `${KOPF}\n${schuetze(text)}\n`, { flag: 'wx' });
}

export function liesGeheimnis(datei) {
  const [kopf, block] = readFileSync(datei, 'ascii').split(/\r?\n/);
  if (kopf !== KOPF || !block) throw new Error(`Kein DPAPI-Block: ${datei}`);
  return entschluessele(block);
}
