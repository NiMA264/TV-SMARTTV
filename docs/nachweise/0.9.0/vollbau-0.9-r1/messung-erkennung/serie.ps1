# Messreihe: $n Prozesse nacheinander (einzeln) und danach $n gleichzeitig ($parallel, wie node --test mit vielen Dateien).
param([string]$bedingung, [int]$n = 20, [int]$parallel = 16)
$d = 'E:\DevTools\tvsmart-arbeit\messung-erkennung'
$aus = "$d\ergebnis-$bedingung.jsonl"
Remove-Item $aus -ErrorAction SilentlyContinue
$cpu = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
"{""bedingung"":""$bedingung"",""cpu_last_prozent_start"":$cpu,""logische_kerne"":$([Environment]::ProcessorCount),""zeit"":""$(Get-Date -Format o)""}" | Out-File -Append -Encoding utf8 $aus
for ($i = 1; $i -le $n; $i++) { node "$d\lauf.mjs" "einzeln-$i" | Out-File -Append -Encoding utf8 $aus }
for ($r = 1; $r -le [math]::Ceiling($n / $parallel) + 1; $r++) {
  $p = 1..$parallel | ForEach-Object { Start-Process node -ArgumentList "`"$d\lauf.mjs`"", "parallel-$r-$_" -NoNewWindow -PassThru -RedirectStandardOutput "$d\tmp-$r-$_.txt" }
  $p | Wait-Process
  1..$parallel | ForEach-Object { Get-Content "$d\tmp-$r-$_.txt" | Out-File -Append -Encoding utf8 $aus; Remove-Item "$d\tmp-$r-$_.txt" }
}
$z = Get-Content $aus | Select-Object -Skip 1 | ForEach-Object { $_ | ConvertFrom-Json }
foreach ($art in 'einzeln', 'parallel') {
  $g = $z | Where-Object { $_.id -like "$art*" }
  $m = $g | Measure-Object erster_aufruf_ms -Average -Maximum
  "$bedingung $art n=$($g.Count) fehlschlag_echt=$(($g | Where-Object { -not $_.erster_ok }).Count) erster_aufruf avg=$([math]::Round($m.Average,1)) max=$([math]::Round($m.Maximum,1)) ms; import max=$([math]::Round(($g | Measure-Object import_ms -Maximum).Maximum,1)); eventloop max=$([math]::Round(($g | Measure-Object eventloop_max_ms -Maximum).Maximum,1)); fehler: $(($g | Where-Object zweiter_fehler | ForEach-Object zweiter_fehler | Sort-Object -Unique) -join ' | ')"
}
