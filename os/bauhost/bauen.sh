#!/bin/sh
# Baut das TV-SMARTTV-Legacy-System in der WSL-Distribution TVSMART-Bau.
# Gebaut wird auf ext4 innerhalb der Distribution; Abbilder und Protokolle landen im Projekt auf F:.
#   sh bauen.sh [AUSGABE]   (Vorgabe /opt/tvsmart/bau, bei TVS_ARCH=aarch64 /opt/tvsmart/bau-aarch64)
# TVS_ARCH: x86_64 (Vorgabe) oder aarch64 (Profil qemu-aarch64, Abbilder nach dist/os/VERSION/aarch64).
set -eu
PROJEKT=$(cd "$(dirname "$0")/../.." && pwd)
BR=/opt/tvsmart/buildroot-2026.02.3
ARCH=${TVS_ARCH:-x86_64}
VERSION=${TVS_VERSION:-0.8.0}
export TVS_SYSTEM_VERSION=$VERSION
if [ "$ARCH" = aarch64 ]; then
	AUS=${1:-/opt/tvsmart/bau-aarch64}
	ZIEL="$PROJEKT/dist/os/$VERSION/aarch64"
	PROTOKOLL="$PROJEKT/docs/nachweise/$VERSION/os/bau-aarch64"
	KERNEL=Image
	# ffmpeg des Zielsystems laeuft auf dem x86-Bauhost nicht: Testmedien aus dem x86-Bau desselben Stands
	export TVS_MEDIEN_QUELLE=${TVS_MEDIEN_QUELLE:-/opt/tvsmart/bau/target/usr/share/tvs/medien}
else
	AUS=${1:-/opt/tvsmart/bau}
	ZIEL="$PROJEKT/dist/os/$VERSION"
	PROTOKOLL="$PROJEKT/docs/nachweise/$VERSION/os/bau"
	KERNEL=bzImage
fi
# Fester Zeitstempel fuer reproduzierbare Abbilder: Datum des jeweiligen Projektstands.
case "$VERSION" in
	0.7.0) export SOURCE_DATE_EPOCH=1795392000 ;;
	*) export SOURCE_DATE_EPOCH=1795564800 ;;
esac
# mke2fs in genimage (Datenpartition) nimmt sonst die aktuelle Uhrzeit.
export E2FSPROGS_FAKE_TIME=$SOURCE_DATE_EPOCH
# genimage ruft danach e2fsck -pvfD auf; e2fsck setzt Schreib- und Pruefzeit nur mit E2FSCK_TIME fest
# (nachgewiesen: Bau 1 und 2 unterschieden sich in daten.ext4 nur in diesen Zeitstempeln).
export E2FSCK_TIME=$SOURCE_DATE_EPOCH
# WSL reicht den Windows-PATH mit Leerzeichen durch; Buildroot verlangt einen sauberen PATH.
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
unset PERL_MM_OPT CDPATH

