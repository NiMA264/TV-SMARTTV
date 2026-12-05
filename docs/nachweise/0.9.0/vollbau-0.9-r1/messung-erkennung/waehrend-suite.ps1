# Hypothese: Der Timeout in erkennung.test.js:74 entsteht durch Konkurrenz mit den parallel laufenden Testdateien von
# node --test. Messung: waehrend eines unveraenderten Gesamtlaufs (npm test) startet alle 2 s ein frischer Prozess
# lauf.mjs (gleicher Ablauf wie der Test). Ergebnis: Verteilung der Dauer des ersten Aufrufs waehrend der Suite.
param([string]$kennung = 'suite1')
$d = 'E:\DevTools\tvsmart-arbeit\messung-erkennung'
$aus = "$d\waehrend-$kennung.jsonl"; Remove-Item $aus -ErrorAction SilentlyContinue
Set-Location F:\Projekte\TV-SMARTTV
$suite = Start-Process cmd.exe -ArgumentList '/c', "npm test > `"$d\suite-$kennung.txt`" 2>&1" -NoNewWindow -PassThru
$i = 0
while (-not $suite.HasExited) {
  $i++; $t = Get-Date -Format o
  $z = node "$d\lauf.mjs" "w-$i" 2>&1 | Out-String
  ($z.Trim() -replace '^\{', "{""t"":""$t"",") | Out-File -Append -Encoding utf8 $aus
  Start-Sleep -Milliseconds 2000
}
$suite.WaitForExit()
$g = Get-Content $aus | ForEach-Object { $_ | ConvertFrom-Json }
$s = $g | Sort-Object erster_aufruf_ms
"suite $kennung exit=$($suite.ExitCode) $((Select-String -Path "$d\suite-$kennung.txt" -Pattern '^ℹ (pass|fail) ' | ForEach-Object { $_.Line }) -join ' ')"
"proben=$($g.Count) fehlschlag=$(($g | Where-Object { -not $_.erster_ok }).Count) median=$($s[[int]($s.Count/2)].erster_aufruf_ms) p90=$($s[[int]($s.Count*0.9)].erster_aufruf_ms) max=$($s[-1].erster_aufruf_ms) ms; import_max=$(($g | Measure-Object import_ms -Maximum).Maximum); eventloop_max=$(($g | Measure-Object eventloop_max_ms -Maximum).Maximum)"
"langsamste 5:"; $s | Select-Object -Last 5 | ForEach-Object { "  $($_.t) erster=$($_.erster_aufruf_ms) zweiter=$($_.zweiter_fetch_ms) import=$($_.import_ms) listen=$($_.listen_ms) loop=$($_.eventloop_max_ms) fehler=$($_.zweiter_fehler)" }
Select-String -Path "$d\suite-$kennung.txt" -Pattern 'Beschreibung: echte HTTP' | ForEach-Object { "test74: $($_.Line.Trim())" }
