# Reproduzierbarkeitsnachweis R1 fuer den S3-Stand von 0.9.0: vier saubere Vollbauten aus dem Export von d932f58,
# dann Vergleiche. Gleiches Verfahren wie ../vollbau-0.9/vollbau-0.9.ps1 (fc7f0fc). Je Architektur zwei Bauten in
# VERSCHIEDENEN Ordnern (a, b). Namen mit Vorsilbe s3-, damit die Nachweise von fc7f0fc (x86-a-speicher.json usw.)
# nicht ueberschrieben werden. Jeder Bau mit Speicherwaechter (werkzeuge/bau.mjs); bricht einer ab, folgt kein
# weiterer. Nichts wird geloescht.
$ErrorActionPreference = 'Continue'
Set-Location F:\Projekte\TV-SMARTTV
$q = '/opt/tvsmart/quelle-0.9.0-d932f58'
$v = '/opt/tvsmart/vollbau-0.9-s3'
$log = 'E:\DevTools\tvsmart-arbeit\vollbau-0.9-s3-konsole.txt'
function Bau($name, $arch, $medien) {
  $a = @('werkzeuge/bau.mjs', '--name', $name, '--arch', $arch, '--ausgabe', "$v/$name", '--pruefbau', '--quelle', $q, '--version', '0.9.0')
  if ($medien) { $a += @('--medien', $medien) }
  "=== Bau $name $(Get-Date -Format s)" | Out-File -Append -Encoding utf8 $log
  & node @a 2>&1 | Out-File -Append -Encoding utf8 $log
  $c = $LASTEXITCODE
  "=== Bau $name Exitcode $c $(Get-Date -Format s)" | Out-File -Append -Encoding utf8 $log
  return $c
}
"=== start $(Get-Date -Format s)" | Out-File -Encoding utf8 $log
wsl -d TVSMART-Bau -u root -- sh "$q/os/bauhost/versionen.sh" 2>&1 | Out-File -Append -Encoding utf8 $log
wsl -d TVSMART-Bau -u root -- sh "$q/os/bauhost/quellen-sperre.sh" pruefe 2>&1 | Out-File -Append -Encoding utf8 $log
wsl -d TVSMART-Bau -u root -- mkdir -p $v
if ((Bau 's3-x86-a' 'x86_64' $null) -ne 0) { "=== ende FEHLER" | Out-File -Append -Encoding utf8 $log; exit 1 }
if ((Bau 's3-x86-b' 'x86_64' $null) -ne 0) { "=== ende FEHLER" | Out-File -Append -Encoding utf8 $log; exit 1 }
if ((Bau 's3-arm-a' 'aarch64' "$v/s3-x86-a/target/usr/share/tvs/medien") -ne 0) { "=== ende FEHLER" | Out-File -Append -Encoding utf8 $log; exit 1 }
if ((Bau 's3-arm-b' 'aarch64' "$v/s3-x86-b/target/usr/share/tvs/medien") -ne 0) { "=== ende FEHLER" | Out-File -Append -Encoding utf8 $log; exit 1 }
foreach ($p in @(@('s3-x86-a', 's3-x86-b'), @('s3-arm-a', 's3-arm-b'))) {
  "=== Vergleich $($p[0]) gegen $($p[1]) $(Get-Date -Format s)" | Out-File -Append -Encoding utf8 $log
  wsl -d TVSMART-Bau -u root -- sh "$q/os/bauhost/vergleiche.sh" "$v/$($p[0])" "$v/$($p[1])" 2>&1 | Out-File -Encoding utf8 "E:\DevTools\tvsmart-arbeit\vergleich-0.9-s3-$($p[0])-$($p[1]).txt"
  "=== Vergleich Exitcode $LASTEXITCODE" | Out-File -Append -Encoding utf8 $log
}
"=== ende $(Get-Date -Format s)" | Out-File -Append -Encoding utf8 $log
