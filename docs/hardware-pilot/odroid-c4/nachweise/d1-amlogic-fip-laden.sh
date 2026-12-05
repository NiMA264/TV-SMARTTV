#!/bin/sh
# D1: Amlogic-Startbausteine fuer ODROID-C4 laden, NUR nach ausdruecklicher Freigabe ausfuehren.
# Quelle: https://github.com/LibreELEC/amlogic-boot-fip, fester Commit c592f26d9927719ec68096538dc19b1cf4d031c2
#         (2026-11-25; letzte Aenderung an odroid-c4/ war b107eea vom 2026-09-23: bl301.bin von Hardkernel 47fb8f9a0)
# Ziel: eigener, neuer Ordner auf E: (nicht im Projekt, nicht im Git, nicht im Release).
# Je Datei wird der Git-Blob-SHA-1 aus der GitHub-API (vorab erfasst) geprueft; Abweichung -> Abbruch, Ordner bleibt
# zur Ansicht liegen. Danach SHA-256-Liste. Nichts wird ausgefuehrt; aml_encrypt_g12a bleibt ohne Ausfuehrungsrecht.
#   sh d1-amlogic-fip-laden.sh
set -eu
C=c592f26d9927719ec68096538dc19b1cf4d031c2
Z=/mnt/e/DevTools/tvsmart-arbeit/fremd/amlogic-boot-fip-c592f26
[ ! -e "$Z" ] || { echo "Ziel existiert schon: $Z"; exit 2; }
mkdir -p "$Z/odroid-c4"
# Pfad  Groesse  Git-Blob-SHA-1 (GitHub-API, Stand 2026-11-30)
cat > "$Z/.soll" <<'EOF'
LICENSE 1274 028db6b7864f626dba80804dbadae4b368d6f978
README.md 2614 38925be5851fe3db73a24412bc64b03b1f1a2785
build-fip.sh 594 bc29b1d1fc6fc1c1864bd65edd5277786b087c52
g12a.inc 4812 e8ca61924629bce937c83a8f5cdbedcb55f9d746
odroid-c4/Makefile 20 51248805b045ec2b3358dcc168d18bd4493d9019
odroid-c4/blx_fix.sh 946 f70817b4cb8551fa657949001eab3de6e78ef69e
odroid-c4/acs.bin 1808 ee2c4553545f10ca0ad6ed2e818b4926d0d7b171
odroid-c4/bl2.bin 52992 e0ebc5423993b0a380cbf53aca88ded42dc8ffbd
odroid-c4/bl30.bin 40920 feed6e6a99217a4f6771fabb0d5c0b6ce17059ea
odroid-c4/bl301.bin 9553 61948e04ad9feb9e516b688f3657947f8136dd97
odroid-c4/bl31.img 176640 e3193fcd3895bca1df5d9569e2356264e734805b
odroid-c4/aml_ddr.fw 46248 1aa0bce88a96b5a4482adac685e2a989546026e2
odroid-c4/ddr3_1d.fw 49248 16586ffe5383000e8f043dfd35239b6ffdf493a5
odroid-c4/ddr4_1d.fw 49248 2a9db9830eee299bf0173aa7ec78a28d2b846d34
odroid-c4/ddr4_2d.fw 49248 f70d3a318ea6c7601135a9243088aa1fb9250bd7
odroid-c4/diag_lpddr4.fw 49248 f12fa27c60230e5c8976e610304c1e8ccea9150c
odroid-c4/lpddr3_1d.fw 49248 7177d0d690560658b54e325e6f3820ec78a7f35a
odroid-c4/lpddr4_1d.fw 49248 6c98b7ab084eaedb6795f365159f8ff7b1cdaa55
odroid-c4/lpddr4_2d.fw 49248 5f01b352bf0c9d7a733e9acfde11bf6dcd646c8b
odroid-c4/piei.fw 10088 94bff0891e2abaf188e3c94209954da94f95ead5
odroid-c4/aml_encrypt_g12a 1750647 4c8187ccc7b814590eacfb2137eabb242c13df83
EOF
summe=0
while read -r p g s; do
	curl -fsSL --proto '=https' --max-filesize 2000000 -o "$Z/$p" "https://raw.githubusercontent.com/LibreELEC/amlogic-boot-fip/$C/$p"
	ist_g=$(wc -c < "$Z/$p")
	ist_s=$({ printf 'blob %s\0' "$ist_g"; cat "$Z/$p"; } | sha1sum | cut -c1-40)
	[ "$ist_g" = "$g" ] && [ "$ist_s" = "$s" ] || { echo "ABWEICHUNG $p: $ist_g/$ist_s statt $g/$s"; exit 1; }
	chmod 0644 "$Z/$p"
	summe=$((summe + ist_g))
done < "$Z/.soll"
( cd "$Z" && find . -type f ! -name '.soll' ! -name SHA256SUMS | sort | xargs sha256sum > SHA256SUMS )
echo "geladen: $(wc -l < "$Z/.soll") Dateien, $summe Bytes, alle Git-Blob-Pruefsummen gleich"
echo "Ziel: $Z"
