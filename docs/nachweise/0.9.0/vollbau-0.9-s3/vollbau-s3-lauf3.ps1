# R1 S3 Lauf 3 (nur aarch64): zwei saubere Vollbauten aus dem Export von fd806d0. Gegenueber 9c8aa56 gibt
# installation-medium.sh nur noch den Dateinamen aus (Befund Lauf 2). Neue Namen s3-arm-a3/s3-arm-b3 in
# neuen, leeren Ordnern; die Ordner aus Lauf 1 und 2 bleiben unberuehrt. Medien wie in Lauf 1 aus
# den x86-Bauten (s3-x86-a fuer a3, s3-x86-b fuer b3). Nichts wird geloescht.
$ErrorActionPreference = 'Continue'
Set-Location F:\Projekte\TV-SMARTTV
$q = '/opt/tvsmart/quelle-0.9.0-fd806d0'
$v = '/opt/tvsmart/vollbau-0.9-s3'
$log = 'E:\DevTools\tvsmart-arbeit\vollbau-0.9-s3-lauf3-konsole.txt'
function Bau($name, $arch, $medien) {
  $a = @('werkzeuge/bau.mjs', '--name', $name, '--arch', $arch, '--ausgabe', "$v/$name", '--pruefbau', '--quelle', $q, '--version', '0.9.0', '--medien', $medien)
  "=== Bau $name $(Get-Date -Format s)" | Out-File -Append -Encoding utf8 $log
  & node @a 2>&1 | Out-File -Append -Encoding utf8 $log
  $c = $LASTEXITCODE
  "=== Bau $name Exitcode $c $(Get-Date -Format s)" | Out-File -Append -Encoding utf8 $log
  return $c
}
"=== start $(Get-Date -Format s)" | Out-File -Encoding utf8 $log
wsl -d TVSMART-Bau -u root -- sh "$q/os/bauhost/versionen.sh" 2>&1 | Out-File -Append -Encoding utf8 $log
wsl -d TVSMART-Bau -u root -- sh "$q/os/bauhost/quellen-sperre.sh" pruefe 2>&1 | Out-File -Append -Encoding utf8 $log
if ((Bau 's3-arm-a3' 'aarch64' "$v/s3-x86-a/target/usr/share/tvs/medien") -ne 0) { "=== ende FEHLER" | Out-File -Append -Encoding utf8 $log; exit 1 }
if ((Bau 's3-arm-b3' 'aarch64' "$v/s3-x86-b/target/usr/share/tvs/medien") -ne 0) { "=== ende FEHLER" | Out-File -Append -Encoding utf8 $log; exit 1 }
"=== Vergleich s3-arm-a3 gegen s3-arm-b3 $(Get-Date -Format s)" | Out-File -Append -Encoding utf8 $log
wsl -d TVSMART-Bau -u root -- sh "$q/os/bauhost/vergleiche.sh" "$v/s3-arm-a3" "$v/s3-arm-b3" 2>&1 | Out-File -Encoding utf8 'E:\DevTools\tvsmart-arbeit\vergleich-0.9-s3-s3-arm-a3-s3-arm-b3.txt'
"=== Vergleich Exitcode $LASTEXITCODE" | Out-File -Append -Encoding utf8 $log
"=== ende $(Get-Date -Format s)" | Out-File -Append -Encoding utf8 $log
