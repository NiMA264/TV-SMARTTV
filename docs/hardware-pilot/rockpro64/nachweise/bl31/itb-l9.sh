#!/bin/sh
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
A=/opt/tvsmart/bau-0.9.1-rp64-l9
D=$(ls $A/host/bin/dumpimage $A/build/uboot-*/tools/dumpimage 2>/dev/null | head -1)
$D -l $A/images/u-boot.itb | sed -n '60,400p' | grep -E 'Image|Size|Load|Description|Configuration|Firmware|Loadables|FDT'
$A/host/bin/aarch64-buildroot-linux-musl-readelf -lW $A/images/bl31.elf 2>/dev/null | grep -E 'LOAD|Type' || \
  ls $A/host/bin/*readelf
du -sh /opt/tvsmart/* 2>/dev/null
