#!/bin/sh
# Phase B (2026-11-29, nur lesend): Fehlalarme des X-Waechters und Nutzung von aserver/libatopology.
echo "== Waechterausdruck gegen alle vorhandenen Zielsysteme"
for T in /opt/tvsmart/bau/target /opt/tvsmart/bau-aarch64/target /opt/tvsmart/bau-0.9-aarch64/target \
	/opt/tvsmart/vollbau-0.9-s3/s3-x86-a4/target /opt/tvsmart/vollbau-0.9-s3/s3-arm-a3/target; do
	[ -d "$T" ] || continue
	h=$(grep -rlaE 'X{32,}' "$T" 2>/dev/null)
	echo "$T treffer=$(printf '%s' "$h" | grep -c .) andere=$(printf '%s\n' "$h" | grep -vE '^$|/usr/bin/aserver$|/usr/lib/libatopology\.so' | wc -l)"
	printf '%s\n' "$h" | grep -vE '^$|/usr/bin/aserver$|/usr/lib/libatopology\.so' | sed 's/^/  ANDERE /'
done
echo "== Grenzfall: laengste X-Folge in Dateien ohne aserver/libatopology (Abstand zur Schwelle 32)"
T=/opt/tvsmart/vollbau-0.9-s3/s3-x86-a4/target
grep -rhaoE 'X{6,}' "$T" 2>/dev/null | awk '{print length($0)}' | sort -n | uniq -c | tail -n 5
for f in $(grep -rlaE 'X{6,}' "$T" 2>/dev/null | grep -vE '/usr/bin/aserver$|/usr/lib/libatopology\.so' | head -n 10); do
	echo "  ${f#$T} max=$(grep -aoE 'X{6,}' "$f" | awk '{print length($0)}' | sort -n | tail -n1)"
done
echo "== Nutzung von aserver / shm-Plugin / libatopology im Zielsystem"
for T in /opt/tvsmart/vollbau-0.9-s3/s3-x86-a4/target /opt/tvsmart/vollbau-0.9-s3/s3-arm-a3/target; do
	echo "-- $T"
	grep -rlaE 'aserver' "$T/etc" "$T/usr/share/alsa" "$T/usr/libexec" "$T/usr/share/tvs" 2>/dev/null | head
	grep -rnE '\btype[[:space:]]+shm\b|pcm\.shm|ctl\.shm' "$T/etc" "$T/usr/share/alsa" 2>/dev/null | head -n 5
	ls "$T"/etc/asound.conf 2>/dev/null
	echo "libasound-Verwender: $(for f in $(find "$T" -type f \( -perm -u+x -o -name '*.so*' \)); do strings -n 8 "$f" 2>/dev/null | grep -q '^libasound.so' && echo "${f#$T}"; done | tr '\n' ' ')"
	echo "libatopology-Verwender: $(for f in $(find "$T" -type f \( -perm -u+x -o -name '*.so*' \)); do strings -n 8 "$f" 2>/dev/null | grep -q '^libatopology.so' && echo "${f#$T}"; done | grep -v libatopology.so.2 | tr '\n' ' ')"
done
