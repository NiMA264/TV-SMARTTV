#!/bin/sh
for b in r1-x86-a r1-x86-bbbbb r1-arm-a r1-arm-bbbbb; do
 t=/opt/tvsmart/vollbau-0.9-r1/$b/target
 echo "$b aserver=$(ls $t/usr/bin/aserver 2>/dev/null | wc -l) libatopology=$(ls $t/usr/lib/libatopology* 2>/dev/null | wc -l) X32=$(grep -lE 'X{32,}' $t/usr/lib/*.so* $t/usr/bin/* 2>/dev/null | wc -l) version=$(grep -h TVS_VERSION $t/etc/tvs-version 2>/dev/null; cat $t/etc/tvs/version 2>/dev/null | head -1)"
done
df -B1 --output=used,avail / | tail -1