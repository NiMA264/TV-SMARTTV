#!/bin/bash
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
for A in /opt/tvsmart/bau-0.9.1-rp64-l7 /opt/tvsmart/bau-0.9.1-rp64-l8-pfadlaenge; do
echo "==== $A"
ls -la $A/build/tvs-rpath.* 2>&1
wc -l $A/build/tvs-rpath.* 2>&1
grep -E 'usr/bin/gio |libgstapp|pcre2test' $A/build/tvs-rpath.relativ | head
echo "== X-Laengen gio, pcre2test"
grep -aoE 'X{32,}' $A/target/usr/bin/gio | awk '{print length($0)}' | sort -u
grep -aoE 'X{32,}' $A/target/usr/bin/pcre2test | awk '{print length($0)}' | sort -u
echo "== readelf Zielsystem gio"
$A/host/bin/aarch64-linux-readelf -d $A/target/usr/bin/gio | grep -iE 'rpath|runpath'
done
echo "== Hook in bau.log"
grep -c 'rpath-erfassen' /mnt/e/DevTools/tvsmart-arbeit/bau-rp64-l7/bau.log
grep -n 'rpath-erfassen' /mnt/e/DevTools/tvsmart-arbeit/bau-rp64-l7/bau.log | head -3
grep -n 'fix-rpath\|Finalizing target' /mnt/e/DevTools/tvsmart-arbeit/bau-rp64-l7/bau.log | head
