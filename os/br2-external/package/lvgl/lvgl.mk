################################################################################
#
# lvgl: nur Quellen. Jedes Programm uebersetzt LVGL mit seiner eigenen lv_conf.h.
#
################################################################################

LVGL_VERSION = 9.6.0
LVGL_SITE = $(call github,lvgl,lvgl,v$(LVGL_VERSION))
LVGL_LICENSE = MIT
LVGL_LICENSE_FILES = LICENCE.txt
LVGL_INSTALL_STAGING = YES
LVGL_INSTALL_TARGET = NO

define LVGL_INSTALL_STAGING_CMDS
	rm -rf $(STAGING_DIR)/usr/src/lvgl
	mkdir -p $(STAGING_DIR)/usr/src/lvgl
	cp -a $(@D)/src $(@D)/include $(@D)/lvgl.h $(@D)/lv_version.h $(@D)/LICENCE.txt \
		$(STAGING_DIR)/usr/src/lvgl/
endef

$(eval $(generic-package))
