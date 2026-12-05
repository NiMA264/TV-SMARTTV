################################################################################
#
# tvs-arm-none-eabi-gcc: C-Compiler fuer arm-none-eabi aus dem schon geprueften Quellarchiv gcc 14.3.0 (Unterordner
# gcc im Downloadordner), mit host-gmp, host-mpfr und host-mpc aus Buildroot. Nur der Compiler (all-gcc), ohne
# C-Bibliothek und ohne libgcc: Die Cortex-M0-Firmware von TF-A rk3399 wird mit -nostdlib gebaut und bindet nur
# eigene Quellen ein. Nur Bauwerkzeug, gelangt nicht ins Abbild. Ersetzt das Arm-Binaerpaket (Variante B).
#
################################################################################

TVS_ARM_NONE_EABI_GCC_VERSION = 14.3.0
TVS_ARM_NONE_EABI_GCC_SOURCE = gcc-$(TVS_ARM_NONE_EABI_GCC_VERSION).tar.xz
TVS_ARM_NONE_EABI_GCC_SITE = $(BR2_GNU_MIRROR)/gcc/gcc-$(TVS_ARM_NONE_EABI_GCC_VERSION)
TVS_ARM_NONE_EABI_GCC_DL_SUBDIR = gcc
TVS_ARM_NONE_EABI_GCC_LICENSE = GPL-3.0+, GCC-exception-3.1
TVS_ARM_NONE_EABI_GCC_LICENSE_FILES = COPYING3 COPYING.RUNTIME
HOST_TVS_ARM_NONE_EABI_GCC_DEPENDENCIES = host-tvs-arm-none-eabi-binutils host-gmp host-mpfr host-mpc

# Eigener Bauordner (GCC verlangt das). Feste Ausgangslage: ohne Plugins, LTO, NLS, ISL, zstd und ohne Mehrfach-
# bibliotheken; die M0-Firmware waehlt -mcpu=cortex-m0 -mthumb selbst.
define HOST_TVS_ARM_NONE_EABI_GCC_CONFIGURE_CMDS
	mkdir -p $(@D)/bau
	cd $(@D)/bau && $(HOST_CONFIGURE_OPTS) $(@D)/configure \
		--prefix=$(HOST_DIR) \
		--target=arm-none-eabi \
		--enable-languages=c \
		--without-headers --with-newlib \
		--with-gmp=$(HOST_DIR) --with-mpfr=$(HOST_DIR) --with-mpc=$(HOST_DIR) \
		--without-isl --without-zstd \
		--disable-nls --disable-shared --disable-threads --disable-multilib \
		--disable-lto --disable-plugin --disable-libssp --disable-libquadmath \
		--disable-libgomp --disable-libatomic --disable-decimal-float \
		--with-pkgversion="TV-SMARTTV arm-none-eabi" \
		MAKEINFO=true
endef

define HOST_TVS_ARM_NONE_EABI_GCC_BUILD_CMDS
	$(HOST_MAKE_ENV) $(MAKE) -C $(@D)/bau MAKEINFO=true all-gcc
endef

define HOST_TVS_ARM_NONE_EABI_GCC_INSTALL_CMDS
	$(HOST_MAKE_ENV) $(MAKE) -C $(@D)/bau MAKEINFO=true install-gcc
endef

$(eval $(host-generic-package))

# TF-A rk3399 sucht die M0-Werkzeuge ueber M0_CROSS_COMPILE (defconfig: ADDITIONAL_VARIABLES). Die Reihenfolge
# erzwingt diese Zeile: TF-A wird erst konfiguriert, wenn der Compiler installiert ist.
ifeq ($(BR2_PACKAGE_HOST_TVS_ARM_NONE_EABI_GCC)$(BR2_TARGET_ARM_TRUSTED_FIRMWARE),yy)
$(ARM_TRUSTED_FIRMWARE_TARGET_CONFIGURE): | host-tvs-arm-none-eabi-gcc
endif
