// Speicherrahmen der Bau-Distribution: eine Quelle für Bau- und Abnahmewächter (os/bauhost/speicherrahmen.conf).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { WURZEL } from '../src/kern/katalog.js';

export function leseRahmen(datei = join(WURZEL, 'os', 'bauhost', 'speicherrahmen.conf'), umgebung = process.env) {
  const werte = {};
  if (existsSync(datei)) {
    for (const z of readFileSync(datei, 'utf8').split(/\r?\n/)) {
      const m = /^([A-Z_]+)=(.*)$/.exec(z.trim());
      if (m) werte[m[1]] = m[2].trim();
    }
  }
  const zahl = (k, v) => { const n = Number(v); if (!Number.isFinite(n) || n <= 0) throw new Error(`speicherrahmen.conf: ${k} ungültig`); return n; };
  // Eine Umgebungsvariable darf den Rahmen nur enger machen, nie weiter.
  const rahmen = Math.min(zahl('RAHMEN_GB', werte.RAHMEN_GB ?? 55), umgebung.TVS_RAHMEN_GB ? zahl('TVS_RAHMEN_GB', umgebung.TVS_RAHMEN_GB) : Infinity);
  return {
    rahmen: rahmen * 1e9,
    // ebenso die Reserve: nur größer, nie kleiner als in der Datei
    reserve: Math.max(zahl('RESERVE_GB', werte.RESERVE_GB ?? 2), umgebung.TVS_RESERVE_GB ? zahl('TVS_RESERVE_GB', umgebung.TVS_RESERVE_GB) : 0) * 1e9,
    minFrei: zahl('LAUFWERK_MIN_FREI_GB', werte.LAUFWERK_MIN_FREI_GB ?? 50) * 1e9,
    vhdx: umgebung.TVS_VHDX ?? werte.VHDX ?? 'E:\\DevTools\\wsl\\TVSMART-Bau\\ext4.vhdx',
  };
}

// Freier Platz des Laufwerks (Windows), ohne Administratorrechte.
export function laufwerkFrei(pfad) {
  if (process.platform !== 'win32') return null;
  const lw = pfad.slice(0, 1).toUpperCase();
  const aus = execFileSync('powershell.exe', ['-NoProfile', '-Command', `(Get-PSDrive ${lw}).Free`], { encoding: 'utf8' });
  const n = Number(aus.trim());
  return Number.isFinite(n) ? n : null;
}

// Prüft den Rahmen. Wirft mit Begründung, wenn er überschritten würde. messung erlaubt Tests ohne Dateisystem.
export function pruefeRahmen(r = leseRahmen(), messung = null) {
  const groesse = messung ? messung.groesse : (existsSync(r.vhdx) ? statSync(r.vhdx).size : null);
  const frei = messung ? messung.frei : laufwerkFrei(r.vhdx);
  if (groesse !== null && groesse + r.reserve > r.rahmen) {
    throw new Error(`Speicherrahmen: vhdx ${(groesse / 1e9).toFixed(2)} GB + Reserve ${(r.reserve / 1e9).toFixed(1)} GB über ${(r.rahmen / 1e9).toFixed(0)} GB`);
  }
  if (frei !== null && frei < r.minFrei) {
    throw new Error(`Speicherrahmen: Laufwerk der vhdx hat nur ${(frei / 1e9).toFixed(1)} GB frei (Minimum ${(r.minFrei / 1e9).toFixed(0)} GB)`);
  }
  return { groesse, frei };
}
