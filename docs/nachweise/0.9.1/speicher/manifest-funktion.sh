# Manifest-Funktion (identisch zu archivieren.sh): manifest VERZ ZIELPRAEFIX
manifest() {
  ( cd "$1" && find . -xdev -printf '%p\t%y\t%m\t%U\t%G\t%s\t%T@\t%l\n' ) \
    | awk -F'\t' 'BEGIN{OFS="\t"} $2=="d"{$6="-"} {print}' | LC_ALL=C sort > "$2.meta"
  ( cd "$1" && find . -xdev -type f -links +1 -printf '%i\t%p\n' ) \
    | LC_ALL=C sort | awk -F'\t' '{g[$1]=g[$1] " " $2} END{for(k in g) print g[k]}' \
    | while read -r l; do echo $l | tr ' ' '\n' | LC_ALL=C sort | tr '\n' ' '; echo; done \
    | awk 'NF>1' | LC_ALL=C sort > "$2.gruppen"
  ( cd "$1" && find . -xdev -type f -print0 | xargs -0 -r -P8 -n 4000 sha256sum ) | LC_ALL=C sort -k2 > "$2.sha256"
}
