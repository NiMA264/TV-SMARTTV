# Baut tvs-oberflaeche samt LVGL. Aufruf durch Buildroot (tvs-oberflaeche.mk).
CC ?= cc
PKG_CONFIG ?= pkg-config
LVGL_PATH ?= /usr/src/lvgl
VERSION ?= 0.0.0

# app/fernsehen.c bindet ansichten.c ein (gemeinsame Bausteine), daher nicht einzeln uebersetzen.
# empfang/: Empfangsschicht DVB-S/S2, DVB-C, DVB-T/T2 (ohne LVGL, eigene Einheitstests in test/empfang_test.sh).
APP_SRC := $(filter-out app/fernsehen.c,$(wildcard app/*.c)) $(wildcard hal/*.c) $(wildcard empfang/*.c)
LVGL_SRC := $(shell find $(LVGL_PATH)/src -type f -name '*.c' | sort)

# Videoadapter gstreamer-v4l2request (hal/vdec_gst.c) nur mit TVS_GSTREAMER=1, also nur in Abbildern mit GStreamer
# v4l2codecs (Buildroot setzt das in tvs-oberflaeche.mk). Ohne bleibt das Programm wie bisher.
ifeq ($(TVS_GSTREAMER),1)
GST_PKGS := gstreamer-1.0 gstreamer-app-1.0 gstreamer-video-1.0
GST_DEF := -DTVS_GSTREAMER
else
APP_SRC := $(filter-out hal/vdec_gst.c,$(APP_SRC))
endif

OBJ := $(patsubst %.c,bau/app/%.o,$(APP_SRC)) $(patsubst $(LVGL_PATH)/%.c,bau/lvgl/%.o,$(LVGL_SRC))

PKGS := libdrm alsa libavformat libavcodec libavutil libswscale libswresample $(GST_PKGS)
CPPFLAGS += -I. -I$(LVGL_PATH) -DLV_CONF_INCLUDE_SIMPLE -DTVS_VERSION=\"$(VERSION)\" $(GST_DEF) \
	$(shell $(PKG_CONFIG) --cflags $(PKGS))
APP_WARN := -Wall -Wextra -Wno-unused-parameter
LDLIBS += $(shell $(PKG_CONFIG) --libs $(PKGS)) -lpthread -lm

alle: tvs-oberflaeche tvs-wache tvs-signatur tvs-vdec-pruefung tvs-cec

tvs-oberflaeche: $(OBJ)
	$(CC) $(LDFLAGS) -o $@ $^ $(LDLIBS)

# Dienste ohne LVGL: Watchdog und Signaturpruefung (libsodium)
tvs-wache: dienste/wache.c
	$(CC) $(CFLAGS) $(APP_WARN) $(LDFLAGS) -o $@ $<

tvs-signatur: dienste/signatur.c
	$(CC) $(CFLAGS) $(APP_WARN) $(shell $(PKG_CONFIG) --cflags libsodium) $(LDFLAGS) -o $@ $< $(shell $(PKG_CONFIG) --libs libsodium)

# Nachweis eines Hardware-Videodekoders ueber V4L2 M2M (herstellerneutral, nur lesend)
tvs-vdec-pruefung: dienste/vdec-pruefung.c
	$(CC) $(CFLAGS) $(APP_WARN) $(shell $(PKG_CONFIG) --cflags libavformat libavcodec libavutil) $(LDFLAGS) -o $@ $< \
		$(shell $(PKG_CONFIG) --libs libavformat libavcodec libavutil) -lm

# HDMI-CEC als Wiedergabegeraet einrichten (Linux CEC-API, herstellerneutral)
tvs-cec: dienste/cec-einrichtung.c
	$(CC) $(CFLAGS) $(APP_WARN) $(LDFLAGS) -o $@ $<

bau/app/%.o: %.c lv_conf.h app/app.h hal/tvs_hal.h hal/vdec_gst.h empfang/tvs_empfang.h app/fernsehen.c
	@mkdir -p $(dir $@)
	$(CC) $(CPPFLAGS) $(CFLAGS) $(APP_WARN) -c -o $@ $<

bau/lvgl/%.o: $(LVGL_PATH)/%.c lv_conf.h
	@mkdir -p $(dir $@)
	$(CC) $(CPPFLAGS) $(CFLAGS) -c -o $@ $<

clean:
	rm -rf bau tvs-oberflaeche tvs-wache tvs-signatur tvs-vdec-pruefung tvs-cec

.PHONY: alle clean
