#!/bin/sh
grep -nE 'fix-rpath|POST_BUILD_SCRIPT|^target-finalize|^staging-finalize' /opt/tvsmart/buildroot-2026.02.3/Makefile
