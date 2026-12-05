#!/bin/sh
P=/opt/tvsmart/s4-proto; A=$P/abbilder; ROM=$P/uboot-bau/u-boot.rom
E=/mnt/e/DevTools/tvsmart-arbeit/s4-diagnose; mkdir -p "$E"
tr '\000' '\377' < /dev/zero | head -c 262144 > "$E/sicher-g.img"
timeout 90 qemu-system-x86_64 -name tvs-s4-diag-g -machine q35 -accel tcg -cpu max -smp 2 -m 1024 \
  -drive if=pflash,unit=0,format=raw,readonly=on,file="$ROM" -drive if=pflash,unit=1,format=raw,file="$E/sicher-g.img" \
  -drive file="$A/disk-gut.img",if=virtio,format=raw,snapshot=on -drive file="$A/rootfs.ext2",if=virtio,format=raw,readonly=on \
  -device i6300esb -action watchdog=reset -display none -monitor none -serial file:"$E/g-q35-acpioff.log"
grep -n -E 'U-Boot 20|Flash:|TVS-PROTO|Verifying|Starting kernel|Linux version|Run /sbin|i6300|panic|Resetting|ERROR|Failed' "$E/g-q35-acpioff.log" | head -40
od -An -tx1 -N8 "$E/sicher-g.img"
