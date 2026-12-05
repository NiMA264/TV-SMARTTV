/* Anzeige ueber DRM/KMS mit Dumb-Buffern (ohne GPU-Beschleunigung).
 * LVGL waehlt dabei den bevorzugten Modus des Anschlusses (aus EDID). Das Profil nennt die
 * erwartete Aufloesung; eine Abweichung wird gemeldet, aber nicht erzwungen. */
#include <stdio.h>
#include <string.h>
#include "tvs_hal.h"

static lv_display_t *anzeige;

static int start(const tvs_profil_t *p)
{
    const char *geraet = tvs_profil_wert(p, "anzeige.geraet", "auto");
    char *gefunden = NULL;
    if(strcmp(geraet, "auto") == 0) {
        gefunden = lv_linux_drm_find_device_path();
        geraet = gefunden;
    }
    if(!geraet) {
        fprintf(stderr, "anzeige: kein DRM-Geraet gefunden\n");
        return -1;
    }
    anzeige = lv_linux_drm_create();
    if(!anzeige) {
        if(gefunden) lv_free(gefunden);
        return -1;
    }
    lv_result_t r = lv_linux_drm_set_file(anzeige, geraet, -1);
    if(gefunden) lv_free(gefunden);
    if(r != LV_RESULT_OK) {
        fprintf(stderr, "anzeige: DRM-Geraet nicht nutzbar\n");
        lv_display_delete(anzeige);
        anzeige = NULL;
        return -1;
    }
    int b = tvs_profil_zahl(p, "anzeige.breite", 0), h = tvs_profil_zahl(p, "anzeige.hoehe", 0);
    if(b && h && (b != lv_display_get_horizontal_resolution(anzeige) || h != lv_display_get_vertical_resolution(anzeige)))
        fprintf(stderr, "anzeige: erwartet %dx%d, Bildschirm meldet %dx%d\n", b, h,
                (int)lv_display_get_horizontal_resolution(anzeige), (int)lv_display_get_vertical_resolution(anzeige));
    return 0;
}

static lv_display_t *display(void) { return anzeige; }
static int breite(void) { return anzeige ? (int)lv_display_get_horizontal_resolution(anzeige) : 0; }
static int hoehe(void) { return anzeige ? (int)lv_display_get_vertical_resolution(anzeige) : 0; }

const tvs_anzeige_t tvs_anzeige_drm = { "drm", start, display, breite, hoehe };
