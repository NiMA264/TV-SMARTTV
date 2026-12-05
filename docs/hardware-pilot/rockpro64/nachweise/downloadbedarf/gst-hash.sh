#!/bin/sh
cd /opt/tvsmart/buildroot-2026.02.3/package
grep -rh -e 'gstreamer-1.24.13.tar.xz' -e 'gst-plugins-base-1.24.13.tar.xz' -e 'gst-plugins-bad-1.24.13.tar.xz' --include='*.hash' . | grep '^sha256'
echo "== host-mkpasswd im bisherigen RockPro64-Bau?"
ls -d /opt/tvsmart/bau-0.9.1-rp64/build/host-mkpasswd* 2>/dev/null || echo "nein"
grep -E '^BR2_TARGET_GENERIC_ROOT_PASSWD|^BR2_PACKAGE_HOST_MKPASSWD' /opt/tvsmart/bau-0.9.1-rp64/.config /mnt/e/DevTools/tvsmart-arbeit/rp64-fertig/info/.config
