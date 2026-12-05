#!/bin/sh
# Nur lesend: Inventar der Bereinigungskandidaten 2026-12-01 (Verfahren wie docs/nachweise/0.9.0/speicher)
K="vollbau-0.9-r1 vollbau-0.9-s3/s3-x86-a4 laeufe quelle-0.9.0-fc7f0fc quelle-0.9.0-9c8aa56 quelle-0.9.0-d932f58 quelle-0.9.0-fd806d0 quelle-0.9.0-459ef7c quelle-0.9.1-909956f quelle-0.9.1-1761d50 quelle-0.9.1-6988619 quelle-0.9.1-a2c17e0 quelle-0.9.1-a835db5 quelle-0.9.1-698507a quelle-0.9.1-306dc1b quelle-0.9.1-75c839e"
cd /opt/tvsmart || exit 1
echo "== Kandidaten: belegt (du -sk), scheinbar, Dateien, Ordner, Symlinks, Mehrfachlinks"
for k in $K; do
	printf '%s\tbelegt_kib=%s\tscheinbar=%s\tdateien=%s\tordner=%s\tsymlinks=%s\tmehrfachlinks=%s\n' "$k" \
		"$(du -sk "$k" | cut -f1)" "$(du -sb "$k" | cut -f1)" "$(find "$k" -xdev -type f | wc -l)" \
		"$(find "$k" -xdev -type d | wc -l)" "$(find "$k" -xdev -type l | wc -l)" "$(find "$k" -xdev -type f -links +1 | wc -l)"
done
echo "== absolute Symlinks aus Kandidaten nach aussen"
for k in $K; do find "$k" -xdev -type l -lname '/*' -printf "$k %p -> %l\n" 2>/dev/null | head -5; done
echo "== Symlinks aus aktiven Ordnern auf Kandidaten"
for a in bau bau-aarch64 bau-0.9-aarch64 bau-0.9.1-c4 bau-0.9.1-rp64 dl buildroot-2026.02.3 quelle-0.9.1-d59aef4 quelle-0.9.1-25da618 s4-proto; do
	find "$a" -xdev -type l -printf '%l\n' 2>/dev/null | grep -E 'vollbau-0\.9-r1|s3-x86-a4|/laeufe|quelle-0\.9\.0-|quelle-0\.9\.1-(909956f|1761d50|6988619|a2c17e0|a835db5|698507a|306dc1b|75c839e)' | sed "s|^|$a: |" | head -3
done
echo "== BR2_EXTERNAL der aktiven Bauordner"
for a in bau bau-aarch64 bau-0.9-aarch64 bau-0.9.1-c4 bau-0.9.1-rp64; do printf '%s: %s\n' "$a" "$(grep -o 'BR2_EXTERNAL_TVSMART_PATH=[^ ]*\|quelle-[0-9.]*-[0-9a-f]*' $a/.br2-external.mk 2>/dev/null | head -1)"; done
echo "== Prozesse mit cwd/Dateien unter den Kandidaten"
for p in /proc/[0-9]*; do l=$(readlink $p/cwd 2>/dev/null); case "$l" in /opt/tvsmart/vollbau-0.9-r1*|/opt/tvsmart/laeufe*|/opt/tvsmart/quelle-*|/opt/tvsmart/vollbau-0.9-s3*) echo "$p $l";; esac; done
echo "keine weiteren"
echo "== Platz"; df -B1 / | tail -1
