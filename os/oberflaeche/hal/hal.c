/* Waehlt fuer jede Schnittstelle die Umsetzung, die das Profil verlangt. */
#include <stdio.h>
#include <string.h>
#include "tvs_hal.h"

unsigned long tvs_eingabe_zeitstempel_ms;
int tvs_eingriff_hat(const char *liste, const char *name);   /* app/protokoll.c */
int tvs_eingabe_fds[TVS_EINGABE_MAX_FDS];
int tvs_eingabe_fd_anzahl;

static const tvs_anzeige_t *const ANZEIGEN[] = { &tvs_anzeige_drm, NULL };
static const tvs_eingabe_t *const EINGABEN[] = { &tvs_eingabe_evdev, NULL };
static const tvs_audio_t *const AUDIOS[] = { &tvs_audio_alsa, NULL };
static const tvs_netz_t *const NETZE[] = { &tvs_netz_linux, NULL };
static const tvs_speicher_t *const SPEICHER[] = { &tvs_speicher_linux, NULL };
static const tvs_video_t *const VIDEOS[] = {
    &tvs_video_ffmpeg,
#ifdef TVS_GSTREAMER
    &tvs_video_gst_request,             /* nur in Abbildern mit GStreamer v4l2codecs */
#endif
    NULL
};
static const tvs_bootloader_t *const BOOTLOADER[] = { &tvs_bootloader_grub, &tvs_bootloader_uboot, &tvs_bootloader_direkt, NULL };
static const tvs_update_t *const UPDATES[] = { &tvs_update_ab, &tvs_update_ab_uboot, &tvs_update_keins, NULL };
static const tvs_bsp_t *const BSPS[] = { &tvs_bsp_linux, NULL };

static const char *const NAMEN[TVS_MODUL_ANZAHL] = {
    "anzeige", "eingabe", "audio", "netz", "speicher", "video", "bootloader", "update", "bsp", "empfang",
};
static const tvs_tuner_adapter_t *const TUNER[] = { &tvs_tuner_linuxdvb, &tvs_tuner_sim, NULL };

/* Empfangsteil: anders als die uebrigen Module mit Geraeteort statt Profil. "keins" ist eine gueltige Angabe
 * (Geraet ohne nutzbaren Tuner), kein Fehler. */
static void waehle_empfang(tvs_hal_t *hal, const tvs_profil_t *p)
{
    tvs_modulstatus_t *st = &hal->status[TVS_MODUL_EMPFANG];
    st->art = tvs_profil_wert(p, "empfang", "");
    st->bereit = 0;
    if(!*st->art) { snprintf(st->grund, sizeof(st->grund), "im Profil nicht festgelegt"); return; }
    if(!strcmp(st->art, "keins")) { snprintf(st->grund, sizeof(st->grund), "Geraet ohne nutzbaren Tuner"); return; }
    /* Testeingriff (nur Profile mit Testeingriffen, d. h. Emulator): Geraet ohne Tuner nachstellen */
    if(hal->bsp && tvs_eingriff_hat(hal->bsp->testeingriff(), "kein-tuner")) {
        snprintf(st->grund, sizeof(st->grund), "Geraet ohne nutzbaren Tuner (Testeingriff)");
        return;
    }
    const char *ort = tvs_profil_wert(p, "empfang.ort", "");
    for(int i = 0; TUNER[i]; i++) {
        if(strcmp(TUNER[i]->art, st->art)) continue;
        char grund[48];
        hal->tuner = *ort ? TUNER[i]->oeffne(ort, grund, sizeof(grund)) : NULL;
        if(!hal->tuner) {
            snprintf(st->grund, sizeof(st->grund), "%s", *ort ? grund : "empfang.ort fehlt");
            return;
        }
        hal->empfang = TUNER[i];
        st->bereit = 1;
        st->grund[0] = 0;
        return;
    }
    snprintf(st->grund, sizeof(st->grund), "Umsetzung '%s' nicht vorhanden", st->art);
}

/* Alle Schnittstellen beginnen mit art und start, daher genuegt eine Auswahlfunktion. */
typedef struct { const char *art; int (*start)(const tvs_profil_t *p); } kopf_t;

static const void *waehle(const void *const *liste, tvs_modulstatus_t *st, const tvs_profil_t *p)
{
    st->art = tvs_profil_wert(p, st->schnittstelle, "");
    st->bereit = 0;
    if(!*st->art) {
        snprintf(st->grund, sizeof(st->grund), "im Profil nicht festgelegt");
        return NULL;
    }
    for(int i = 0; liste[i]; i++) {
        const kopf_t *k = liste[i];
        if(strcmp(k->art, st->art) != 0) continue;
        if(k->start(p) != 0) {
            snprintf(st->grund, sizeof(st->grund), "Start fehlgeschlagen");
            return NULL;
        }
        st->bereit = 1;
        st->grund[0] = 0;
        return liste[i];
    }
    snprintf(st->grund, sizeof(st->grund), "Umsetzung '%s' nicht vorhanden", st->art);
    return NULL;
}

int tvs_hal_start(tvs_hal_t *hal, const tvs_profil_t *p)
{
    memset(hal, 0, sizeof(*hal));
    hal->profil = p;
    for(int i = 0; i < TVS_MODUL_ANZAHL; i++) hal->status[i].schnittstelle = NAMEN[i];
    /* Speicher zuerst, damit andere Module protokollieren koennen; Anzeige vor Video. */
    hal->speicher = waehle((const void *const *)SPEICHER, &hal->status[TVS_MODUL_SPEICHER], p);
    hal->bsp = waehle((const void *const *)BSPS, &hal->status[TVS_MODUL_BSP], p);
    hal->bootloader = waehle((const void *const *)BOOTLOADER, &hal->status[TVS_MODUL_BOOTLOADER], p);
    hal->anzeige = waehle((const void *const *)ANZEIGEN, &hal->status[TVS_MODUL_ANZEIGE], p);
    hal->eingabe = waehle((const void *const *)EINGABEN, &hal->status[TVS_MODUL_EINGABE], p);
    hal->audio = waehle((const void *const *)AUDIOS, &hal->status[TVS_MODUL_AUDIO], p);
    hal->netz = waehle((const void *const *)NETZE, &hal->status[TVS_MODUL_NETZ], p);
    hal->video = waehle((const void *const *)VIDEOS, &hal->status[TVS_MODUL_VIDEO], p);
    hal->update = waehle((const void *const *)UPDATES, &hal->status[TVS_MODUL_UPDATE], p);
    waehle_empfang(hal, p);
    /* Ohne Anzeige und Eingabe ist kein TV-Betrieb moeglich. Ohne Tuner schon (Medien, Netz). */
    return (hal->anzeige && hal->eingabe) ? 0 : -1;
}
