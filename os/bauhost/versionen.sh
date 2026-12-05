#!/bin/sh
# Hält die Versionen der Bauumgebung fest. Läuft in der WSL-Distribution TVSMART-Bau.
set -e
. /etc/os-release
echo "distribution: $PRETTY_NAME"
echo "kernel: $(uname -r)"
dpkg-query -W -f='${Package} ${Version}\n' build-essential gcc make binutils perl python3 git wget rsync cpio qemu-system-x86 qemu-system-arm qemu-utils socat openssl
# Toolchains der Zielsysteme (nur wenn gebaut)
for g in /opt/tvsmart/bau/host/bin/x86_64-buildroot-linux-musl-gcc /opt/tvsmart/bau-aarch64/host/bin/aarch64-linux-gcc; do
	[ -x "$g" ] && echo "toolchain $(basename "$g"): $("$g" --version | head -n 1)"
done
true
