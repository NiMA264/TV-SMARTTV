#!/bin/sh
# S4-Prototyp (isoliert): U-Boot 2026.01 als Firmware fuer qemu-x86_64 bauen und Test-FIT-Abbilder erzeugen.
# Schreibt nur nach /opt/tvsmart/s4-proto. Liest (unveraendert): U-Boot-Quellarchiv aus /opt/tvsmart/dl, den
# x86-Kernel des Baus /opt/tvsmart/bau, den oeffentlichen Testschluessel aus /opt/tvsmart/bau-0.9-aarch64/images und
# den Testschluessel /opt/tvsmart/schluessel/start (kein neuer Schluessel). Bestehende GRUB-Abbilder bleiben unberuehrt.
#   sh bau.sh
set -eu
HIER=$(cd "$(dirname "$0")" && pwd)
P=/opt/tvsmart/s4-proto
BR=/opt/tvsmart/buildroot-2026.02.3
DL=/opt/tvsmart/dl
X86=/opt/tvsmart/bau
KEYDTB=/opt/tvsmart/bau-0.9-aarch64/images/tvs-start-schluessel.dtb
SCHLUESSEL=/opt/tvsmart/schluessel/start
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
unset PERL_MM_OPT CDPATH
export SOURCE_DATE_EPOCH=1795564800
mkdir -p "$P/schluessel" "$P/abbilder"

echo "== 1. Hilfswerkzeuge (Buildroot, nur Host-Pakete) in $P/br"
ls "$DL" > "$P/dl-vorher.txt"
cat > "$P/br.defconfig" <<EOF
BR2_x86_64=y
BR2_DL_DIR="$DL"
BR2_DOWNLOAD_FORCE_CHECK_HASHES=y
EOF
make -s -C "$BR" O="$P/br" defconfig BR2_DEFCONFIG="$P/br.defconfig"
make -s -C "$P/br" host-python3 host-python-setuptools host-python-pylibfdt host-python-pyelftools host-dtc \
	host-openssl host-bison host-flex host-pkgconf
ls "$DL" > "$P/dl-nachher.txt"
echo "neu im Downloadordner:"; diff "$P/dl-vorher.txt" "$P/dl-nachher.txt" | sed -n 's/^> //p' | while read -r d; do du -sk "$DL/$d"; done
H=$P/br/host

echo "== 2. U-Boot-Quelle"
A=$DL/uboot/u-boot-2026.01.tar.bz2
SOLL=$(awk '$3=="u-boot-2026.01.tar.bz2"{print $2}' "$BR/boot/uboot/uboot.hash")
IST=$(sha256sum "$A" | cut -d' ' -f1)
[ "$SOLL" = "$IST" ] || { echo "Pruefsumme U-Boot-Archiv falsch"; exit 1; }
rm -rf "$P/u-boot-2026.01" "$P/uboot-bau"
tar -C "$P" -xjf "$A"
Q=$P/u-boot-2026.01
install -m 0644 "$HIER/tvsproto.env" "$Q/board/emulation/qemu-x86/tvsproto.env"

echo "== 3. Devicetree-Ergaenzung: Startschluessel und Zaehlerspeicher"
"$H/bin/dtc" -I dtb -O dts "$KEYDTB" 2>/dev/null | sed '/^\/dts-v1\/;/d' > "$P/schluessel/tvs-proto.dtsi"
grep -q 'key-tvs-start' "$P/schluessel/tvs-proto.dtsi" || { echo "Schluesselknoten fehlt"; exit 1; }
cat >> "$P/schluessel/tvs-proto.dtsi" <<'EOF'

/* Zaehlerspeicher: zweite QEMU-pflash-Bank direkt unter der 2-MiB-Firmware (4 GiB - 2 MiB - 256 KiB) */
/ {
	flash@ffdc0000 {
		compatible = "cfi-flash";
		reg = <0xffdc0000 0x40000>;
		bank-width = <1>;
	};
};
EOF

echo "== 4. Konfiguration"
export PATH="$H/bin:$PATH"
make -C "$Q" O="$P/uboot-bau" CROSS_COMPILE="$X86/host/bin/x86_64-linux-" HOSTCC=gcc qemu-x86_64_defconfig >/dev/null
"$Q/scripts/kconfig/merge_config.sh" -m -O "$P/uboot-bau" "$P/uboot-bau/.config" "$HIER/uboot.fragment" >/dev/null
make -C "$Q" O="$P/uboot-bau" CROSS_COMPILE="$X86/host/bin/x86_64-linux-" HOSTCC=gcc olddefconfig >/dev/null
grep -v '^#' "$HIER/uboot.fragment" | grep . | while read -r z; do
	grep -qxF "$z" "$P/uboot-bau/.config" || { echo "nicht uebernommen: $z"; }
