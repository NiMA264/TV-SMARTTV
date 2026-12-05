# R1 S3 Lauf 4 (nur x86_64): zwei saubere Vollbauten aus dem Export von fd806d0, also aus demselben Git-Stand wie
# der ARM-Nachweis in Lauf 3. Neue Namen s3-x86-a4/s3-x86-b4 in neuen, leeren Ordnern; s3-x86-a/b (d932f58) und
# s3-arm-a3/b3 bleiben unberuehrt. Nichts wird geloescht.
$ErrorActionPreference = 'Continue'
Set-Location F:\Projekte\TV-SMARTTV
$q = '/opt/tvsmart/quelle-0.9.0-fd806d0'
$v = '/opt/tvsmart/vollbau-0.9-s3'
$log = 'E:\DevTools\tvsmart-arbeit\vollbau-0.9-s3-lauf4-konsole.txt'
function Bau($name, $arch) {
  $a = @('werkzeuge/bau.mjs', '--name', $name, '--arch', $arch, '--ausgabe', "$v/$name", '--pruefbau', '--quelle', $q, '--version', '0.9.0')
  "=== Bau $name $(Get-Date -Format s)" | Out-File -Append -Encoding utf8 $log
  & node @a 2>&1 | Out-File -Append -Encoding utf8 $log
  $c = $LASTEXITCODE
  "=== Bau $name Exitcode $c $(Get-Date -Format s)" | Out-File -Append -Encoding utf8 $log
  return $c
}
"=== start $(Get-Date -Format s)" | Out-File -Encoding utf8 $log
wsl -d TVSMART-Bau -u root -- sh "$q/os/bauhost/versionen.sh" 2>&1 | Out-File -Append -Encoding utf8 $log
wsl -d TVSMART-Bau -u root -- sh "$q/os/bauhost/quellen-sperre.sh" pruefe 2>&1 | Out-File -Append -Encoding utf8 $log
if ((Bau 's3-x86-a4' 'x86_64') -ne 0) { "=== ende FEHLER" | Out-File -Append -Encoding utf8 $log; exit 1 }
if ((Bau 's3-x86-b4' 'x86_64') -ne 0) { "=== ende FEHLER" | Out-File -Append -Encoding utf8 $log; exit 1 }
"=== Vergleich s3-x86-a4 gegen s3-x86-b4 $(Get-Date -Format s)" | Out-File -Append -Encoding utf8 $log
wsl -d TVSMART-Bau -u root -- sh "$q/os/bauhost/vergleiche.sh" "$v/s3-x86-a4" "$v/s3-x86-b4" 2>&1 | Out-File -Encoding utf8 'E:\DevTools\tvsmart-arbeit\vergleich-0.9-s3-s3-x86-a4-s3-x86-b4.txt'
"=== Vergleich Exitcode $LASTEXITCODE" | Out-File -Append -Encoding utf8 $log
"=== ende $(Get-Date -Format s)" | Out-File -Append -Encoding utf8 $log
