#!/bin/bash
O=/opt/tvsmart/probe-m0
D=$O/build/arm-trusted-firmware-v2.14/build/rk3399/release
ls $O/host/bin | grep -E 'aarch64.*-nm$'
echo "hdcp-Bytes in bl31.elf: $(grep -c -i -a hdcp $O/images/bl31.elf)"
python3 -I - $O/images/bl31.elf $D/m0/rk3399m0.bin $D/m0/rk3399m0pmu.bin <<'EOF'
import sys
e = open(sys.argv[1], 'rb').read()
for p in sys.argv[2:]:
    b = open(p, 'rb').read()
    print(p.rsplit('/', 1)[1], 'in bl31.elf:', 'ja' if e.find(b) >= 0 else 'NEIN')
EOF
grep -c 'arm-none-eabi-gcc' /mnt/e/DevTools/tvsmart-arbeit/rp64-fertig/probe-m0/tfa.log
grep -m3 'arm-none-eabi-gcc' /mnt/e/DevTools/tvsmart-arbeit/rp64-fertig/probe-m0/tfa.log | cut -c1-220
grep -E 'warning|Warn' /mnt/e/DevTools/tvsmart-arbeit/rp64-fertig/probe-m0/tfa.log | head -5
