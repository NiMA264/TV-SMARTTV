// Last des Prüfrechners während einer Messung, damit Zeitmessungen unter TCG eingeordnet werden können.
//
// Bisher: Win32_Processor.LoadPercentage. Auf diesem Rechner liefert der Wert durchgehend 0 (nachgewiesen
// 2026-11-25, gleichzeitig 73 % tatsächliche Last); die WMI-Leistungsklassen (Win32_PerfFormattedData_*) fehlen.
// Jetzt:
//   - Gesamtlast aus den Zeiten aller logischen Kerne (os.cpus(), unter Windows aus dem Kernel), als Differenz
//     über ein Messfenster. Sprachunabhängig, ohne Leistungsindikatoren.
//   - Last je Prozess aus der verbrauchten Prozessorzeit (Get-Process, Differenz über dasselbe Fenster),
//     in Prozent der gesamten Rechenleistung. Eigene Prozesse werden nur gekennzeichnet, nie beeinflusst.
// Fremde Prozesse werden nur gelesen. Nichts wird beendet, pausiert oder in der Priorität verändert.
import { execFileSync } from 'node:child_process';
import { cpus } from 'node:os';
import { setTimeout as warte } from 'node:timers/promises';

function summe(c) { return Object.values(c.times).reduce((a, b) => a + b, 0); }

export function lastAus(a, b) {
  let gesamt = 0, leer = 0;
  b.forEach((c, i) => { gesamt += summe(c) - summe(a[i]); leer += c.times.idle - a[i].times.idle; });
  return gesamt > 0 ? Math.round(1000 * (1 - leer / gesamt)) / 10 : null;
}

// Prozesse mit der größten Last im Fenster. Ein PowerShell-Aufruf misst Anfang und Ende selbst (Zeitstempel).
const PS = `$k=[Environment]::ProcessorCount
$a=@{}; $t0=[DateTime]::UtcNow; Get-Process | ForEach-Object { $a[$_.Id]=$_.TotalProcessorTime.TotalSeconds }
Start-Sleep -Milliseconds MS
$t1=[DateTime]::UtcNow; $d=($t1-$t0).TotalSeconds
Get-Process | ForEach-Object { if($a.ContainsKey($_.Id) -and $_.Id -ne $PID){ $p=($_.TotalProcessorTime.TotalSeconds-$a[$_.Id])/$d/$k*100; if($p -ge 0.5){ [pscustomobject]@{n=$_.ProcessName;pid=$_.Id;p=[math]::Round($p,1)} } } } |
  Sort-Object p -Descending | Select-Object -First 8 | ConvertTo-Json -Compress`;

// WSL-VM: enthält Bau und QEMU dieser Abnahme, aber auch andere WSL-Distributionen.
const WSL = /^(vmmem|vmmemwsl|vmwp)$/i;

export function einordnen(prozesse, eigenePid = process.pid) {
  return prozesse.map((x) => ({ ...x, art: x.pid === eigenePid || x.n === 'wsl' || x.n === 'wslhost' ? 'eigen' : WSL.test(x.n) ? 'wsl_vm' : 'fremd' }));
}

export async function rechnerlast(ms = 2000) {
  const a = cpus();
  let prozesse = [];
  try {
    const aus = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS.replace('MS', String(ms))],
      { encoding: 'utf8', windowsHide: true, timeout: ms + 30000 }).trim();
    const j = aus ? JSON.parse(aus) : [];
    prozesse = einordnen(Array.isArray(j) ? j : [j]);
  } catch { /* Prozessliste nicht verfügbar; die Gesamtlast genügt */ }
  // Falls der Aufruf schneller war als das Fenster, auf das Fenster warten (Gesamtlast über dieselbe Dauer).
  await warte(0);
  const b = cpus();
  const fremd = prozesse.filter((x) => x.art === 'fremd');
  return {
    gesamt_prozent: lastAus(a, b),
    kerne: b.length,
    fremd_prozent: Math.round(10 * fremd.reduce((s, x) => s + x.p, 0)) / 10,
    wsl_vm_prozent: Math.round(10 * prozesse.filter((x) => x.art === 'wsl_vm').reduce((s, x) => s + x.p, 0)) / 10,
    // Prozesse ohne lesbare Prozessorzeit (z. B. die WSL-VM vmmem ohne Administratorrechte) stecken hier:
    nicht_zuordenbar_prozent: Math.max(0, Math.round(10 * ((lastAus(a, b) ?? 0) - prozesse.reduce((s, x) => s + x.p, 0))) / 10),
    groesste: prozesse.slice(0, 5).map((x) => `${x.n}:${x.p}%${x.art === 'fremd' ? '' : `(${x.art})`}`),
  };
}

if (process.argv[1] && process.argv[1].endsWith('rechnerlast.mjs')) console.log(JSON.stringify(await rechnerlast()));
