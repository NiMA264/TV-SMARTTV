# Laedt genau die Pakete aus toolchain.lock.json, prueft SHA-1 und entpackt nach .toolchain.
# Aendert weder PATH noch Windows-Features noch ein vorhandenes SDK.
param([switch]$LizenzAkzeptiert)

$ErrorActionPreference = 'Stop'
$lock = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'toolchain.lock.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if (-not $LizenzAkzeptiert) {
    throw "Bitte $($lock.lizenz.text) lesen und mit -LizenzAkzeptiert erneut starten."
}

$wurzel = Join-Path (Split-Path $PSScriptRoot) '.toolchain'
$tar = Join-Path $env:windir 'System32\tar.exe'
$curl = Join-Path $env:windir 'System32\curl.exe'
New-Item -ItemType Directory -Force (Join-Path $wurzel 'downloads') | Out-Null

foreach ($p in $lock.pakete) {
    $marke = Join-Path $wurzel "downloads\$($p.id).ok"
    if ((Test-Path -LiteralPath $marke) -and ((Get-Content -LiteralPath $marke) -eq $p.sha1)) {
        "vorhanden: $($p.id)"
        continue
    }
    $zip = Join-Path $wurzel "downloads\$($p.id).zip"
    & $curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --retry 3 --output $zip $p.url
    if ($LASTEXITCODE -ne 0) { throw "Download fehlgeschlagen: $($p.id)" }

    $ist = (Get-FileHash -LiteralPath $zip -Algorithm SHA1).Hash
    if ($ist -ne $p.sha1) { throw "Pruefsumme falsch: $($p.id) ist $ist" }
    "geprueft: $($p.id) SHA-1 $ist"

    $ziel = Join-Path $wurzel $p.ziel
    New-Item -ItemType Directory -Force $ziel | Out-Null
    & $tar -xf $zip -C $ziel
    if ($LASTEXITCODE -ne 0) { throw "Entpacken fehlgeschlagen: $($p.id)" }
    Set-Content -LiteralPath $marke -Value $p.sha1 -Encoding ASCII
    "installiert: $($p.id)"
}
'Toolchain fertig'
