// Beobachtet den PC wÃ¤hrend einer Abnahme, nur lesend: node werkzeuge/systembeobachtung.mjs DATEI.jsonl [PROZESSPRÃ„FIX]
// Je Sekunde eine Zeile: CPU gesamt, freier Speicher, Vordergrundfenster, Audiodienst, AudiogerÃ¤te,
// Zustand und CPU-Zeit der Simulatorprozesse, die fÃ¼nf CPU-stÃ¤rksten Prozesse.
// Endet, wenn die Eltern-Eingabe geschlossen wird oder nach SIGTERM.
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const SKRIPT = (praefix) => `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public static class Fenster {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetWindowThreadProcessId(IntPtr h, out int pid);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("kernel32.dll")] public static extern bool GetSystemTimes(out long leer, out long kern, out long benutzer);
}
"@
Add-Type -AssemblyName Microsoft.VisualBasic
$rechner = New-Object Microsoft.VisualBasic.Devices.ComputerInfo
$kerne = [Environment]::ProcessorCount
$vorher = @{}; $vorherCpu = $null; $n = 0; $geraete = $null
while ($true) {
  $t = Get-Date
  $h = [Fenster]::GetForegroundWindow(); $fpid = 0; [void][Fenster]::GetWindowThreadProcessId($h, [ref]$fpid)
  $vorn = (Get-Process -Id $fpid).ProcessName
  $audio = (Get-Service Audiosrv).Status.ToString()
  # Geraeteabfrage ueber WMI ist teuer: nur jede zehnte Probe.
  if ($n % 10 -eq 0) { $geraete = @(Get-CimInstance Win32_SoundDevice | Where-Object { $_.Status -eq 'OK' }).Count }
  # CPU gesamt aus GetSystemTimes (Kernzeit enthaelt die Leerlaufzeit). Die WMI-Leistungsklassen sind auf
  # diesem PC nicht registriert, Win32_Processor.LoadPercentage bleibt leer.
  $leer = 0L; $kern = 0L; $benutzer = 0L; [void][Fenster]::GetSystemTimes([ref]$leer, [ref]$kern, [ref]$benutzer)
  $cpu = $null
  if ($vorherCpu) { $gesamt = ($kern - $vorherCpu[1]) + ($benutzer - $vorherCpu[2]); if ($gesamt -gt 0) { $cpu = [math]::Round(100 * ($gesamt - ($leer - $vorherCpu[0])) / $gesamt, 1) } }
  $vorherCpu = @($leer, $kern, $benutzer)
  # Prozesszeiten geschuetzter Prozesse abzufragen kostet hier 4-6 s Rechenzeit; daher nur alle 30 Proben
  # und nur Prozesse der Benutzersitzung. Wert: ms Rechenzeit seit der letzten Liste.
  $top = $null
  if ($n % 30 -eq 0) {
    $sitzung = (Get-Process -Id $PID).SessionId
    $jetzt = @{}; $last = @()
    foreach ($p in Get-Process | Where-Object { $_.SessionId -eq $sitzung }) { $ms = $p.TotalProcessorTime.TotalMilliseconds; if ($ms -ne $null) { $jetzt[$p.Id] = $ms; if ($vorher.ContainsKey($p.Id) -and $ms -ge $vorher[$p.Id]) { $last += [pscustomobject]@{ n = $p.ProcessName; ms = [math]::Round($ms - $vorher[$p.Id]) } } } }
    $top = @($last | Sort-Object ms -Descending | Select-Object -First 5 | ForEach-Object { "$($_.n):$($_.ms)" })
    $vorher = $jetzt
  }
  $sim = @(Get-Process -Name '${praefix}*' | ForEach-Object {
    $ms = $_.TotalProcessorTime.TotalMilliseconds
    [pscustomobject]@{ pid = $_.Id; antwortet = $_.Responding; cpu_ms_gesamt = if ($ms -ne $null) { [math]::Round($ms) } else { $null }; mb = [math]::Round($_.WorkingSet64 / 1MB); minimiert = if ($_.MainWindowHandle -ne 0) { [Fenster]::IsIconic($_.MainWindowHandle) } else { $null } }
  })
  $eigen = [math]::Round((Get-Process -Id $PID).TotalProcessorTime.TotalMilliseconds)
  $n++
  [pscustomobject]@{ zeit = $t.ToString('o'); cpu = $cpu; kerne = $kerne; frei_mb = [math]::Round($rechner.AvailablePhysicalMemory / 1MB); vorne = $vorn; audio = $audio; audiogeraete = $geraete; top = $top; sim = $sim; beobachter_cpu_ms_gesamt = $eigen } | ConvertTo-Json -Compress -Depth 4
  $rest = 1000 - ((Get-Date) - $t).TotalMilliseconds
  if ($rest -gt 0) { Start-Sleep -Milliseconds $rest }
}`;

export function beobachte(datei, praefix = 'webOS_TV') {
  const aus = createWriteStream(datei, { flags: 'a' });
  const exe = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== 'PSMODULEPATH'));
  const p = spawn(exe, ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(SKRIPT(praefix), 'utf16le').toString('base64')],
    { env, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  p.stdout.pipe(aus);
  return { stoppe: () => new Promise((fertig) => { p.once('exit', () => aus.end(fertig)); p.kill(); }) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const b = beobachte(process.argv[2], process.argv[3]);
  process.on('SIGTERM', () => b.stoppe().then(() => process.exit(0)));
  process.on('SIGINT', () => b.stoppe().then(() => process.exit(0)));
}
