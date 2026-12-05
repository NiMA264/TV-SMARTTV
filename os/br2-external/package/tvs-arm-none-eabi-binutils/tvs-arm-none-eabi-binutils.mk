################################################################################
#
# tvs-arm-none-eabi-binutils: Assembler und Linker fuer arm-none-eabi (Cortex-M0-Firmware in TF-A rk3399),
# aus dem schon geprueften Quellarchiv binutils 2.44 (dieselbe Datei wie die Buildroot-Werkzeuge, Unterordner
# binutils im Downloadordner). Nur Bauwerkzeug, gelangt nicht ins Abbild. Ersetzt das Arm-Binaerpaket
# (host-arm-gnu-toolchain), das nicht freigegeben ist (Freigabe 2026-12-01, Variante B).
#
################################################################################

TVS_ARM_NONE_EABI_BINUTILS_VERSION = 2.44
TVS_ARM_NONE_EABI_BINUTILS_SOURCE = binutils-$(TVS_ARM_NONE_EABI_BINUTILS_VERSION).tar.xz
TVS_ARM_NONE_EABI_BINUTILS_SITE = $(BR2_GNU_MIRROR)/binutils
TVS_ARM_NONE_EABI_BINUTILS_DL_SUBDIR = binutils
TVS_ARM_NONE_EABI_BINUTILS_LICENSE = GPL-3.0+, libiberty LGPL-2.1+
TVS_ARM_NONE_EABI_BINUTILS_LICENSE_FILES = COPYING3 COPYING.LIB

# Eigener Bauordner ausserhalb der Quellen; ohne Dokumentation (kein makeinfo noetig), ohne gdb/sim.
define HOST_TVS_ARM_NONE_EABI_BINUTILS_CONFIGURE_CMDS
	mkdir -p $(@D)/bau
	cd $(@D)/bau && $(HOST_CONFIGURE_OPTS) $(@D)/configure \
		--prefix=$(HOST_DIR) \
		--target=arm-none-eabi \
		--disable-nls --disable-werror --disable-gdb --disable-gdbserver --disable-sim \
		--disable-gprofng --disable-libctf --disable-plugins --disable-shared \
		--without-zstd --without-debuginfod \
		--with-pkgversion="TV-SMARTTV arm-none-eabi" \
		MAKEINFO=true
endef

define HOST_TVS_ARM_NONE_EABI_BINUTILS_BUILD_CMDS
	$(HOST_MAKE_ENV) $(MAKE) -C $(@D)/bau MAKEINFO=true all-binutils all-gas all-ld
endef

define HOST_TVS_ARM_NONE_EABI_BINUTILS_INSTALL_CMDS
	$(HOST_MAKE_ENV) $(MAKE) -C $(@D)/bau MAKEINFO=true install-binutils install-gas install-ld
endef

$(eval $(host-generic-package))
