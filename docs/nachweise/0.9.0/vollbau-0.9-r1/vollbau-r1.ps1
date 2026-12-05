# R1-S3-1 Phase C (Freigabe 2026-11-29): je Architektur zwei saubere Vollbauten aus dem Export von 459ef7c in neuen,
# leeren Ordnern mit VERSCHIEDEN LANGEN absoluten Pfaden. Kein inkrementeller Bau, keine Wiederverwendung von
# Bauausgaben. Reihenfolge seriell; ARM-Medien wie bisher aus dem jeweiligen x86-Bau (a -> a, bbbbb -> bbbbb).
# Nichts wird geloescht.
$ErrorActionPreference = 'Continue'
Set-Location F:\Projekte\TV-SMARTTV
$q = '/opt/tvsmart/quelle-0.9.0-459ef7c'
$v = '/opt/tvsmart/vollbau-0.9-r1'
$log = 'E:\DevTools\tvsmart-arbeit\vollbau-0.9-r1-konsole.txt'
function L($t) { $t | Out-File -Append -Encoding utf8 $log }
function Bau($name, $arch, $medien) {
  $a = @('werkzeuge/bau.mjs', '--name', $name, '--arch', $arch, '--ausgabe', "$v/$name", '--pruefbau', '--quelle', $q, '--version', '0.9.0')
  if ($medien) { $a += @('--medien', $medien) }
  L "=== Bau $name ($arch) $(Get-Date -Format s)"
  & node @a 2>&1 | Out-File -Append -Encoding utf8 $log
  $c = $LASTEXITCODE
  L "=== Bau $name Exitcode $c $(Get-Date -Format s) vhdx $((Get-Item 'E:\DevTools\wsl\TVSMART-Bau\ext4.vhdx').Length)"
  return $c
}
function Vergleich($a, $b) {
  L "=== Vergleich $a gegen $b $(Get-Date -Format s)"
  wsl -d TVSMART-Bau -u root -- sh "$q/os/bauhost/vergleiche.sh" "$v/$a" "$v/$b" 2>&1 | Out-File -Encoding utf8 "E:\DevTools\tvsmart-arbeit\vergleich-0.9-r1-$a-$b.txt"
  L "=== Vergleich Exitcode $LASTEXITCODE"
  wsl -d TVSMART-Bau -u root -- sh /mnt/e/DevTools/tvsmart-arbeit/r1-zusatz.sh "$v/$a" "$v/$b" 2>&1 | Out-File -Encoding utf8 "E:\DevTools\tvsmart-arbeit\vergleich-0.9-r1-legalinfo-$a-$b.txt"
  L "=== Zusatz legal-info Exitcode $LASTEXITCODE"
}
"=== start $(Get-Date -Format s) vhdx $((Get-Item 'E:\DevTools\wsl\TVSMART-Bau\ext4.vhdx').Length)" | Out-File -Encoding utf8 $log
wsl -d TVSMART-Bau -u root -- sh "$q/os/bauhost/versionen.sh" 2>&1 | Out-File -Append -Encoding utf8 $log
wsl -d TVSMART-Bau -u root -- sh "$q/os/bauhost/quellen-sperre.sh" pruefe 2>&1 | Out-File -Append -Encoding utf8 $log
if ((Bau 'r1-x86-a' 'x86_64' $null) -ne 0) { L "=== ende FEHLER"; exit 1 }
if ((Bau 'r1-x86-bbbbb' 'x86_64' $null) -ne 0) { L "=== ende FEHLER"; exit 1 }
Vergleich 'r1-x86-a' 'r1-x86-bbbbb'
# Abhaengigkeit: r1-arm-a nimmt die Medien aus r1-x86-a, r1-arm-bbbbb aus r1-x86-bbbbb. Vor den ARM-Bauten
# muessen beide Mediensaetze bytegleich sein (SHA-256 je Datei); sonst Abbruch ohne ARM-Bau.
L "=== Medienpruefung $(Get-Date -Format s)"
wsl -d TVSMART-Bau -u root -- sh /mnt/e/DevTools/tvsmart-arbeit/r1-medien.sh "$v/r1-x86-a/target/usr/share/tvs/medien" "$v/r1-x86-bbbbb/target/usr/share/tvs/medien" 2>&1 | Out-File -Encoding utf8 'E:\DevTools\tvsmart-arbeit\vollbau-0.9-r1-medien.txt'
$mc = $LASTEXITCODE
L "=== Medienpruefung Exitcode $mc"
if ($mc -ne 0) { L "=== ende FEHLER Medien verschieden oder nicht pruefbar, kein ARM-Bau"; exit 1 }
if ((Bau 'r1-arm-a' 'aarch64' "$v/r1-x86-a/target/usr/share/tvs/medien") -ne 0) { L "=== ende FEHLER"; exit 1 }
if ((Bau 'r1-arm-bbbbb' 'aarch64' "$v/r1-x86-bbbbb/target/usr/share/tvs/medien") -ne 0) { L "=== ende FEHLER"; exit 1 }
Vergleich 'r1-arm-a' 'r1-arm-bbbbb'
L "=== ende $(Get-Date -Format s)"
