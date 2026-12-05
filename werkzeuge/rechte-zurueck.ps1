# Stellt die Rechte (nur DACL) aus einer Sicherung von `icacls /save` wieder her, ohne Sonderrechte.
# `icacls /restore` braucht SeRestorePrivilege und scheitert fuer Marko (nicht erhoeht); als Besitzer
# darf Marko die DACL aber immer setzen. Vorgehen:
#   1. Wurzel: geerbte Eintraege wieder zulassen, nur die frueher ausdruecklichen Eintraege setzen.
#      Windows (SetNamedSecurityInfo) vererbt dabei neu auf alle Unterobjekte.
#   2. Jedes Objekt, das frueher ausdrueckliche Eintraege oder eine geschuetzte DACL hatte, bekommt
#      genau diese wieder.
#   3. Pruefung: neue Sicherung zeichengenau mit der alten vergleichen. Exit 0 nur bei Gleichheit.
param(
  [Parameter(Mandatory)] [string] $Eltern,
  [Parameter(Mandatory)] [string] $Sicherung,
  [Parameter(Mandatory)] [string] $Vergleich
)
$ErrorActionPreference = 'Stop'

function Lies-Sicherung([string] $datei) {
  $z = [IO.File]::ReadAllText($datei, [Text.Encoding]::Unicode) -split "`r?`n"
  $liste = @()
  for ($i = 0; $i + 1 -lt $z.Count; $i += 2) {
    if ($z[$i] -eq '') { continue }
    $liste += [pscustomobject]@{ Pfad = $z[$i]; Sddl = $z[$i + 1] }
  }
  $liste
}

# D:<flags>(ace)(ace)... -> Flags und nur die nicht geerbten Eintraege (ohne ID)
function Eigene-Dacl([string] $sddl) {
  if ($sddl -notmatch '^D:([A-Z]*)(.*)$') { throw "Unerwartete SDDL: $sddl" }
  $flags = $Matches[1]; $aces = [regex]::Matches($Matches[2], '\([^)]*\)') | ForEach-Object Value
  $eigen = $aces | Where-Object { ($_ -split ';')[1] -notmatch 'ID' }
  [pscustomobject]@{ Geschuetzt = $flags -match 'P'; Sddl = 'D:' + ($flags -replace 'P', '') + ($eigen -join '') }
}

function Setze-Dacl([string] $pfad, $dacl) {
  $lang = if ($pfad.Length -ge 240) { "\\?\$pfad" } else { $pfad }
  $ist_ordner = [IO.Directory]::Exists($lang)
  $acl = if ($ist_ordner) { New-Object Security.AccessControl.DirectorySecurity } else { New-Object Security.AccessControl.FileSecurity }
  $acl.SetSecurityDescriptorSddlForm($dacl.Sddl, [Security.AccessControl.AccessControlSections]::Access)
  $acl.SetAccessRuleProtection([bool] $dacl.Geschuetzt, $false)
  if ($ist_ordner) { [IO.Directory]::SetAccessControl($lang, $acl) } else { [IO.File]::SetAccessControl($lang, $acl) }
}

$eintraege = Lies-Sicherung $Sicherung
if ($eintraege.Count -lt 1) { throw 'Sicherung leer' }
$wurzel = $eintraege[0]
"Sicherung: $($eintraege.Count) Objekte, Wurzel $($wurzel.Pfad)"

$n = 0
foreach ($e in $eintraege) {
  $d = Eigene-Dacl $e.Sddl
  $hat_eigene = $d.Sddl -match '\('
  if ($e -eq $wurzel -or $hat_eigene -or $d.Geschuetzt) {
    Setze-Dacl (Join-Path $Eltern $e.Pfad) $d
    $n++
  }
}
"Gesetzt: $n Objekte (Wurzel und alle mit eigenen Eintraegen)"

& icacls (Join-Path $Eltern $wurzel.Pfad) /save $Vergleich /T /C /Q | Out-Null
$alt = [IO.File]::ReadAllText($Sicherung, [Text.Encoding]::Unicode)
$neu = [IO.File]::ReadAllText($Vergleich, [Text.Encoding]::Unicode)
if ($alt -ceq $neu) { 'Pruefung: wiederhergestellte Rechte zeichengenau gleich der Sicherung'; exit 0 }

# Wirkungsgleichheit: je Objekt gleicher Schutz (P) und gleiche Menge an Eintraegen (inkl. ID-Kennung).
# Zwei Unterschiede sind ohne Wirkung und werden nur gezaehlt:
#  - Kennzeichen AI (automatisch vererbt), das Windows beim Neuvererben setzt;
#  - Reihenfolge, solange keine Verweigerungs-Eintraege (D;) vorkommen.
function Normal($e) {
  $null = $e.Sddl -match '^D:([A-Z]*)(.*)$'
  $aces = [regex]::Matches($Matches[2], '\([^)]*\)') | ForEach-Object Value | Sort-Object
  [pscustomobject]@{ Pfad = $e.Pfad; Flags = $Matches[1]; Text = ('P=' + ($Matches[1] -match 'P') + ' ' + ($aces -join '')); Verweigern = @($aces | Where-Object { $_ -like '(D;*' }).Count }
}
$na = Lies-Sicherung $Sicherung | ForEach-Object { Normal $_ }
$nb = Lies-Sicherung $Vergleich | ForEach-Object { Normal $_ }
$ka = @{}; $na | ForEach-Object { $ka[$_.Pfad] = $_ }
$kb = @{}; $nb | ForEach-Object { $kb[$_.Pfad] = $_ }
$fehlt = @($ka.Keys | Where-Object { -not $kb.ContainsKey($_) }) + @($kb.Keys | Where-Object { -not $ka.ContainsKey($_) })
$anders = @($ka.Keys | Where-Object { $kb.ContainsKey($_) -and $ka[$_].Text -cne $kb[$_].Text })
$verw = ($na | Measure-Object Verweigern -Sum).Sum + ($nb | Measure-Object Verweigern -Sum).Sum
$nurAI = @($ka.Keys | Where-Object { $kb.ContainsKey($_) -and (($ka[$_].Flags -replace 'AI', '') -ceq ($kb[$_].Flags -replace 'AI', '')) -and $ka[$_].Flags -cne $kb[$_].Flags }).Count
"Objekte: Sicherung $($na.Count), jetzt $($nb.Count); nur in einer Liste: $($fehlt.Count)"
"Wirkungsunterschiede: $($anders.Count); Verweigerungs-Eintraege: $verw; nur Kennzeichen AI anders: $nurAI"
if ($fehlt.Count -eq 0 -and $anders.Count -eq 0 -and $verw -eq 0) { 'Pruefung: wiederhergestellte Rechte wirkungsgleich zur Sicherung'; exit 0 }
'Pruefung: ABWEICHUNG'
$fehlt + $anders | Select-Object -First 20 | ForEach-Object { "  $_"; if ($ka[$_]) { "    vorher  $($ka[$_].Text)" }; if ($kb[$_]) { "    jetzt   $($kb[$_].Text)" } }
exit 1
