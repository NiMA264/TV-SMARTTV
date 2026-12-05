# Kompaktierung der eigenen vhdx TVSMART-Bau (nur diese Datei). Laeuft erhoeht nach Bestaetigung der UAC durch den Nutzer.
$v = 'E:\DevTools\wsl\TVSMART-Bau\ext4.vhdx'
$log = 'E:\DevTools\tvsmart-arbeit\archiv\kompaktieren-protokoll.txt'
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
  $dp = "select vdisk file=`"$v`"`r`nattach vdisk readonly`r`ncompact vdisk`r`ndetach vdisk`r`n"
  $f = 'E:\DevTools\tvsmart-arbeit\archiv\diskpart-kompakt.txt'
  $dp | Out-File $f -Encoding ascii
  diskpart /s $f 2>&1 | Out-File $log -Append -Encoding utf8
  "diskpart Exit $LASTEXITCODE" | Out-File $log -Append -Encoding utf8
}
"nachher $((Get-Item $v).Length)" | Out-File $log -Append -Encoding utf8
"ende $(Get-Date -Format o)" | Out-File $log -Append -Encoding utf8
