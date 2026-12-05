# Kompaktierung der eigenen vhdx TVSMART-Bau (nur diese Datei), nach Entfernen von vollbau-0.9 (2026-11-28).
# Laeuft erhoeht nach Bestaetigung der UAC durch den Nutzer. Gleiches Verfahren wie ../kompaktieren.ps1.
$v = 'E:\DevTools\wsl\TVSMART-Bau\ext4.vhdx'
$log = 'E:\DevTools\tvsmart-arbeit\archiv-0.9\kompaktieren-protokoll.txt'
"start $(Get-Date -Format o)" | Out-File $log -Encoding utf8
"admin $(([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator))" | Out-File $log -Append -Encoding utf8
"vorher $((Get-Item $v).Length)" | Out-File $log -Append -Encoding utf8
$st = (wsl.exe -l -v | Out-String) -replace "`0", ''
$st | Out-File $log -Append -Encoding utf8
if ($st -match 'TVSMART-Bau\s+Running') { 'ABBRUCH: TVSMART-Bau laeuft' | Out-File $log -Append -Encoding utf8; exit 1 }
try {
  Optimize-VHD -Path $v -Mode Full -ErrorAction Stop
  'Optimize-VHD ok' | Out-File $log -Append -Encoding utf8
} catch {
  "Optimize-VHD Fehler: $($_.Exception.Message)" | Out-File $log -Append -Encoding utf8
}
"nachher $((Get-Item $v).Length)" | Out-File $log -Append -Encoding utf8
"ende $(Get-Date -Format o)" | Out-File $log -Append -Encoding utf8
