# Messung: liefert "pm path" kurz nach dem Emulatorstart leer, obwohl die App installiert ist?
# Nur lesend, nur emulator-5580, nur ueber den eingeschraenkten adb-Server (Port 5137).
$env:ANDROID_ADB_SERVER_PORT = '5137'
$adb = 'F:\Projekte\TV-SMARTTV\.toolchain\sdk\platform-tools\adb.exe'
$t0 = Get-Date; $boot = $null
for ($i = 0; $i -lt 400; $i++) {
  $b = (& $adb -s emulator-5580 shell getprop sys.boot_completed 2>$null) -join ''
  $p = (& $adb -s emulator-5580 shell pm path tvsmarttv.app 2>&1) -join ' '
  $s = [int]((Get-Date) - $t0).TotalSeconds
  if ($b -match '1' -and -not $boot) { $boot = $s }
  "{0,4}s boot={1} pm_path=[{2}]" -f $s, $b.Trim(), $p.Trim()
  if ($boot -and ($s - $boot) -gt 90) { break }
  Start-Sleep -Milliseconds 700
}
"boot_completed nach $boot s"