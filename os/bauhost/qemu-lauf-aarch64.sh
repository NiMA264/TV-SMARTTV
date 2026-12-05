#!/bin/sh
# Startet das Emulatorprofil qemu-aarch64 (QEMU virt, Cortex-A72). Aufruf durch werkzeuge/os-rauch.mjs und os-abnahme*.mjs.
#   sh qemu-lauf-aarch64.sh ABBILD.qcow2 SERIELL.log TON.wav QMP_PORT RAM_MB TESTEINGRIFF|- FIRMWARE_ORDNER [MEDIUM.img]
# Firmware ist U-Boot (FIRMWARE_ORDNER/u-boot.bin, als -bios). U-Boot startet nur ein gueltig signiertes FIT-Abbild
# der Zielpartition. Den Pruefschluessel (FIRMWARE_ORDNER/tvs-start-schluessel.dtb) bekommt U-Boot ueber den
# Devicetree der Maschine: Er wird hier mit dem von QEMU erzeugten Devicetree zusammengefuehrt und mit -dtb
# uebergeben (Verfahren nach doc/develop/devicetree/dt_qemu.rst von U-Boot). Beides gehoert wie ein ROM zur
# Maschine, nicht zum Datentraeger; ein Angreifer mit Schreibzugriff auf den Datentraeger aendert es nicht.
# Watchdog: Intel 6300ESB am PCI-Bus; laeuft er ab, setzt QEMU die Maschine zurueck.
# MEDIUM wird als zweiter, nur lesbarer virtio-Datentraeger angehaengt (Aktualisierungsmedium, /dev/vdb).
# Ohne KVM (x86-Host) laeuft QEMU per TCG. Ein Emulatorerfolg belegt nichts fuer TV-SoCs.
set -eu
export PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin
ABBILD=$1 SERIELL=$2 TON=$3 PORT=$4 RAM=$5 EINGRIFF=${6:--} FIRMWARE=$7 MEDIUM=${8:-}
DTC=${TVS_DTC:-/opt/tvsmart/bau-aarch64/host/bin/dtc}
ORT=$(dirname "$SERIELL")
maschine() {
	echo -machine "virt$1" -accel tcg -cpu cortex-a72 -smp 2 -m "$RAM"
}
set -- -name tvsmart-qemu-aarch64 \
	-drive file="$ABBILD",if=none,format=qcow2,id=hd0 -device virtio-blk-pci,drive=hd0 \
	-device virtio-gpu-pci,xres=1280,yres=720 \
	-device virtio-keyboard-pci \
	-netdev user,id=n0 -device virtio-net-pci,netdev=n0 \
	-device i6300esb -action watchdog=reset \
	-audiodev wav,id=a0,path="$TON" -device intel-hda -device hda-output,audiodev=a0 \
	-display none
if [ "$EINGRIFF" != "-" ]; then
	set -- "$@" -fw_cfg name=opt/tvsmart/test,string="$(printf '%s' "$EINGRIFF" | sed 's/,/,,/g')"
fi
if [ -n "$MEDIUM" ]; then
	set -- "$@" -drive file="$MEDIUM",if=none,format=raw,readonly=on,id=md0 -device virtio-blk-pci,drive=md0
fi
# Zaehlerspeicher fuer Anti-Rollback (ab 0.9.0): zweite Flash-Bank, Stellvertreter fuer RPMB/OTP eines Geraets.
# Je Maschine eine eigene Schreibschicht neben der des Datentraegers; sie bleibt ueber Neustarts derselben Maschine
# erhalten (wird nur angelegt, wenn sie fehlt).
if [ -f "$FIRMWARE/sicher.img" ]; then
	SICHER="${ABBILD%.qcow2}-sicher.qcow2"
	[ -f "$SICHER" ] || qemu-img create -q -f qcow2 -F raw -b "$FIRMWARE/sicher.img" "$SICHER"
	set -- "$@" -drive if=pflash,unit=1,format=qcow2,file="$SICHER"
fi
# Devicetree der Maschine mit genau diesen Angaben erzeugen, Pruefschluessel ergaenzen.
qemu-system-aarch64 $(maschine ",dumpdtb=$ORT/maschine.dtb") -bios "$FIRMWARE/u-boot.bin" "$@" -serial null >/dev/null
"$DTC" -q -I dtb -O dts "$ORT/maschine.dtb" > "$ORT/maschine.dts"
"$DTC" -q -I dtb -O dts "$FIRMWARE/tvs-start-schluessel.dtb" | grep -v '/dts-v1/' >> "$ORT/maschine.dts"
"$DTC" -q -I dts -O dtb -o "$ORT/firmware.dtb" "$ORT/maschine.dts"
exec qemu-system-aarch64 $(maschine "") -bios "$FIRMWARE/u-boot.bin" -dtb "$ORT/firmware.dtb" "$@" \
	-serial file:"$SERIELL" -qmp tcp:127.0.0.1:"$PORT",server=on,wait=off
