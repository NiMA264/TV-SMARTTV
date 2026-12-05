#!/bin/sh
# Diagnose SPL "Failed to set up video": je Variante ein eigener QEMU mit timeout 40 s
P=/opt/tvsmart/s4-proto; A=$P/abbilder; ROM=$P/uboot-bau/u-boot.rom
E=/mnt/e/DevTools/tvsmart-arbeit/s4-diagnose; mkdir -p "$E"
tr '\000' '\377' < /dev/zero | head -c 262144 > "$E/sicher.img"
v() { n=$1; shift
  timeout 40 qemu-system-x86_64 -name "tvs-s4-diag-$n" -accel tcg -cpu max -smp 2 -m 1024 "$@" \
    -drive file="$A/disk-gut.img",if=virtio,format=raw,snapshot=on -display none -monitor none -serial file:"$E/$n.log"
  echo "== $n: $(grep -m1 -o 'Failed to set up video\|U-Boot 2026.01 (\|TVS-PROTO[^\r]*' "$E/$n.log" | head -3 | tr '\n' '|')"
}
v a-bios-q35 -machine q35 -bios "$ROM"
v b-bios-pc -machine pc -bios "$ROM"
v c-pflash-q35-vganone -machine q35 -vga none -drive if=pflash,unit=0,format=raw,readonly=on,file="$ROM"
v d-pflash-q35-std -machine q35 -vga std -drive if=pflash,unit=0,format=raw,readonly=on,file="$ROM"
v e-bios-q35-vganone -machine q35 -vga none -bios "$ROM"
