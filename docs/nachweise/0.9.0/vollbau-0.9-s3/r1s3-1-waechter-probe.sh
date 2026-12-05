#!/bin/sh
# Nur lesend: Waechterausdruck aus post-build.sh gegen die vorhandenen Zielsysteme. Erwartet: genau aserver und
# libatopology. Ohne diese beiden darf nichts uebrig bleiben (sonst greift die Korrektur zu kurz).
for d in s3-x86-a4 s3-arm-a3; do
	T=/opt/tvsmart/vollbau-0.9-s3/$d/target
	echo "$d Treffer:"; grep -rlaE 'X{32,}' "$T" | sed "s#^$T#  #"
	echo "$d ohne aserver/libatopology: $(grep -rlaE 'X{32,}' "$T" | grep -vE '/usr/bin/aserver$|/usr/lib/libatopology\.so' | wc -l)"
	echo "$d Verwender von libatopology/aserver im Zielsystem: $(grep -rlaE 'libatopology\.so|/usr/bin/aserver' "$T" | grep -vE '/usr/lib/libatopology\.so' | wc -l)"
done
sh -n /mnt/f/Projekte/TV-SMARTTV/os/br2-external/board/tvsmart-qemu/post-build.sh && echo "x86 post-build Syntax ok"
sh -n /mnt/f/Projekte/TV-SMARTTV/os/br2-external/board/tvsmart-qemu-aarch64/post-build.sh && echo "arm post-build Syntax ok"
sh -n /mnt/f/Projekte/TV-SMARTTV/os/bauhost/vergleiche.sh && echo "vergleiche Syntax ok"
