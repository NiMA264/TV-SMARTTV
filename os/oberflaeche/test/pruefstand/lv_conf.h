/* Pruefstand der Oberflaeche auf dem Bauhost: dieselbe LVGL-Konfiguration wie im Abbild, nur ohne DRM und FFmpeg
 * (Anzeige ist ein Speicherbild) und mit Schriften aus dem gebauten Zielsystem (Praefix TVS_ZIEL). */
#ifndef TVS_PRUEFSTAND_LV_CONF_H
#define TVS_PRUEFSTAND_LV_CONF_H
#include "../../lv_conf.h"
#undef LV_USE_LINUX_DRM
#define LV_USE_LINUX_DRM 0
#undef LV_USE_FFMPEG
#define LV_USE_FFMPEG 0
#undef LV_FS_POSIX_PATH
#define TVS_TEXT_(x) #x
#define TVS_TEXT(x) TVS_TEXT_(x)
#define LV_FS_POSIX_PATH TVS_TEXT(TVS_ZIEL)       /* -DTVS_ZIEL=/pfad ohne Anfuehrungszeichen */
#endif
