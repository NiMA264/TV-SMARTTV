# Kompaktierung der eigenen vhdx TVSMART-Bau (nur diese Datei), nach der Loeschung vom 2026-12-01.
# Wird vom Nutzer erhoeht (UAC) gestartet. Gleiches Verfahren wie docs/nachweise/0.9.0/speicher/kompaktieren.ps1.
# Voraussetzung: TVSMART-Bau ist beendet (wsl --terminate TVSMART-Bau), sonst Abbruch ohne Aenderung.
$v = 'E:\DevTools\wsl\TVSMART-Bau\ext4.vhdx'
$log = 'E:\DevTools\tvsmart-arbeit\speicher-2026-12-01\kompaktieren-protokoll.txt'
"start $(Get-Date -Format o)" | Out-File $log -Encoding utf8
"admin $(([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator))" | Out-File $log -Append -Encoding utf8
"vorher $((Get-Item $v).Length)" | Out-File $log -Append -Encoding utf8
$st = (wsl.exe -l -v | Out-String) -replace "`0", ''
$st | Out-File $log -Append -Encoding utf8
if ($st -match 'TVSMART-Bau\s+Running') { 'ABBRUCH: TVSMART-Bau laeuft' | Out-File $log -Append -Encoding utf8; exit 1 }
# Nachtrag nach Versuch 1 (0x80070020 direkt nach dem Stopp, wie am 2026-11-28): warten, bis die Datei frei ist (max. 120 s).
$frei = $false
for ($i = 0; $i -lt 24 -and -not $frei; $i++) {
  try { $fs = [IO.File]::Open($v, 'Open', 'Read', 'None'); $fs.Close(); $frei = $true } catch { Start-Sleep -Seconds 5 }
}
"datei_frei $frei nach $($i * 5) s" | Out-File $log -Append -Encoding utf8
if (-not $frei) { 'ABBRUCH: vhdx weiter in Benutzung' | Out-File $log -Append -Encoding utf8; exit 1 }
try {
  Optimize-VHD -Path $v -Mode Full -ErrorAction Stop
  'Optimize-VHD ok' | Out-File $log -Append -Encoding utf8
} catch {
  "Optimize-VHD Fehler: $($_.Exception.Message)" | Out-File $log -Append -Encoding utf8
}
"nachher $((Get-Item $v).Length)" | Out-File $log -Append -Encoding utf8
"ende $(Get-Date -Format o)" | Out-File $log -Append -Encoding utf8
