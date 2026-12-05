include $(sort $(wildcard $(BR2_EXTERNAL_TVSMART_PATH)/package/*/*.mk))

# Startkette qemu-aarch64: feste Umgebung (Startskript) des TV-Systems in die U-Boot-Quellen legen.
# Ausgewaehlt wird sie mit CONFIG_ENV_SOURCE_FILE="tvsmart" (board/tvsmart-qemu-aarch64/uboot.fragment).
define TVS_UBOOT_UMGEBUNG
	$(INSTALL) -m 0644 -D $(BR2_EXTERNAL_TVSMART_PATH)/board/tvsmart-qemu-aarch64/tvsmart.env \
		$(@D)/board/emulation/qemu-arm/tvsmart.env
endef
UBOOT_POST_PATCH_HOOKS += TVS_UBOOT_UMGEBUNG

# ODROID-C4 (ab 0.9.1): abgeleitete Umgebung (werkzeuge/c4-ableiten.mjs) in das Boardverzeichnis von U-Boot
# (odroid-c4_defconfig nutzt board/amlogic/odroid-n2). Nur fuer diesen Bau, das Emulatorprofil bleibt unberuehrt.
ifeq ($(call qstrip,$(BR2_TARGET_UBOOT_BOARD_DEFCONFIG)),odroid-c4)
define TVS_UBOOT_UMGEBUNG_C4
	$(INSTALL) -m 0644 -D $(BR2_EXTERNAL_TVSMART_PATH)/board/tvsmart-odroid-c4/tvsmart.env \
		$(@D)/board/amlogic/odroid-n2/tvsmart.env
endef
UBOOT_POST_PATCH_HOOKS += TVS_UBOOT_UMGEBUNG_C4
endif

# RockPro64 (ab 0.9.1-M2): abgeleitete Umgebung ins Boardverzeichnis (board/pine64/rockpro64_rk3399) und der
# oeffentliche Pruefschluessel als .dtsi neben die Devicetrees (CONFIG_DEVICE_TREE_INCLUDES, -I arch/arm/dts).
ifeq ($(call qstrip,$(BR2_TARGET_UBOOT_BOARD_DEFCONFIG)),rockpro64-rk3399)
define TVS_UBOOT_UMGEBUNG_RP64
	$(INSTALL) -m 0644 -D $(BR2_EXTERNAL_TVSMART_PATH)/board/tvsmart-rockpro64/tvsmart.env \
		$(@D)/board/pine64/rockpro64_rk3399/tvsmart.env
	$(INSTALL) -m 0644 -D $(BR2_EXTERNAL_TVSMART_PATH)/board/tvsmart-arm64-gemeinsam/tvs-start-schluessel.dtsi \
		$(@D)/arch/arm/dts/tvs-start-schluessel.dtsi
endef
UBOOT_POST_PATCH_HOOKS += TVS_UBOOT_UMGEBUNG_RP64
endif

# Reproduzierbarkeit (R1, Befund 0.8.0): ffmpeg baut seine Konfigurationszeile (av*_configuration, "ffmpeg -version")
# mit absoluten Pfaden des Bauordners in Programm und Bibliotheken ein. Den Bauordner dort durch einen festen Namen
# ersetzen; die Uebersetzung selbst bleibt unveraendert.
define TVS_FFMPEG_PFADFREI
	$(SED) '/^#define FFMPEG_CONFIGURATION /s|$(HOST_DIR)|/HOST|g' $(@D)/config.h
	! grep -q '$(HOST_DIR)' $(@D)/config.h
endef
FFMPEG_POST_CONFIGURE_HOOKS += TVS_FFMPEG_PFADFREI

# Reproduzierbarkeit (RockPro64 Lauf 6, 2026-12-01): eudev (libtool) band die Programme mit einem RPATH auf
# $(STAGING_DIR)/usr/lib, den fix-rpath mit 'X' in Pfadlaenge ueberschreibt; das Abbild hinge von der Laenge des
# Bauordnerpfads ab (Waechter in post-build.sh). Gilt der Staging-Bibliotheksordner fuer libtool als Systempfad,
# entsteht kein solcher RPATH. Die Uebersetzung selbst bleibt gleich.
ifeq ($(BR2_ROOTFS_DEVICE_CREATION_DYNAMIC_EUDEV),y)
EUDEV_CONF_ENV += lt_cv_sys_lib_dlsearch_path_spec="/lib /usr/lib $(STAGING_DIR)/lib $(STAGING_DIR)/usr/lib"
endif

# ARM64: RPATHs im Zielsystem vor fix-rpath erfassen (relativ/absolut), damit der Waechter in post-build.sh nur
# X-Folgen aus entfernten $ORIGIN-Eintraegen duldet (Meson-Pakete); Pfade in den Bauordner bleiben verboten.
ifeq ($(BR2_aarch64),y)
define TVS_RPATH_ERFASSEN
	sh $(BR2_EXTERNAL_TVSMART_PATH)/board/tvsmart-arm64-gemeinsam/rpath-erfassen.sh $(TARGET_DIR) $(TARGET_READELF) \
		$(BUILD_DIR)/tvs-rpath
endef
TARGET_FINALIZE_HOOKS += TVS_RPATH_ERFASSEN
endif
