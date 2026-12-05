#!/bin/sh
# Legt eine Schreibschicht ueber das unveraenderte Abbild. Optional wird die Datenpartition unbrauchbar gemacht.
#   sh overlay.sh DISK.img OVERLAY.qcow2 [BYTE_OFFSET_DATENPARTITION]
set -eu
export PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin
mkdir -p "$(dirname "$2")"
rm -f "$2"
qemu-img create -q -f qcow2 -b "$1" -F raw "$2"
if [ -n "${3:-}" ]; then
	# Nullt die ersten 2 MiB der Datenpartition (Superblock), nur in der Schreibschicht.
	qemu-io -f qcow2 -c "write -z $3 2M" "$2" >/dev/null
fi
echo "overlay $2"