mkdir -p "$ZIEL" "$PROTOKOLL"
name=$(basename "$AUS")
stempel=$(date -u +%Y%m%dT%H%M%SZ)
log="$PROTOKOLL/$name-$stempel.log"
beginn=$(date +%s)
bau() {
	echo "beginn $(date -u +%Y-%m-%dT%H:%M:%SZ) ausgabe=$AUS"
	sh "$PROJEKT/os/bauhost/versionen.sh" || return 1
	make -C "$BR" O="$AUS" BR2_EXTERNAL="$PROJEKT/os/br2-external" "tvsmart_qemu_${ARCH}_defconfig" || return 1
	# Lokale Quellen (Oberflaeche) erkennt Buildroot nicht als geaendert; bei vorhandenem Bau neu uebersetzen.
	if ls -d "$AUS"/build/tvs-oberflaeche-* >/dev/null 2>&1; then
		make -C "$AUS" tvs-oberflaeche-rebuild || return 1
	fi
	# Eine geaenderte Kernel-Ergaenzung erkennt Buildroot in einem vorhandenen Bau nicht; dann neu konfigurieren.
	for k in "$AUS"/build/linux-[0-9]*/.stamp_configured; do
		[ -f "$k" ] || continue
		frag="$PROJEKT/os/br2-external/board/tvsmart-qemu/linux.fragment"
		[ "$ARCH" = aarch64 ] && frag="$PROJEKT/os/br2-external/board/tvsmart-qemu-aarch64/linux.fragment"
		if [ "$frag" -nt "$k" ]; then
			echo "linux.fragment neuer als die Kernelkonfiguration: linux-reconfigure"
			make -C "$AUS" linux-reconfigure || return 1
		fi
	done
	# U-Boot (aarch64): Startskript und Ergaenzung kommen beim Entpacken bzw. Konfigurieren hinein; sind sie neuer als
	# der vorhandene U-Boot-Bau, U-Boot neu entpacken und bauen.
	for k in "$AUS"/build/uboot-[0-9]*/.stamp_configured; do
		[ -f "$k" ] || continue
		b="$PROJEKT/os/br2-external/board/tvsmart-qemu-aarch64"
		if [ "$b/tvsmart.env" -nt "$k" ] || [ "$b/uboot.fragment" -nt "$k" ]; then
			echo "U-Boot-Umgebung oder -Ergaenzung neuer als der U-Boot-Bau: uboot-dirclean"
			make -C "$AUS" uboot-dirclean || return 1
		fi
	done
	# GRUB-Module stehen in der Konfiguration; bei vorhandenem Bau neu installieren, damit core.img sie enthaelt.
	if ls -d "$AUS"/build/grub2-* >/dev/null 2>&1; then
		make -C "$AUS" grub2-rebuild || return 1
	fi
	make -C "$AUS" BR2_JLEVEL=0 || return 1
	echo "ende $(date -u +%Y-%m-%dT%H:%M:%SZ) dauer_s=$(( $(date +%s) - beginn ))"
}
if ! bau > "$log" 2>&1; then
	echo "fehlgeschlagen $(date -u +%Y-%m-%dT%H:%M:%SZ) dauer_s=$(( $(date +%s) - beginn ))" >> "$log"
	echo "BAU FEHLGESCHLAGEN, siehe $log"
	tail -n 40 "$log"
	exit 1
fi

cd "$AUS/images"
FIRMWARE=
# aarch64: Firmware der Maschine (U-Boot, Pruefschluessel, Zaehlerspeicher) und ab 0.9.0 das Slot-Abbild der
# Systempartition (system.img: Dateisystem, dm-verity-Hash-Baum, signiertes FIT), Grundlage der Update-Pakete.
# Ab S3 dazu das Wiederherstellungssystem (wiederherstellung.img, Partition 6) und das Installationsmedium.
if [ "$ARCH" = aarch64 ]; then
	FIRMWARE="u-boot.bin tvs-start-schluessel.dtb"
	for f in sicher.img system.img tvs.itb linux.dtb wiederherstellung.img installation.img; do [ -f "$f" ] && FIRMWARE="$FIRMWARE $f"; done
fi
sha256sum disk.img $KERNEL rootfs.ext2 daten.ext4 $(ls steuerung.ext4 steuerung.roh 2>/dev/null) $FIRMWARE > "$PROTOKOLL/$name-$stempel.sha256"
du -sk "$AUS" | awk '{print "bauordner_kb " $1}' >> "$PROTOKOLL/$name-$stempel.sha256"
# Pruefbau (Reproduzierbarkeit): nichts nach dist kopieren, die abgenommenen Dateien bleiben unberuehrt.
if [ "${TVS_PRUEFBAU:-0}" = 1 ]; then
	make -C "$AUS" legal-info >/dev/null 2>&1 || true
	tail -n 1 "$log"
	cat "$PROTOKOLL/$name-$stempel.sha256"
	exit 0
fi
cp -f disk.img $KERNEL rootfs.ext2 $FIRMWARE "$ZIEL/"
cp -f "$PROTOKOLL/$name-$stempel.sha256" "$ZIEL/SHA256SUMS-$name"
make -C "$AUS" legal-info >/dev/null 2>&1 && tar -C "$AUS" -czf "$ZIEL/lizenzen-$name.tar.gz" legal-info/manifest.csv legal-info/host-manifest.csv legal-info/licenses 2>/dev/null || true
tail -n 1 "$log"
cat "$PROTOKOLL/$name-$stempel.sha256"
