#!/bin/sh
# Werkzeuge fuer die Schreibschicht (qcow2) einer Abnahme. Das Grundabbild bleibt immer unveraendert.
#   sh schicht.sh schreibe OVERLAY OFFSET LAENGE [null|muster]
#        Bereich in der Schreibschicht ueberschreiben (null: Nullen, muster: 0x5a), z. B. Systempartition beschaedigen
#   sh schicht.sh belegt OVERLAY OFFSET LAENGE
#        Bytes, die in diesem Bereich in der Schreibschicht selbst liegen (0 = dort wurde nie geschrieben)
#   sh schicht.sh gleich OVERLAY OFFSET LAENGE
#        SHA-256 des Bereichs durch die Schreibschicht gegen das Grundabbild; "gleich" oder "anders"
#        (bytegenau; "belegt" zaehlt dagegen ganze qcow2-Cluster, die ueber Partitionsgrenzen reichen koennen)
#   sh schicht.sh steuerorte DISK.img PARTITION_OFFSET
#        Byte-Offsets von grubenv und grubenv.b im Abbild (Steuerpartition, ext4 mit 1-KiB-Bloecken)
#   sh schicht.sh einspielen OVERLAY OFFSET DATEI [QUELL_OFFSET LAENGE]
#        Datei (oder Ausschnitt in ganzen MiB) an OFFSET in die Schicht schreiben
#   sh schicht.sh steuerblock OVERLAY P1_OFFSET "name=wert ..." [haupt|sicherung|beide]
#        Bootsteuerung fuer U-Boot (qemu-aarch64) in gueltigem Aufbau schreiben
#   sh schicht.sh sicher OVERLAY GRUNDABBILD [beschaedigt|zaehler N]
#        Schreibschicht des Zaehlerspeichers (Anti-Rollback, qemu-aarch64) anlegen, optional beschaedigen oder mit
#        gueltigem Mindestzaehler N (tvs_minfolge=N, tvs_minwh=0) beschreiben
#   sh schicht.sh leer DATEI BYTES
#        leeres Grundabbild (nur Nullen) fuer einen leeren Datentraeger anlegen, wenn es fehlt (Erstinstallation, S3)
set -eu
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
case "$1" in
	schreibe)
		art=${5:-null}
		if [ "$art" = null ]; then befehl="write -z $3 $4"; else befehl="write -P 0x5a $3 $4"; fi
		qemu-io -f qcow2 -c "$befehl" "$2" >/dev/null
		echo "geschrieben $art $3 $4"
		;;
	belegt)
		# Eintraege der obersten Schicht (depth 0) mit Daten, geschnitten mit dem Bereich
		qemu-img map --output=json "$2" | tr -d ' \n' | sed 's/},{/}\n{/g; s/^\[//; s/\]$//' | awk -v a="$3" -v l="$4" '
			{
				s = $0; sub(/.*"start":/, "", s); sub(/,.*/, "", s)
				n = $0; sub(/.*"length":/, "", n); sub(/,.*/, "", n)
				d = $0; sub(/.*"depth":/, "", d); sub(/,.*/, "", d)
				if (d == 0 && $0 ~ /"data":true/) {
					von = (s > a) ? s : a; bis = (s + n < a + l) ? s + n : a + l
					if (bis > von) summe += bis - von
				}
			}
			END { print summe + 0 }'
		;;
	gleich)
		basis=$(qemu-img info --output=json "$2" | tr -d " \n" | sed -n "s/.*\"backing-filename\":\"\([^\"]*\)\".*/\1/p")
		[ -n "$basis" ] || { echo "kein Grundabbild"; exit 1; }
		# Ganzes Abbild durch die Schicht lesen (eigene Temporaerdatei, danach entfernt), dann den Bereich hashen.
		t=$(mktemp)
		qemu-img convert -f qcow2 -O raw "$2" "$t"
		a=$(dd if="$t" bs=512 skip=$(($3 / 512)) count=$(($4 / 512)) 2>/dev/null | sha256sum | cut -d" " -f1)
		b=$(dd if="$basis" bs=512 skip=$(($3 / 512)) count=$(($4 / 512)) 2>/dev/null | sha256sum | cut -d" " -f1)
		rm -f "$t"
		[ "$a" = "$b" ] && echo "gleich $a" || echo "anders $a $b"
		;;
	steuerorte)
		t=$(mktemp)
		# Partition 1 beginnt nicht auf einer 1-KiB-Grenze (Sektor 293): in 512-Byte-Schritten ausschneiden
		dd if="$2" of="$t" bs=512 skip=$(($3 / 512)) count=16384 2>/dev/null
		for d in grubenv grubenv.b; do
			b=$(debugfs -R "bmap /boot/grub/$d 0" "$t" 2>/dev/null | tail -n 1)
			o=$(($3 + b * 1024))
			# Kontrolle: dort muss der Kopf der GRUB-Umgebung stehen
			k=$(dd if="$2" bs=1 skip="$o" count=24 2>/dev/null)
			[ "$k" = "# GRUB Environment Block" ] || { echo "$d: Kopf nicht an $o"; exit 1; }
			echo "$d $o"
		done
		rm -f "$t"
		;;
	einspielen)
		# einspielen OVERLAY OFFSET DATEI [QUELL_OFFSET LAENGE]: Inhalt einer Datei in die Schicht schreiben,
		# z. B. ein System direkt in Partition B (wie ein Angreifer mit Schreibzugriff auf den Datentraeger).
		t=$(mktemp)
		if [ -n "${5:-}" ]; then dd if="$4" of="$t" bs=1M skip=$(($5 / 1048576)) count=$(($6 / 1048576)) 2>/dev/null
		else cp "$4" "$t"; fi
		n=$(wc -c < "$t")
		qemu-io -f qcow2 -c "write -s $t $3 $n" "$2" >/dev/null
		rm -f "$t"
		echo "eingespielt $n Bytes bei $3"
		;;
	steuerblock)
		# steuerblock OVERLAY P1_OFFSET "name=wert ..." [haupt|sicherung|beide]: Bootsteuerung fuer U-Boot (qemu-aarch64)
		# in gueltigem Aufbau schreiben (wie tvs-update/post-image.sh), um Zustaende wie einen Probestart herzustellen.
		t=$(mktemp -d)
		printf 'tvs_env=1\n' > "$t/text"
		for p in $4; do printf '%s\n' "$p" >> "$t/text"; done
		n=$(wc -c < "$t/text")
		{ cat "$t/text"; head -c $((895 - n)) /dev/zero | tr '\000' '#'; printf '\n'; } > "$t/block"
		printf 'pruef=%s\n' "$(sha256sum "$t/block" | cut -c1-64)" > "$t/pruef"
		m=$(wc -c < "$t/pruef")
		{ cat "$t/pruef"; head -c $((127 - m)) /dev/zero | tr '\000' '#'; printf '\n'; } >> "$t/block"
		[ "$(wc -c < "$t/block")" = 1024 ] || { echo "Block nicht 1024 Bytes"; exit 1; }
		wo=${5:-beide}
		[ "$wo" = sicherung ] || qemu-io -f qcow2 -c "write -s $t/block $3 1024" "$2" >/dev/null
		[ "$wo" = haupt ] || qemu-io -f qcow2 -c "write -s $t/block $(($3 + 32768)) 1024" "$2" >/dev/null
		rm -rf "$t"
		echo "steuerblock $wo: $4"
		;;
	sicher)
		# sicher OVERLAY GRUNDABBILD [beschaedigt]: Schreibschicht des Zaehlerspeichers (qemu-aarch64, zweite Flash-Bank)
		# vor dem ersten Start anlegen; mit "beschaedigt" beide Kopien des Mindestzaehlers mit Nullen ueberschreiben.
		[ -f "$2" ] || qemu-img create -q -f qcow2 -F raw -b "$3" "$2"
		if [ "${4:-}" = beschaedigt ]; then
			qemu-io -f qcow2 -c "write -z 0 1024" "$2" >/dev/null
			qemu-io -f qcow2 -c "write -z 262144 1024" "$2" >/dev/null
		elif [ "${4:-}" = zaehler ]; then
			case "${5:-}" in ''|*[!0-9]*) echo "zaehler braucht eine Zahl"; exit 2 ;; esac
			# Block im Format der Bootsteuerung (wie post-image.sh): Zeilen, '#'-Auffuellung, Pruefsumme ab 0x380
			t=$(mktemp -d)
			printf 'tvs_sicher=1\ntvs_minfolge=%s\ntvs_minwh=0\n' "$5" > "$t/text"
			n=$(wc -c < "$t/text")
			{ cat "$t/text"; head -c $((895 - n)) /dev/zero | tr '\000' '#'; printf '\n'; } > "$t/block"
			printf 'pruef=%s\n' "$(sha256sum "$t/block" | cut -c1-64)" > "$t/pruef"
			m=$(wc -c < "$t/pruef")
			{ cat "$t/pruef"; head -c $((127 - m)) /dev/zero | tr '\000' '#'; printf '\n'; } >> "$t/block"
			[ "$(wc -c < "$t/block")" = 1024 ] || { echo "Block nicht 1024 Bytes"; exit 1; }
			qemu-io -f qcow2 -c "write -s $t/block 0 1024" "$2" >/dev/null
			qemu-io -f qcow2 -c "write -s $t/block 262144 1024" "$2" >/dev/null
			rm -rf "$t"
		fi
		echo "zaehlerspeicher $2 ${4:-unveraendert} ${5:-}"
		;;
	leer)
		mkdir -p "$(dirname "$2")"
		[ -f "$2" ] || qemu-img create -q -f raw "$2" "$3"
		[ "$(wc -c < "$2")" = "$3" ] || { echo "$2 hat nicht $3 Bytes"; exit 1; }
		echo "leer $2 $3"
		;;
	*) echo "Aufruf: $0 schreibe|belegt|gleich|steuerorte|einspielen|steuerblock|sicher|leer ..."; exit 2 ;;
esac
