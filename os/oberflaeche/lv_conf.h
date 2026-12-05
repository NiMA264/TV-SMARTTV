/* LVGL-Konfiguration der TV-Oberflaeche. Nicht genannte Optionen behalten die LVGL-Vorgaben. */
#ifndef LV_CONF_H
#define LV_CONF_H

#define LV_COLOR_DEPTH 32
#define LV_USE_STDLIB_MALLOC LV_STDLIB_CLIB
#define LV_USE_STDLIB_STRING LV_STDLIB_CLIB
#define LV_USE_STDLIB_SPRINTF LV_STDLIB_CLIB
#define LV_USE_OS LV_OS_NONE
#define LV_DEF_REFR_PERIOD 33

#define LV_USE_LOG 1
#define LV_LOG_LEVEL LV_LOG_LEVEL_WARN
#define LV_LOG_PRINTF 0

/* Anzeige: DRM/KMS mit Dumb-Buffern */
#define LV_USE_LINUX_DRM 1
#define LV_LINUX_DRM_AUTO_BACKEND 0
#define LV_LINUX_DRM_BACKEND LV_LINUX_DRM_BACKEND_FBDEV

/* Dateien ueber POSIX, Laufwerksbuchstabe A: */
#define LV_USE_FS_POSIX 1
#define LV_FS_POSIX_LETTER 'A'
#define LV_FS_POSIX_PATH ""
#define LV_FS_POSIX_CACHE_SIZE 0

/* Schrift: TrueType (DejaVu Sans) zur Laufzeit, deckt Umlaute und weitere europaeische Sprachen ab */
#define LV_USE_TINY_TTF 1
#define LV_TINY_TTF_FILE_SUPPORT 1
#define LV_TINY_TTF_CACHE_GLYPH_CNT 256

/* Bild und Video ueber FFmpeg (ersetzt die uebrigen Bilddekoder) */
#define LV_USE_FFMPEG 1
#define LV_FFMPEG_DUMP_FORMAT 0
#define LV_FFMPEG_PLAYER_USE_LV_FS 0

/* Probezeichnungen fuer die Faehigkeitspruefung der Darstellungsstufen */
#define LV_USE_SNAPSHOT 1

#define LV_FONT_MONTSERRAT_14 1
#define LV_BUILD_EXAMPLES 0
#define LV_USE_DEMO_WIDGETS 0

#endif
