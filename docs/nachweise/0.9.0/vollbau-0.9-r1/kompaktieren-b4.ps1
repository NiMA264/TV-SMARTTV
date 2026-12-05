# Kompaktierung der eigenen vhdx TVSMART-Bau (nur diese Datei) nach Entfernen von s3-x86-a/b und s3-arm-a3/b3 (Freigabe "Ja, vier löschen") (2026-11-29).
# Laeuft erhoeht nach Bestaetigung der UAC durch den Nutzer. Gleiches Verfahren wie
# ../speicher/archiv-vollbau-0.9/kompaktieren.ps1; bei "Datei belegt" (0x80070020, siehe dort Versuch 1) bis zu drei
# Versuche im Abstand von 20 s. Bricht ab, wenn TVSMART-Bau laeuft.
$v = 'E:\DevTools\wsl\TVSMART-Bau\ext4.vhdx'
$log = 'E:\DevTools\tvsmart-arbeit\kompaktieren-b4-protokoll.txt'
"start $(Get-Date -Format o)" | Out-File $log -Encoding utf8
"admin $(([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator))" | Out-File $log -Append -Encoding utf8
"vorher $((Get-Item $v).Length)" | Out-File $log -Append -Encoding utf8
$st = (wsl.exe -l -v | Out-String) -replace "`0", ''
$st | Out-File $log -Append -Encoding utf8
if ($st -match 'TVSMART-Bau\s+Running') { 'ABBRUCH: TVSMART-Bau laeuft' | Out-File $log -Append -Encoding utf8; exit 1 }
for ($i = 1; $i -le 3; $i++) {
  try {
    Optimize-VHD -Path $v -Mode Full -ErrorAction Stop
    "Versuch $i Optimize-VHD ok" | Out-File $log -Append -Encoding utf8
    break
  } catch {
    "Versuch $i Optimize-VHD Fehler: $($_.Exception.Message)" | Out-File $log -Append -Encoding utf8
    if ($i -lt 3) { Start-Sleep -Seconds 20 }
  }
}
"nachher $((Get-Item $v).Length)" | Out-File $log -Append -Encoding utf8
"ende $(Get-Date -Format o)" | Out-File $log -Append -Encoding utf8
