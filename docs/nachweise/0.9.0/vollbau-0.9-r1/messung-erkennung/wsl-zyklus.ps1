# Hypothese (2026-11-29): Start bzw. Abbau der WSL-VM verzoegert kurzzeitig Loopback-Verbindungen unter Windows.
# Ablauf: Proben (lauf.mjs, frischer Prozess) fortlaufend fuer $dauer s; nach 10 s ein einzelner WSL-Befehl
# (TVSMART-Bau, nur "true"); danach beendet sich die Distribution von selbst. vmmem-Zustand wird je Probe erfasst.
param([int]$dauer = 150)
$d = 'E:\DevTools\tvsmart-arbeit\messung-erkennung'
$aus = "$d\wsl-zyklus.jsonl"; Remove-Item $aus -ErrorAction SilentlyContinue
$start = Get-Date; $wslGestartet = $false
while (((Get-Date) - $start).TotalSeconds -lt $dauer) {
  $s = [math]::Round(((Get-Date) - $start).TotalSeconds, 1)
  if (-not $wslGestartet -and $s -ge 10) { $wslGestartet = $true; Start-Process wsl.exe -ArgumentList '-d','TVSMART-Bau','-u','root','--','true' -NoNewWindow; "{""s"":$s,""ereignis"":""wsl true gestartet""}" | Out-File -Append -Encoding utf8 $aus }
  $vm = [bool](Get-Process vmmem* -ErrorAction SilentlyContinue)
  $z = (node "$d\lauf.mjs" "z-$s" 2>&1 | Out-String).Trim()
  ($z -replace '^\{', "{""s"":$s,""vmmem"":$($vm.ToString().ToLower()),") | Out-File -Append -Encoding utf8 $aus
}
$g = Get-Content $aus | ForEach-Object { $_ | ConvertFrom-Json } | Where-Object { $_.id }
"proben=$($g.Count) fehlschlag=$(($g | Where-Object { -not $_.erster_ok }).Count) max=$(($g | Measure-Object erster_aufruf_ms -Maximum).Maximum) ms"
$g | Where-Object { $_.erster_aufruf_ms -gt 200 -or -not $_.erster_ok } | ForEach-Object { "  s=$($_.s) vmmem=$($_.vmmem) erster=$($_.erster_aufruf_ms) ok=$($_.erster_ok) zweiter=$($_.zweiter_fetch_ms) fehler=$($_.zweiter_fehler) listen=$($_.listen_ms)" }
"vmmem-Wechsel:"; $prev = $null; foreach ($x in $g) { if ($x.vmmem -ne $prev) { "  s=$($x.s) vmmem=$($x.vmmem)"; $prev = $x.vmmem } }
