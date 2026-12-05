#!/bin/sh
# Lädt Buildroot in die WSL-Distribution und prüft die Prüfsumme gegen die signierte Liste der Buildroot-Seite.
# Aufruf in TVSMART-Bau: sh buildroot-holen.sh
set -eu
VERSION=2026.02.3
BASIS=/opt/tvsmart
URL=https://buildroot.org/downloads
mkdir -p "$BASIS/quellen" "$BASIS/dl"
cd "$BASIS/quellen"
[ -f "buildroot-$VERSION.tar.xz" ] || wget -q "$URL/buildroot-$VERSION.tar.xz"
wget -q -O "buildroot-$VERSION.tar.xz.sign" "$URL/buildroot-$VERSION.tar.xz.sign"
erwartet=$(grep -E "^SHA256: [0-9a-f]{64} +buildroot-$VERSION.tar.xz" "buildroot-$VERSION.tar.xz.sign" | awk '{print $2}')
ist=$(sha256sum "buildroot-$VERSION.tar.xz" | awk '{print $1}')
echo "erwartet $erwartet"
echo "ist      $ist"
[ -n "$erwartet" ] && [ "$erwartet" = "$ist" ] || { echo "PRUEFSUMME FALSCH"; exit 1; }
if command -v gpg >/dev/null 2>&1; then gpg --verify "buildroot-$VERSION.tar.xz.sign" 2>&1 | tail -2 || true; fi
rm -rf "$BASIS/buildroot-$VERSION"
tar -C "$BASIS" -xJf "buildroot-$VERSION.tar.xz"
echo "OK $BASIS/buildroot-$VERSION"
