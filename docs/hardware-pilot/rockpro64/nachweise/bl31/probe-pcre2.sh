#!/bin/bash
# Diagnose im fehlgeschlagenen Lauf-6-Ordner: nur pcre2 mit dem Arbeitsbaum (external.mk) neu bauen, offline,
# danach die installierten Dateien im Zielordner pruefen (vor fix-rpath, da nur das Paket installiert wird).
set -u
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
unset PERL_MM_OPT CDPATH
export http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 SOURCE_DATE_EPOCH=1795564800
A=/opt/tvsmart/bau-0.9.1-rp64-l6
E=/mnt/f/Projekte/TV-SMARTTV/os/br2-external
L=/mnt/e/DevTools/tvsmart-arbeit/rp64-fertig/probe-pcre2.log
make -C $A BR2_EXTERNAL=$E pcre2-dirclean pcre2 > $L 2>&1 || { echo FEHLER; tail -30 $L; exit 1; }
grep -c 'lt_cv_sys_lib_dlsearch_path_spec' $L
for f in usr/bin/pcre2grep usr/bin/pcre2test usr/lib/libpcre2-posix.so.3.0.7 usr/lib/libpcre2-8.so.0.15.0; do
  echo "$f: $($A/host/bin/aarch64-linux-readelf -d $A/target/$f 2>/dev/null | grep -E 'R(UN)?PATH' || echo 'kein RPATH')"
done
echo "== wer braucht libpcre2-posix (NEEDED im Zielsystem l7)"
for f in $(find /opt/tvsmart/bau-0.9.1-rp64-l7/target -type f \( -perm -u+x -o -name '*.so*' \)); do
  $A/host/bin/aarch64-linux-readelf -d "$f" 2>/dev/null | grep -q 'libpcre2-posix' && echo "$f"
done
echo ende
