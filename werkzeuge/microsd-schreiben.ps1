<#
  TV-SMARTTV: disk.img (RockPro64) auf eine ausdruecklich gewaehlte microSD schreiben und zuruecklesen.

  NUR fuer den freigegebenen Hardwaretest. Das Schreiben auf eine echte Karte braucht eine gesonderte Freigabe.
  Ohne -Schreiben laeuft nur ein Trockenlauf: Er listet die Wechselmedien und prueft alle Bedingungen, schreibt aber
  nichts.

  Schutz:
   - nur Datentraeger mit Bustyp SD, MMC oder USB, nicht System- oder Startdatentraeger, Groesse 1 bis 128 GB;
   - Datentraegernummer UND Seriennummer muessen angegeben werden und passen (gegen Verwechslung nach Umstecken);
   - das Abbild muss die erwartete SHA-256 haben (aus sha256.txt des Baus);
   - vor dem Schreiben Eingabe der Bestaetigung "SCHREIBEN <Nummer>";
   - nach dem Schreiben wird der beschriebene Bereich zurueckgelesen und mit dem Abbild verglichen.
  Es wird nur die Karte beschrieben. SPI-Flash, eMMC und eFuses der RockPro64 beruehrt dieses Werkzeug nicht.

  Aufruf (PowerShell als Administrator):
    .\werkzeuge\microsd-schreiben.ps1 -Abbild F:\...\disk.img -Pruefsumme <sha256>                 (Trockenlauf)
    .\werkzeuge\microsd-schreiben.ps1 -Abbild ... -Pruefsumme ... -Nummer 3 -Seriennummer XYZ -Schreiben
#>
param(
  [Parameter(Mandatory = $true)][string]$Abbild,
  [Parameter(Mandatory = $true)][ValidatePattern('^[0-9a-fA-F]{64}$')][string]$Pruefsumme,
  [int]$Nummer = -1,
  [string]$Seriennummer = '',
  [switch]$Schreiben
)
$ErrorActionPreference = 'Stop'
$GB = 1GB

function Get-Kandidaten {
  Get-Disk | Where-Object {
    $_.BusType -in @('SD', 'MMC', 'USB') -and -not $_.IsSystem -and -not $_.IsBoot -and
    $_.Size -ge 1 * $GB -and $_.Size -le 128 * $GB
  }
}

if (-not (Test-Path -LiteralPath $Abbild -PathType Leaf)) { throw "Abbild fehlt: $Abbild" }
$groesse = (Get-Item -LiteralPath $Abbild).Length
if ($groesse % 512 -ne 0) { throw "Abbildgroesse $groesse ist kein Vielfaches von 512" }
$ist = (Get-FileHash -LiteralPath $Abbild -Algorithm SHA256).Hash.ToLowerInvariant()
if ($ist -ne $Pruefsumme.ToLowerInvariant()) { throw "Pruefsumme des Abbilds weicht ab: $ist" }
Write-Output "Abbild: $Abbild ($groesse B), SHA-256 geprueft"

Write-Output 'Moegliche Wechselmedien (SD/MMC/USB, 1-128 GB, nicht System/Start):'
Get-Kandidaten | Format-Table Number, FriendlyName, SerialNumber, BusType, @{ n = 'GB'; e = { [math]::Round($_.Size / $GB, 1) } } -AutoSize | Out-String | Write-Output

if ($Nummer -lt 0) { Write-Output 'Keine -Nummer angegeben: Trockenlauf beendet, nichts geschrieben.'; exit 0 }
$disk = Get-Kandidaten | Where-Object { $_.Number -eq $Nummer }
if (-not $disk) { throw "Datentraeger $Nummer ist kein zulaessiges Wechselmedium (Liste oben)" }
if (-not $Seriennummer -or $disk.SerialNumber.Trim() -ne $Seriennummer.Trim()) {
  throw "Seriennummer passt nicht zu Datentraeger $Nummer ('$($disk.SerialNumber)')"
}
if ($disk.Size -lt $groesse) { throw "Karte zu klein: $($disk.Size) B < $groesse B" }
Write-Output "Ziel: Datentraeger $Nummer, $($disk.FriendlyName), Seriennummer $($disk.SerialNumber), $([math]::Round($disk.Size / $GB, 1)) GB"

if (-not $Schreiben) { Write-Output 'Ohne -Schreiben: Trockenlauf beendet, nichts geschrieben.'; exit 0 }
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { throw 'Schreiben braucht eine PowerShell als Administrator' }
$antwort = Read-Host "ALLE Daten auf Datentraeger $Nummer gehen verloren. Zum Fortfahren 'SCHREIBEN $Nummer' eingeben"
if ($antwort -cne "SCHREIBEN $Nummer") { Write-Output 'Abgebrochen, nichts geschrieben.'; exit 1 }

$pfad = "\\.\PhysicalDrive$Nummer"
Set-Disk -Number $Nummer -IsOffline $true
try {
  $block = 4MB
  $puffer = New-Object byte[] $block
  $ein = [IO.File]::OpenRead($Abbild)
  $aus = New-Object IO.FileStream($pfad, [IO.FileMode]::Open, [IO.FileAccess]::ReadWrite, [IO.FileShare]::ReadWrite, $block, [IO.FileOptions]::WriteThrough)
  try {
    $fertig = 0L
    while (($n = $ein.Read($puffer, 0, $block)) -gt 0) {
      $aus.Write($puffer, 0, $n)
      $fertig += $n
      Write-Progress -Activity 'Schreiben' -PercentComplete ([int](100 * $fertig / $groesse))
    }
    $aus.Flush()
  } finally { $ein.Close(); $aus.Close() }

  # Zuruecklesen: genau die geschriebenen Bytes
  $sha = [Security.Cryptography.SHA256]::Create()
  $lesen = New-Object IO.FileStream($pfad, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite, $block)
  try {
    $rest = $groesse
    while ($rest -gt 0) {
      $n = $lesen.Read($puffer, 0, [int][math]::Min($block, $rest))
      if ($n -le 0) { throw 'Zuruecklesen vorzeitig beendet' }
      [void]$sha.TransformBlock($puffer, 0, $n, $null, 0)
      $rest -= $n
    }
    [void]$sha.TransformFinalBlock($puffer, 0, 0)
  } finally { $lesen.Close() }
  $zurueck = -join ($sha.Hash | ForEach-Object { $_.ToString('x2') })
  if ($zurueck -ne $ist) { throw "Zurueckgelesen weicht ab: $zurueck" }
  Write-Output "Geschrieben und zurueckgelesen: $groesse B, SHA-256 $zurueck gleich"
} finally {
  Set-Disk -Number $Nummer -IsOffline $false
}
