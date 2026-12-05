#!/bin/sh
# Startet das Emulatorprofil qemu-x86_64. Aufruf durch werkzeuge/os-abnahme*.mjs.
#   sh qemu-lauf.sh ABBILD.qcow2 SERIELL.log TON.wav QMP_PORT RAM_MB [TESTEINGRIFF] [MEDIUM.img]
# Ohne KVM (WSL2 unter Windows 10 bietet keine verschachtelte Virtualisierung) laeuft QEMU per TCG.
# MEDIUM wird als zweiter, nur lesbarer virtio-Datentraeger angehaengt (Aktualisierungsmedium).
# Watchdog: Intel 6300ESB; laeuft er ab, setzt QEMU die Maschine zurueck (wie ein Hardware-Watchdog).
set -eu
export PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin
ABBILD=$1 SERIELL=$2 TON=$3 PORT=$4 RAM=$5 EINGRIFF=${6:-} MEDIUM=${7:-}
set -- -name tvsmart-qemu-x86_64 -machine q35 -accel tcg -cpu max -smp 2 -m "$RAM" \
	-drive file="$ABBILD",if=virtio,format=qcow2 \
	-device VGA,xres=1280,yres=720,edid=on \
	-netdev user,id=n0 -device virtio-net-pci,netdev=n0 \
	-device i6300esb -action watchdog=reset \
	-audiodev wav,id=a0,path="$TON" -device intel-hda -device hda-output,audiodev=a0 \
	-serial file:"$SERIELL" \
	-qmp tcp:127.0.0.1:"$PORT",server=on,wait=off \
	-display none
if [ -n "$EINGRIFF" ] && [ "$EINGRIFF" != "-" ]; then
	set -- "$@" -fw_cfg name=opt/tvsmart/test,string="$(printf '%s' "$EINGRIFF" | sed 's/,/,,/g')"
fi
if [ -n "$MEDIUM" ]; then
	set -- "$@" -drive file="$MEDIUM",if=virtio,format=raw,readonly=on
fi
exec qemu-system-x86_64 "$@"
