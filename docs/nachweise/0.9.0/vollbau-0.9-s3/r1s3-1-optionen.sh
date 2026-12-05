#!/bin/sh
BR=/opt/tvsmart/buildroot-2026.02.3
Q=/opt/tvsmart/quelle-0.9.0-fd806d0
echo "--- fix-rpath: Aufrufe von patchelf"
grep -n 'patchelf' $BR/support/scripts/fix-rpath
echo "--- patchelf: X beim Kuerzen"
P=$(ls -d /opt/tvsmart/vollbau-0.9-s3/s3-x86-a4/build/host-patchelf-* | head -n1); echo "$P"
grep -n "'X'" $P/src/patchelf.cc | head
echo "--- alsa-lib Optionen (Config.in)"
grep -nE '^config|select|depends' $BR/package/alsa-lib/Config.in | grep -iE 'ASERVER|TOPOLOGY|config' | head -n 40
grep -nE 'ASERVER|TOPOLOGY|aserver|topology' $BR/package/alsa-lib/alsa-lib.mk
echo "--- wer waehlt sie aus"
grep -rln 'BR2_PACKAGE_ALSA_LIB_ASERVER\|BR2_PACKAGE_ALSA_LIB_TOPOLOGY' $BR/package | head
echo "--- defconfigs (Quelle) und .config der Bauten"
grep -n 'ALSA' $Q/os/br2-external/configs/*_defconfig
for d in s3-x86-a4 s3-arm-a3; do echo "$d:"; grep -E 'ALSA' /opt/tvsmart/vollbau-0.9-s3/$d/.config | grep -v '^#' ; done
echo "--- Verwendung im Projekt (Zielsystem)"
grep -rlE 'aserver|atopology' $Q/os $Q/src 2>/dev/null | head
for d in s3-x86-a4 s3-arm-a3; do
	echo "$d Abhaengige von libatopology:"
	for f in $(find /opt/tvsmart/vollbau-0.9-s3/$d/target -type f \( -perm -u+x -o -name '*.so*' \)); do
		strings -n 6 "$f" 2>/dev/null | grep -q '^libatopology.so' && echo "  ${f#/opt/tvsmart/vollbau-0.9-s3/$d/target}"
	done
done
