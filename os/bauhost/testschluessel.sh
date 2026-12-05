#!/bin/sh
# Legt die Ed25519-TESTSCHLUESSEL fuer Aktualisierungspakete an (nur fuer Emulatorpruefungen).
#   sh testschluessel.sh            legt fehlende Schluessel an und gibt die oeffentlichen Schluessel aus
# Ablage nur in der Bau-Distribution (/opt/tvsmart/schluessel, Rechte 0600, nicht im Projekt, nicht in Git):
#   test-update.key   zugelassener Testschluessel; sein oeffentlicher Teil steht im Abbild (/etc/tvs/update-schluessel)
#   fremd.key         nicht zugelassener Schluessel, um nicht autorisierte Pakete zu pruefen
# Kein produktiver Schluessel. Ein produktiver Schluessel braucht eine eigene Freigabe und eine eigene Ablage.
# Kryptografie: OpenSSL (genpkey, Ed25519); Pruefung im Geraet mit libsodium.
set -eu
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
ORT=/opt/tvsmart/schluessel
umask 077
mkdir -p "$ORT"
chmod 0700 "$ORT"
for name in test-update fremd; do
	if [ ! -f "$ORT/$name.key" ]; then
		openssl genpkey -algorithm ed25519 -out "$ORT/$name.key"
		echo "angelegt $ORT/$name.key"
	fi
	chmod 0600 "$ORT/$name.key"
	pub=$(openssl pkey -in "$ORT/$name.key" -pubout -outform DER | tail -c 32 | od -An -tx1 | tr -d ' \n')
	kennung=$(openssl pkey -in "$ORT/$name.key" -pubout -outform DER | tail -c 32 | sha256sum | cut -c1-16)
	echo "$name schluessel=$pub kennung=$kennung"
done
# Startkette ARM64 (U-Boot, FIT-Signatur RSA-3072 mit SHA-256): TESTSCHLUESSEL fuer den Kernel der Systempartition.
#   start/tvs-start.key|.crt         zugelassen; der oeffentliche Teil steht im Devicetree der Firmware (U-Boot)
#   start-fremd/tvs-start.key|.crt   gleicher Name, anderer Schluessel: Kernel eines Unbefugten
for d in start start-fremd; do
	mkdir -p "$ORT/$d"
	if [ ! -f "$ORT/$d/tvs-start.key" ]; then
		openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out "$ORT/$d/tvs-start.key"
		openssl req -batch -new -x509 -days 3650 -key "$ORT/$d/tvs-start.key" -subj "/CN=TV-SMARTTV TESTSCHLUESSEL $d" \
			-out "$ORT/$d/tvs-start.crt"
		echo "angelegt $ORT/$d/tvs-start.key"
	fi
	chmod 0600 "$ORT/$d/tvs-start.key"
	echo "$d sha256(oeffentlich)=$(openssl pkey -in "$ORT/$d/tvs-start.key" -pubout -outform DER | sha256sum | cut -d' ' -f1)"
done
