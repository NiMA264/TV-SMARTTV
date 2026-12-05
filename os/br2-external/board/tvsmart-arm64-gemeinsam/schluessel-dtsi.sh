#!/bin/sh
# Erzeugt tvs-start-schluessel.dtsi (nur OEFFENTLICHER Pruefschluessel der Startkette, Testschluessel) aus dem
# U-Boot-Devicetree des C4-Baus (dort von mkimage -K eingetragen). Fuer CONFIG_DEVICE_TREE_INCLUDES (RockPro64).
set -eu
A=/opt/tvsmart/bau-0.9.1-c4
Z=/mnt/f/Projekte/TV-SMARTTV/os/br2-external/board/tvsmart-arm64-gemeinsam/tvs-start-schluessel.dtsi
{
	echo "// SPDX-License-Identifier: GPL-2.0+"
	printf '%s\n' '// ERZEUGT von E:/DevTools/tvsmart-arbeit/schluessel-dtsi.sh aus u-boot-tvs.dtb (Bau 0.9.1-c4).'
	echo "// Oeffentlicher TEST-Pruefschluessel der Startkette (RSA-3072, required = \"conf\"). Kein privater Teil,"
	echo "// kein produktiver Schluessel. Bei neuem Schluessel neu erzeugen; post-image.sh prueft die FIT-Signatur dagegen."
	echo "/ {"
	$A/host/bin/dtc -q -I dtb -O dts $A/images/u-boot-tvs.dtb | sed -n '/^\tsignature {/,/^\t};/p' | sed '/^$/d'
	echo "};"
} > "$Z"
grep -c 'key-tvs-start' "$Z"
grep -q 'required = "conf"' "$Z" && echo "required=conf ok"
! grep -q 'PRIVATE KEY\|BEGIN' "$Z" && echo "kein privater Teil"
