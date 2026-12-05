# R1 S3 Lauf 2 (nur aarch64): zwei saubere Vollbauten aus dem Export von 9c8aa56. Der Commit unterscheidet sich von
# d932f58 unter os/br2-external nur durch das Ausfuehrrecht von nach-genimage.sh. Neue Namen s3-arm-a2/s3-arm-b2 in
# neuen, leeren Ordnern; der fehlgeschlagene Ordner s3-arm-a aus Lauf 1 bleibt unberuehrt. Medien wie in Lauf 1 aus
# den x86-Bauten (s3-x86-a fuer a2, s3-x86-b fuer b2). Nichts wird geloescht.
$ErrorActionPreference = 'Continue'
Set-Location F:\Projekte\TV-SMARTTV
$q = '/opt/tvsmart/quelle-0.9.0-9c8aa56'
$v = '/opt/tvsmart/vollbau-0.9-s3'
$log = 'E:\DevTools\tvsmart-arbeit\vollbau-0.9-s3-lauf2-konsole.txt'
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
if ((Bau 's3-arm-a2' 'aarch64' "$v/s3-x86-a/target/usr/share/tvs/medien") -ne 0) { "=== ende FEHLER" | Out-File -Append -Encoding utf8 $log; exit 1 }
if ((Bau 's3-arm-b2' 'aarch64' "$v/s3-x86-b/target/usr/share/tvs/medien") -ne 0) { "=== ende FEHLER" | Out-File -Append -Encoding utf8 $log; exit 1 }
"=== Vergleich s3-arm-a2 gegen s3-arm-b2 $(Get-Date -Format s)" | Out-File -Append -Encoding utf8 $log
wsl -d TVSMART-Bau -u root -- sh "$q/os/bauhost/vergleiche.sh" "$v/s3-arm-a2" "$v/s3-arm-b2" 2>&1 | Out-File -Encoding utf8 'E:\DevTools\tvsmart-arbeit\vergleich-0.9-s3-s3-arm-a2-s3-arm-b2.txt'
"=== Vergleich Exitcode $LASTEXITCODE" | Out-File -Append -Encoding utf8 $log
"=== ende $(Get-Date -Format s)" | Out-File -Append -Encoding utf8 $log