done
grep '^# CONFIG_.* is not set' "$HIER/uboot.fragment" | while read -r z; do
	o=$(echo "$z" | sed 's/^# \(CONFIG_[A-Z0-9_]*\) is not set/\1/')
	grep -q "^$o=" "$P/uboot-bau/.config" && echo "nicht abgeschaltet: $o"
done || true

echo "== 5. Bauen"
make -C "$Q" O="$P/uboot-bau" CROSS_COMPILE="$X86/host/bin/x86_64-linux-" HOSTCC="gcc -isystem $H/include" \
	HOSTLDFLAGS="-L$H/lib -Wl,-rpath,$H/lib" -j16 > "$P/uboot-bau.log" 2>&1 || { tail -40 "$P/uboot-bau.log"; exit 1; }
ls -l "$P/uboot-bau/u-boot.rom"
MKIMAGE=$P/uboot-bau/tools/mkimage
CHECK=$P/uboot-bau/tools/fit_check_sign

echo "== 6. Test-FIT-Abbilder"
LX=$X86/build/linux-6.18.7
A2=$P/abbilder
cp "$LX/arch/x86/boot/vmlinux.bin" "$A2/vmlinux.bin"
cp "$LX/arch/x86/boot/setup.bin" "$A2/setup.bin"
# bzImage = setup.bin (aufgefuellt) + vmlinux.bin: Gegenprobe, dass beide zum verwendeten bzImage gehoeren
cmp -s -n "$(stat -c %s "$A2/vmlinux.bin")" -i "$(( $(stat -c %s "$X86/images/bzImage") - $(stat -c %s "$A2/vmlinux.bin") )):0" \
	"$X86/images/bzImage" "$A2/vmlinux.bin" && echo "vmlinux.bin = Ende von bzImage: ja" || { echo "vmlinux.bin passt nicht zu bzImage"; exit 1; }
its() { sed -e "s#@KERNEL@#$A2/vmlinux.bin#" -e "s#@SETUP@#$A2/setup.bin#" -e "s#@ROLLE@#$1#" "$HIER/tvs-x86.its"; }
its system > "$A2/gut.its"
"$MKIMAGE" -f "$A2/gut.its" -k "$SCHLUESSEL" "$A2/gut.itb" > "$A2/gut.mkimage.txt"
"$CHECK" -f "$A2/gut.itb" -k "$KEYDTB" -c tvs > "$A2/gut.check.txt" 2>&1 && echo "fit_check_sign gut: OK" || { cat "$A2/gut.check.txt"; exit 1; }
# unsigniert: gleiche Konfiguration ohne Signaturknoten
its system | awk '/signature-1 \{/{s=1} s&&/\};/{s=0; next} !s' > "$A2/unsigniert.its"
"$MKIMAGE" -f "$A2/unsigniert.its" "$A2/unsigniert.itb" > /dev/null
# manipuliert: ein Byte mitten in den Kerneldaten des signierten Abbilds
cp "$A2/gut.itb" "$A2/manipuliert.itb"
OFF=$((1024 * 1024))
B=$(dd if="$A2/manipuliert.itb" bs=1 skip=$OFF count=1 2>/dev/null | od -An -tu1 | tr -d ' ')
printf "$(printf '\\%03o' $(( (B + 1) % 256 )))" | dd of="$A2/manipuliert.itb" bs=1 seek=$OFF conv=notrunc 2>/dev/null
"$CHECK" -f "$A2/manipuliert.itb" -k "$KEYDTB" -c tvs > "$A2/manipuliert.check.txt" 2>&1 && { echo "manipuliert wird akzeptiert"; exit 1; } || echo "fit_check_sign manipuliert: abgewiesen (Versatz $OFF)"

echo "== 7. Datentraeger (MBR wie qemu-aarch64: Partition 2 traegt das FIT ab Sektor 0)"
for v in gut unsigniert manipuliert; do
	D=$A2/disk-$v.img
	rm -f "$D"; truncate -s 40M "$D"
	printf 'label: dos\nstart=2048, size=2048, type=83\nstart=4096, size=65536, type=83\n' | sfdisk -q "$D"
	dd if="$A2/$v.itb" of="$D" bs=512 seek=4096 conv=notrunc status=none
done
cp "$X86/images/rootfs.ext2" "$A2/rootfs.ext2"
ls -l "$A2"/*.itb "$A2"/disk-*.img "$P/uboot-bau/u-boot.rom"
sha256sum "$P/uboot-bau/u-boot.rom" "$A2"/*.itb > "$P/SHA256SUMS"
du -sk "$P"
