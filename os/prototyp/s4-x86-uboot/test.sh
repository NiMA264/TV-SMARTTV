#!/bin/sh
# S4-Prototyp: Faelle im Emulator (qemu-system-x86_64, TCG) mit der Firmware aus bau.sh.
# Startet je Fall genau einen eigenen QEMU-Prozess und beendet nur diesen (gemerkte PID).
#   sh test.sh AUSGABEORDNER
set -u
P=/opt/tvsmart/s4-proto
A=$P/abbilder
ROM=$P/uboot-bau/u-boot.rom
E=${1:?Ausgabeordner}
mkdir -p "$E"
ERG=$E/ergebnis.txt
: > "$ERG"
PASS=0; FAIL=0
pruefe() { if [ "$2" = 1 ]; then echo "PASS $1" >> "$ERG"; PASS=$((PASS+1)); else echo "FAIL $1" >> "$ERG"; FAIL=$((FAIL+1)); fi; }
hat() { grep -q -- "$2" "$E/$1.log" && echo 1 || echo 0; }
nicht() { grep -q -- "$2" "$E/$1.log" && echo 0 || echo 1; }
anzahl() { grep -c -- "$2" "$E/$1.log"; }

neuer_speicher() { tr '\000' '\377' < /dev/zero | head -c 262144 > "$1"; }

fall() { # NAME MASCHINE DISK SICHER SEKUNDEN
	n=$1; log=$E/$n.log; : > "$log"
	qemu-system-x86_64 -name "tvs-s4-proto-$n" -machine "$2" -accel tcg -cpu max -smp 2 -m 1024 \
		-drive if=pflash,unit=0,format=raw,readonly=on,file="$ROM" \
		-drive if=pflash,unit=1,format=raw,file="$4" \
		-drive file="$3",if=virtio,format=raw,snapshot=on \
		-drive file="$A/rootfs.ext2",if=virtio,format=raw,readonly=on \
		-device i6300esb -action watchdog=reset \
		-display none -monitor none -serial file:"$log" &
	pid=$!
	echo "$n: qemu pid=$pid" >> "$E/prozesse.txt"
	t=0
	while [ $t -lt "$5" ]; do
		kill -0 $pid 2>/dev/null || break
		grep -q -e 'Run /sbin/init' -e 'Kernel panic' -e 'TVS-PROTO kein_start' "$log" && { sleep 3; break; }
		# rootwait wartet sonst unbegrenzt; 30 s nach der Meldung sind alle Blockgeraete laengst geprueft
		grep -q 'Waiting for root device' "$log" && { sleep 30; grep -q 'Run /sbin/init' "$log" || { echo "$n: Wurzelgeraet nicht gefunden" >> "$E/prozesse.txt"; break; }; }
		sleep 2; t=$((t+2))
	done
	echo "$n: dauer_s=$t" >> "$E/prozesse.txt"
	kill $pid 2>/dev/null; wait $pid 2>/dev/null
}

S=$E/sicher-q35.img; neuer_speicher "$S"
fall q35-gut q35 "$A/disk-gut.img" "$S" 400
pruefe "P1 q35: U-Boot 2026.01 startet als Firmware (pflash)" "$(hat q35-gut 'U-Boot 2026.01')"
pruefe "P2 Zaehlerspeicher leer erkannt und beschrieben, dann Neustart" "$( [ "$(anzahl q35-gut 'TVS-PROTO flash leer')" = 1 ] && [ "$(anzahl q35-gut 'flash geschrieben, neustart')" = 1 ] && echo 1 || echo 0)"
pruefe "P3 nach Neustart Zaehlerspeicher gelesen (Schreiben erhalten)" "$(hat q35-gut 'TVS-PROTO flash gelesen')"
pruefe "P4 FIT-Signatur der Konfiguration geprueft (sha256,rsa3072:tvs-start)" "$(hat q35-gut 'sha256,rsa3072:tvs-start+')"
pruefe "P5 signierte Eigenschaft gelesen: rolle=system" "$(hat q35-gut 'TVS-PROTO geprueft rolle=system')"
pruefe "P6 Linux 6.18.7 startet aus dem FIT (setup.bin + Kernel)" "$(hat q35-gut 'Linux version 6.18.7')"
pruefe "P7 Wurzeldateisystem eingehaengt, init gestartet" "$(hat q35-gut 'Run /sbin/init')"
pruefe "P8 Watchdog i6300esb unter Linux erkannt" "$(hat q35-gut 'i6300ESB')"
pruefe "P9 keine Kernel-Panik" "$(nicht q35-gut 'Kernel panic')"

fall q35-erneut q35 "$A/disk-gut.img" "$S" 400
pruefe "P10 neuer QEMU-Start, gleicher Speicher: sofort gelesen, nicht neu geschrieben" "$( [ "$(anzahl q35-erneut 'TVS-PROTO flash gelesen')" -ge 1 ] && [ "$(anzahl q35-erneut 'flash leer')" = 0 ] && echo 1 || echo 0)"
pruefe "P11 erneut Linux gestartet" "$(hat q35-erneut 'Run /sbin/init')"

fall q35-manipuliert q35 "$A/disk-manipuliert.img" "$S" 200
pruefe "N1 manipuliertes FIT: kein Linux-Start" "$(nicht q35-manipuliert 'Linux version')"
pruefe "N2 manipuliertes FIT: sicherer Halt (kein_start)" "$(hat q35-manipuliert 'TVS-PROTO kein_start')"

fall q35-unsigniert q35 "$A/disk-unsigniert.img" "$S" 200
pruefe "N3 unsigniertes FIT: kein Linux-Start" "$(nicht q35-unsigniert 'Linux version')"
pruefe "N4 unsigniertes FIT: sicherer Halt (kein_start)" "$(hat q35-unsigniert 'TVS-PROTO kein_start')"

# Maschine pc (i440fx) braucht ein eigenes Firmwareabbild (Devicetree qemu-x86_i440fx); hier nur q35 wie das Produkt.

echo "ergebnis PASS=$PASS FAIL=$FAIL" >> "$ERG"
cat "$ERG"
