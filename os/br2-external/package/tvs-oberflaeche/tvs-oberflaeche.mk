################################################################################
#
# tvs-oberflaeche
#
################################################################################

TVS_OBERFLAECHE_VERSION = 0.8.0
TVS_OBERFLAECHE_SITE = $(BR2_EXTERNAL_TVSMART_PATH)/../oberflaeche
TVS_OBERFLAECHE_SITE_METHOD = local
TVS_OBERFLAECHE_LICENSE = Projektlizenz
TVS_OBERFLAECHE_DEPENDENCIES = lvgl libdrm alsa-lib ffmpeg libsodium

# Videoadapter gstreamer-v4l2request (V4L2-Request-API ueber GStreamer v4l2codecs), nur wenn das Abbild v4l2codecs
# enthaelt (bisher nur RockPro64). Alle anderen Profile bauen unveraendert ohne GStreamer.
ifeq ($(BR2_PACKAGE_GST1_PLUGINS_BAD_PLUGIN_V4L2CODECS),y)
TVS_OBERFLAECHE_DEPENDENCIES += gstreamer1 gst1-plugins-base gst1-plugins-bad
TVS_OBERFLAECHE_GST = TVS_GSTREAMER=1
endif

# Testmedien entstehen beim Bau aus einem Skript, ohne fremde Dateien. Python 3 verlangt Buildroot ohnehin auf dem Bauhost.
define TVS_OBERFLAECHE_BUILD_CMDS
	$(TARGET_MAKE_ENV) $(MAKE) -C $(@D) \
		CC="$(TARGET_CC)" \
		CFLAGS="$(TARGET_CFLAGS)" \
		LDFLAGS="$(TARGET_LDFLAGS)" \
		PKG_CONFIG="$(PKG_CONFIG_HOST_BINARY)" \
		LVGL_PATH="$(STAGING_DIR)/usr/src/lvgl" \
		VERSION="$(TVS_OBERFLAECHE_VERSION)" $(TVS_OBERFLAECHE_GST) alle
	python3 -I $(@D)/medien/erzeuge.py $(@D)/medien/aus
	sh $(@D)/medien/erzeuge-av.sh $(TARGET_DIR) $(@D)/medien/aus
	# DVB-Testanlage mit Bild, Ton und Untertiteln (Sender TVS Eins HD, TVS Zwei, TVS Radio Klassik, TVS Pay); bei
	# fremder Zielarchitektur aus dem x86-Bau desselben Stands (wie die Testmedien, TVS_MEDIEN_QUELLE)
	if [ -n "$${TVS_MEDIEN_QUELLE:-}" ]; then \
		mkdir -p $(@D)/medien/empfang && cp $${TVS_MEDIEN_QUELLE}/../empfang/* $(@D)/medien/empfang/; \
	else \
		sh $(@D)/medien/erzeuge-dvb-av.sh $(TARGET_DIR) $(@D)/medien/empfang-av && \
		python3 -I $(@D)/medien/erzeuge-dvb.py $(@D)/medien/empfang --av $(@D)/medien/empfang-av; \
	fi
endef

define TVS_OBERFLAECHE_INSTALL_TARGET_CMDS
	$(INSTALL) -D -m 0755 $(@D)/tvs-oberflaeche $(TARGET_DIR)/usr/bin/tvs-oberflaeche
	$(INSTALL) -D -m 0755 $(@D)/tvs-wache $(TARGET_DIR)/usr/sbin/tvs-wache
	$(INSTALL) -D -m 0755 $(@D)/tvs-signatur $(TARGET_DIR)/usr/bin/tvs-signatur
	$(INSTALL) -D -m 0755 $(@D)/tvs-vdec-pruefung $(TARGET_DIR)/usr/bin/tvs-vdec-pruefung
	$(INSTALL) -D -m 0755 $(@D)/tvs-cec $(TARGET_DIR)/usr/bin/tvs-cec
	$(INSTALL) -d $(TARGET_DIR)/usr/share/tvs/medien
	$(INSTALL) -m 0644 $(@D)/medien/aus/* $(TARGET_DIR)/usr/share/tvs/medien/
	# Simulierte Empfangsanlage (DVB-Testdaten); post-build.sh entfernt sie wieder, wenn das Profil des Abbilds
	# nicht empfang=simuliert nennt (Geraete mit echtem oder ohne Tuner bekommen keine Testdaten).
	$(INSTALL) -d $(TARGET_DIR)/usr/share/tvs/empfang
	$(INSTALL) -m 0644 $(@D)/medien/empfang/* $(TARGET_DIR)/usr/share/tvs/empfang/
endef

$(eval $(generic-package))
