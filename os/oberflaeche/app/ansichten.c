/* Ansichten der TV-Oberflaeche. Bedienung nur ueber die Funktionen der Fernbedienung (tvs_taste_t). */
#define _GNU_SOURCE                     /* pthread_setname_np */
#include <dirent.h>
#include <pthread.h>
#include <time.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/utsname.h>
#include <unistd.h>
#include "app.h"
#include "installer_logik.h"
/* Bildcache leeren, wenn sich der Inhalt eines Videobildes aendert (nicht im oeffentlichen Kopf). */
#include "src/misc/cache/instance/lv_image_cache.h"

#define KOMPAT_DATEI "/usr/share/tvs/kompatibilitaet.tsv"

#define MAX_ELEMENTE 24
#define SCHRIFTDATEI "A:/usr/share/fonts/dejavu/DejaVuSans.ttf"
#define MEDIEN "/usr/share/tvs/medien/"
#define GRENZE_MS 100                   /* p95 Taste bis Bild, wie in den Abnahmen */
#define PROBEN 20

typedef struct ansicht {
    const char *name;
    const char *titel;                  /* Textschluessel */
    void (*baue)(lv_obj_t *inhalt);
    void (*ok)(int i);
    void (*wert)(int i, int richtung);  /* links/rechts in Listen */
    void (*zurueck)(void);
    void (*takt)(void);
    void (*verlassen)(void);
    int spalten;                        /* 0 = keine waehlbaren Elemente */
    int (*taste)(tvs_taste_t t);        /* eigene Tastenbehandlung zuerst, 1 = erledigt */
} ansicht_t;

static tvs_hal_t *hal;
static tvs_einstellungen_t *einst;
static lv_font_t *schrift, *titelschrift;
static lv_style_t st_bildschirm, st_kachel, st_fokus, st_titel, st_hinweis, st_zeile, st_kugel;
static const ansicht_t *aktuell;
static lv_obj_t *bildschirm, *hinweis;
static lv_obj_t *elemente[MAX_ELEMENTE];
static int anzahl, fokus;
static lv_obj_t *rollbereich;
static char meldung[160];
static unsigned long letzte_messung, letzter_takt;

static const ansicht_t A_START, A_MEDIEN, A_BILD, A_TON, A_THEK, A_SPIELER, A_NETZ, A_EINST, A_SYSTEM, A_FRAGE,
    A_WIEDER, A_UPDATE, A_TV, A_SENDER, A_PROGRAMM, A_APPS, A_EINRICHTUNG,
    A_INSTALLER, A_INST_ERKENNEN, A_INST_KOMPAT, A_INST_PROFIL;
static int spieler_von_tv;              /* Spieler zeigt einen Sender (fernsehen.c): Zurueck fuehrt zum Sender */
static int tv_modus, tv_seite;          /* fernsehen.c */
static void tv_start(void);
static void tv_fernsehen(void);
static void tv_programm_wechsel(int richtung);
static int einrichtung_offen(void);
static void wechsle(const ansicht_t *a, int neuer_fokus);
static int wiederherstellung(void) { return hal->bootloader && !strcmp(hal->bootloader->modus(), "wiederherstellung"); }
/* Dritter Boot-Modus: Das Installationsmedium setzt in /etc/tvs/profil.conf start=installer. */
static int installer_modus(void) { return hal && hal->profil && !strcmp(tvs_profil_wert(hal->profil, "start", ""), "installer"); }
static const ansicht_t *startansicht(void) {
    return installer_modus() ? &A_INSTALLER
         : wiederherstellung() ? &A_WIEDER
         : einrichtung_offen() ? &A_EINRICHTUNG : &A_START;
}
static void speichere(const char *schluessel, const char *wert);

/* ---------- Darstellungsstufen ---------- */
/* 0 flach, 1 Glas (Deckkraft, Verlauf, Lichtkante), 2 Milchglas (Hintergrundunschaerfe), 3 raeumlich
 * (Schatten, Vergroesserung der fokussierten Kachel). Freigegeben wird eine Stufe nur, wenn die
 * Grafik-Engine ihre Effekte in einer Probezeichnung tatsaechlich erzeugt; gewaehlt wird sie nach Messung. */
static int stufe, hoechste = 0;
static struct { int deckkraft, unschaerfe, schatten, transformation; } kann;
static unsigned long taste_zeit;        /* 0 = keine Taste wartet auf ein Bild */
static int proben[PROBEN], proben_n, proben_i;
static unsigned long bild_beginn;
static int bildzeit[PROBEN], bildzeit_n, bildzeit_i;
/* Getrennte Latenzmessung: Zeitstempel der Taste im Kernel (evdev), Beginn der Verarbeitung, Beginn des Zeichnens */
static unsigned long taste_kernel, taste_zeichnen;
/* Neuzeichnungen: ungueltig gemeldete Flaeche je Bild und Bilder seit der letzten Messung */
static unsigned long flaeche_bild, flaeche_summe, bilder_summe;

/* Text nur setzen, wenn er sich aendert. lv_label_set_text macht das Element sonst auch bei gleichem Text
 * ungueltig, und jeder Takt (alle 500 ms) erzwingt ein neues Bild, obwohl sich nichts aendert. */
static void setze_text(lv_obj_t *l, const char *text)
{
    const char *alt = lv_label_get_text(l);
    if(alt && text && !strcmp(alt, text)) return;
    lv_label_set_text(l, text);
}

static int p95(const int *werte, int n)
{
    int s[PROBEN];
    if(n <= 0) return 0;
    memcpy(s, werte, sizeof(int) * (size_t)n);
    for(int i = 1; i < n; i++)
        for(int k = i; k > 0 && s[k - 1] > s[k]; k--) { int x = s[k]; s[k] = s[k - 1]; s[k - 1] = x; }
    int i = (n * 95 + 99) / 100 - 1;
    return s[i < 0 ? 0 : i];
}

/* ---------- Gestaltung ---------- */
static void schriften_laden(void)
{
    int text = einst->schrift_gross ? 36 : 28, titel = einst->schrift_gross ? 60 : 48;
    if(schrift) lv_tiny_ttf_destroy(schrift);
    if(titelschrift) lv_tiny_ttf_destroy(titelschrift);
    schrift = lv_tiny_ttf_create_file(SCHRIFTDATEI, text);
    titelschrift = lv_tiny_ttf_create_file(SCHRIFTDATEI, titel);
    if(!schrift || !titelschrift) {
        tvs_ereignis("fehler", "{\"modul\":\"oberflaeche\",\"text\":\"Schrift %s fehlt\"}", SCHRIFTDATEI);
        schrift = titelschrift = NULL;
    }
    const lv_font_t *s = schrift ? schrift : LV_FONT_DEFAULT, *t = titelschrift ? titelschrift : LV_FONT_DEFAULT;
    lv_style_set_text_font(&st_bildschirm, s);
    lv_style_set_text_font(&st_titel, t);
}

static void stile_anlegen(int s)
{
    static int angelegt;
    if(angelegt) {
        lv_style_reset(&st_bildschirm);
        lv_style_reset(&st_kachel);
        lv_style_reset(&st_fokus);
        lv_style_reset(&st_kugel);
    }
    angelegt = 1;
    lv_style_init(&st_bildschirm);
    lv_style_set_bg_color(&st_bildschirm, lv_color_hex(0x101820));
    lv_style_set_bg_opa(&st_bildschirm, LV_OPA_COVER);
    lv_style_set_text_color(&st_bildschirm, lv_color_hex(0xFFFFFF));
    lv_style_set_pad_all(&st_bildschirm, 0);

    lv_style_init(&st_kachel);
    lv_style_set_bg_color(&st_kachel, lv_color_hex(0x24323F));
    lv_style_set_bg_opa(&st_kachel, LV_OPA_COVER);
    lv_style_set_radius(&st_kachel, 14);
    lv_style_set_border_width(&st_kachel, 5);
    lv_style_set_border_color(&st_kachel, lv_color_hex(0x24323F));
    lv_style_set_pad_hor(&st_kachel, 24);
    lv_style_set_text_color(&st_kachel, lv_color_hex(0xFFFFFF));

    lv_style_init(&st_fokus);
    lv_style_set_bg_color(&st_fokus, lv_color_hex(0xFFD23F));
    lv_style_set_border_color(&st_fokus, lv_color_hex(0xFFFFFF));
    lv_style_set_text_color(&st_fokus, lv_color_hex(0x101820));

    lv_style_init(&st_kugel);
    if(s >= 1) {
        /* Glas: Verlaufshintergrund mit zwei Lichtkugeln, durchscheinende Kacheln mit heller Oberkante. */
        lv_style_set_bg_color(&st_bildschirm, lv_color_hex(0x0B1426));
        lv_style_set_bg_grad_color(&st_bildschirm, lv_color_hex(0x1B2A4A));
        lv_style_set_bg_grad_dir(&st_bildschirm, LV_GRAD_DIR_VER);

        lv_style_set_bg_color(&st_kachel, lv_color_hex(0xFFFFFF));
        lv_style_set_bg_opa(&st_kachel, 26);
        lv_style_set_bg_grad_color(&st_kachel, lv_color_hex(0xFFFFFF));
        lv_style_set_bg_grad_opa(&st_kachel, 8);
        lv_style_set_bg_grad_dir(&st_kachel, LV_GRAD_DIR_VER);
        lv_style_set_radius(&st_kachel, 18);
        lv_style_set_border_width(&st_kachel, 2);
        lv_style_set_border_color(&st_kachel, lv_color_hex(0xFFFFFF));
        lv_style_set_border_opa(&st_kachel, 70);

        lv_style_set_bg_color(&st_fokus, lv_color_hex(0xFFD23F));
        lv_style_set_bg_opa(&st_fokus, LV_OPA_COVER);
        lv_style_set_bg_grad_color(&st_fokus, lv_color_hex(0xF2A93B));
        lv_style_set_bg_grad_opa(&st_fokus, LV_OPA_COVER);
        lv_style_set_border_opa(&st_fokus, LV_OPA_COVER);

        lv_style_set_radius(&st_kugel, LV_RADIUS_CIRCLE);
        lv_style_set_bg_opa(&st_kugel, 40);
        lv_style_set_border_width(&st_kugel, 0);
    }
    if(s >= 2) {
        /* Milchglas: die Engine zeichnet den Hintergrund unter jeder Kachel unscharf. */
        lv_style_set_blur_backdrop(&st_kachel, true);
        lv_style_set_blur_radius(&st_kachel, 18);
        lv_style_set_blur_quality(&st_kachel, LV_BLUR_QUALITY_SPEED);
        lv_style_set_bg_opa(&st_kachel, 40);
    }
    if(s >= 3) {
        /* Raeumlich: die fokussierte Kachel hebt sich mit Schatten und leichter Vergroesserung ab. */
        lv_style_set_shadow_width(&st_fokus, 36);
        lv_style_set_shadow_opa(&st_fokus, 140);
        lv_style_set_shadow_color(&st_fokus, lv_color_hex(0x000000));
        lv_style_set_shadow_offset_y(&st_fokus, 10);
        lv_style_set_transform_scale_x(&st_fokus, 270);
        lv_style_set_transform_scale_y(&st_fokus, 270);
        lv_style_set_translate_y(&st_fokus, -6);
    }
    if(schrift) lv_style_set_text_font(&st_bildschirm, schrift);

    static int einmal;
    if(!einmal) {
        einmal = 1;
        lv_style_init(&st_titel);
        lv_style_set_text_color(&st_titel, lv_color_hex(0xFFFFFF));
        lv_style_init(&st_hinweis);
        lv_style_set_text_color(&st_hinweis, lv_color_hex(0xC8D2DC));
        lv_style_init(&st_zeile);
        lv_style_set_text_color(&st_zeile, lv_color_hex(0xFFFFFF));
        lv_style_set_pad_ver(&st_zeile, 4);
    }
}

static void kugeln(lv_obj_t *eltern, int b, int h)
{
    if(stufe < 1) return;
    static const struct { int x, y, d; unsigned farbe; } K[] = {
        { -10, -25, 70, 0x408CFF }, { 62, 45, 60, 0xE0A030 },
    };
    for(size_t i = 0; i < 2; i++) {
        lv_obj_t *k = lv_obj_create(eltern);
        lv_obj_remove_style_all(k);
        lv_obj_add_style(k, &st_kugel, 0);
        lv_obj_set_style_bg_color(k, lv_color_hex(K[i].farbe), 0);
        int d = K[i].d * h / 100;
        lv_obj_set_size(k, d, d);
        lv_obj_set_pos(k, K[i].x * b / 100, K[i].y * h / 100);
        lv_obj_remove_flag(k, LV_OBJ_FLAG_SCROLLABLE | LV_OBJ_FLAG_CLICKABLE);
    }
}

/* Probezeichnung: rendert ein kleines Objekt in einen Puffer und prueft, ob der Effekt sichtbar wirkt. */
static uint32_t pixel(const lv_draw_buf_t *d, int x, int y)
{
    return *(const uint32_t *)(d->data + (size_t)y * d->header.stride + (size_t)x * 4) & 0xFFFFFF;
}

static void faehigkeiten_pruefen(void)
{
    kann.deckkraft = kann.unschaerfe = kann.schatten = kann.transformation = 0;
    lv_obj_t *probe = lv_obj_create(NULL);
    lv_obj_remove_style_all(probe);
    lv_obj_set_size(probe, 96, 48);
    lv_obj_set_style_bg_color(probe, lv_color_hex(0x000000), 0);
    lv_obj_set_style_bg_opa(probe, LV_OPA_COVER, 0);
    /* Streifen schwarz/weiss je 2 Pixel */
    for(int x = 0; x < 96; x += 4) {
        lv_obj_t *s = lv_obj_create(probe);
        lv_obj_remove_style_all(s);
        lv_obj_set_pos(s, x, 0);
        lv_obj_set_size(s, 2, 48);
        lv_obj_set_style_bg_color(s, lv_color_hex(0xFFFFFF), 0);
        lv_obj_set_style_bg_opa(s, LV_OPA_COVER, 0);
    }
    lv_obj_t *glas = lv_obj_create(probe);
    lv_obj_remove_style_all(glas);
    lv_obj_set_pos(glas, 8, 8);
    lv_obj_set_size(glas, 32, 32);
    lv_obj_set_style_bg_color(glas, lv_color_hex(0xFF0000), 0);
    lv_obj_set_style_bg_opa(glas, LV_OPA_50, 0);
    lv_obj_t *blur = lv_obj_create(probe);
    lv_obj_remove_style_all(blur);
    lv_obj_set_pos(blur, 56, 8);
    lv_obj_set_size(blur, 32, 32);
    lv_obj_set_style_blur_backdrop(blur, true, 0);
    lv_obj_set_style_blur_radius(blur, 8, 0);
    lv_draw_buf_t *d = lv_snapshot_take(probe, LV_COLOR_FORMAT_XRGB8888);
    char text[200] = "";
    if(d) {
        /* Deckkraft: Rot zu halb ueber Weiss und Schwarz ergibt zwei Mischfarben, weder rein rot noch rein grau. */
        uint32_t a = pixel(d, 24, 24), b = pixel(d, 26, 24);
        int ra = (a >> 16) & 0xFF, ga = (a >> 8) & 0xFF, rb = (b >> 16) & 0xFF, gb = (b >> 8) & 0xFF;
        kann.deckkraft = a != b && ra > ga && rb > gb && (ga > 40 || gb > 40);
        /* Unschaerfe: im Feld nebeneinander liegende Pixel unterscheiden sich kaum noch. */
        int spanne_vorher = 0, spanne = 0;
        for(int x = 60; x < 84; x++) {
            int v = (int)(pixel(d, x, 24) & 0xFF), w = (int)(pixel(d, x + 1, 24) & 0xFF);
            spanne = abs(v - w) > spanne ? abs(v - w) : spanne;
            int u = (int)(pixel(d, x - 56, 44) & 0xFF), z = (int)(pixel(d, x - 55, 44) & 0xFF);
            spanne_vorher = abs(u - z) > spanne_vorher ? abs(u - z) : spanne_vorher;
        }
        kann.unschaerfe = spanne_vorher > 200 && spanne < 120;
        snprintf(text, sizeof(text), "\"probe_deckkraft\":\"%06x/%06x\",\"probe_unschaerfe\":%d,\"probe_scharf\":%d",
                 (unsigned)a, (unsigned)b, spanne, spanne_vorher);
        lv_draw_buf_destroy(d);
    }
    lv_obj_delete(probe);

    /* Schatten und Vergroesserung: ein kleines Quadrat auf Schwarz, Wirkung ausserhalb seiner Flaeche. */
    probe = lv_obj_create(NULL);
    lv_obj_remove_style_all(probe);
    lv_obj_set_size(probe, 96, 48);
    lv_obj_set_style_bg_color(probe, lv_color_hex(0x000000), 0);
    lv_obj_set_style_bg_opa(probe, LV_OPA_COVER, 0);
    lv_obj_t *q = lv_obj_create(probe);
    lv_obj_remove_style_all(q);
    lv_obj_set_pos(q, 16, 16);
    lv_obj_set_size(q, 16, 16);
    lv_obj_set_style_bg_color(q, lv_color_hex(0x000000), 0);
    lv_obj_set_style_bg_opa(q, LV_OPA_COVER, 0);
    lv_obj_set_style_shadow_width(q, 16, 0);
    lv_obj_set_style_shadow_color(q, lv_color_hex(0xFFFFFF), 0);
    lv_obj_set_style_shadow_opa(q, LV_OPA_COVER, 0);
    lv_obj_t *t = lv_obj_create(probe);
    lv_obj_remove_style_all(t);
    lv_obj_set_pos(t, 64, 16);
    lv_obj_set_size(t, 16, 16);
    lv_obj_set_style_bg_color(t, lv_color_hex(0xFFFFFF), 0);
    lv_obj_set_style_bg_opa(t, LV_OPA_COVER, 0);
    lv_obj_set_style_transform_scale_x(t, 512, 0);
    lv_obj_set_style_transform_scale_y(t, 512, 0);
    lv_obj_set_style_transform_pivot_x(t, 8, 0);
    lv_obj_set_style_transform_pivot_y(t, 8, 0);
    d = lv_snapshot_take(probe, LV_COLOR_FORMAT_XRGB8888);
    if(d) {
        kann.schatten = (pixel(d, 13, 24) & 0xFF) > 20;          /* 3 px links neben dem Quadrat */
        kann.transformation = (pixel(d, 60, 24) & 0xFF) > 200;    /* 4 px links, nur bei doppelter Groesse weiss */
        lv_draw_buf_destroy(d);
    }
    lv_obj_delete(probe);
    hoechste = !kann.deckkraft ? 0 : !kann.unschaerfe ? 1 : !(kann.schatten && kann.transformation) ? 2 : 3;
    tvs_ereignis("darstellung_faehigkeit",
                 "{\"deckkraft\":%d,\"unschaerfe\":%d,\"schatten\":%d,\"transformation\":%d,\"hoechste\":%d%s%s}",
                 kann.deckkraft, kann.unschaerfe, kann.schatten, kann.transformation, hoechste, text[0] ? "," : "", text);
}

/* ---------- Bausteine ---------- */
static lv_obj_t *element(lv_obj_t *eltern, const char *text, int breite, int hoehe)
{
    lv_obj_t *b = lv_obj_create(eltern);
    lv_obj_remove_style_all(b);
    lv_obj_add_style(b, &st_kachel, 0);
    lv_obj_add_style(b, &st_fokus, LV_STATE_FOCUSED);
    lv_obj_set_size(b, breite, hoehe);
    lv_obj_remove_flag(b, LV_OBJ_FLAG_SCROLLABLE | LV_OBJ_FLAG_CLICKABLE);
    lv_obj_set_style_transform_pivot_x(b, LV_PCT(50), 0);
    lv_obj_set_style_transform_pivot_y(b, LV_PCT(50), 0);
    lv_obj_t *l = lv_label_create(b);
    setze_text(l, text);
    lv_label_set_long_mode(l, LV_LABEL_LONG_MODE_WRAP);
    lv_obj_set_width(l, LV_PCT(100));
    lv_obj_set_style_text_align(l, aktuell && aktuell->spalten == 1 ? LV_TEXT_ALIGN_LEFT : LV_TEXT_ALIGN_CENTER, 0);
    lv_obj_center(l);
    if(anzahl < MAX_ELEMENTE) elemente[anzahl++] = b;
    return b;
}

static void setze_element(int i, const char *text)
{
    if(i < anzahl) setze_text(lv_obj_get_child(elemente[i], 0), text);
}

static lv_obj_t *zeile(lv_obj_t *eltern, const char *name, const char *wert)
{
    lv_obj_t *l = lv_label_create(eltern);
    lv_obj_add_style(l, &st_zeile, 0);
    if(name[0]) lv_label_set_text_fmt(l, "%s: %s", name, wert);
    else setze_text(l, wert);
    lv_label_set_long_mode(l, LV_LABEL_LONG_MODE_WRAP);
    lv_obj_set_width(l, LV_PCT(100));
    return l;
}

static void setze_hinweis(const char *text)
{
    if(hinweis) setze_text(hinweis, text);
}

static void zeige_fokus(void)
{
    for(int i = 0; i < anzahl; i++) lv_obj_remove_state(elemente[i], LV_STATE_FOCUSED);
    if(!anzahl) return;
    lv_obj_add_state(elemente[fokus], LV_STATE_FOCUSED);
    lv_obj_scroll_to_view(elemente[fokus], LV_ANIM_OFF);
    tvs_ereignis("fokus", "{\"ansicht\":\"%s\",\"index\":%d,\"text\":\"%s\"}", aktuell->name, fokus,
                 tvs_json(lv_label_get_text(lv_obj_get_child(elemente[fokus], 0))));
}

static lv_obj_t *raster(lv_obj_t *eltern, int spalte)
{
    lv_obj_t *r = lv_obj_create(eltern);
    lv_obj_remove_style_all(r);
    lv_obj_set_size(r, LV_PCT(100), LV_PCT(100));
    lv_obj_set_flex_flow(r, spalte ? LV_FLEX_FLOW_COLUMN : LV_FLEX_FLOW_ROW_WRAP);
    lv_obj_set_style_pad_row(r, 22, 0);
    lv_obj_set_style_pad_column(r, 24, 0);
    /* Platz fuer Vergroesserung und Schatten der fokussierten Kachel */
    lv_obj_set_style_pad_all(r, stufe >= 3 ? 14 : 0, 0);
    return r;
}

static void wechsle(const ansicht_t *a, int neuer_fokus)
{
    if(aktuell && aktuell->verlassen) aktuell->verlassen();
    tvs_taetigkeit("ansicht_aufbau", a->name);
    lv_obj_t *alt = bildschirm;
    bildschirm = lv_obj_create(NULL);
    lv_obj_remove_style_all(bildschirm);
    lv_obj_add_style(bildschirm, &st_bildschirm, 0);
    lv_obj_remove_flag(bildschirm, LV_OBJ_FLAG_SCROLLABLE);
    anzahl = 0;
    rollbereich = NULL;
    aktuell = a;

    int b = hal->anzeige->breite(), h = hal->anzeige->hoehe();
    kugeln(bildschirm, b, h);
    lv_obj_t *t = lv_label_create(bildschirm);
    lv_obj_add_style(t, &st_titel, 0);
    setze_text(t, tx(a->titel));
    lv_obj_set_pos(t, 56, 36);

    int oben = einst->schrift_gross ? 140 : 124;
    lv_obj_t *inhalt = lv_obj_create(bildschirm);
    lv_obj_remove_style_all(inhalt);
    lv_obj_set_pos(inhalt, 56 - (stufe >= 3 ? 14 : 0), oben - (stufe >= 3 ? 14 : 0));
    lv_obj_set_size(inhalt, b - 112 + (stufe >= 3 ? 28 : 0), h - oben - 90 + (stufe >= 3 ? 28 : 0));
    a->baue(inhalt);

    hinweis = lv_label_create(bildschirm);
    lv_obj_add_style(hinweis, &st_hinweis, 0);
    lv_obj_set_width(hinweis, b - 112);
    lv_label_set_long_mode(hinweis, LV_LABEL_LONG_MODE_DOTS);
    lv_obj_set_pos(hinweis, 56, h - 70);
    if(meldung[0]) setze_hinweis(meldung);
    else if(a == &A_SPIELER) setze_hinweis(tx("hilfe_spieler"));
    else if(a == &A_NETZ) setze_hinweis(tx("hilfe_netz"));
    else if(a == &A_TV) setze_hinweis(tx("hilfe_tv"));
    else if(a == &A_SENDER) setze_hinweis(tx("hilfe_sender"));
    else if(a->wert) setze_hinweis(tx("hilfe_einstellung"));
    else if(rollbereich) setze_hinweis(tx("hilfe_seite"));
    else if(a == &A_TON) setze_hinweis(tx("zurueck_hinweis"));
    else if(!a->spalten) setze_hinweis(tx("hilfe_info"));
    else setze_hinweis(tx("hilfe_start"));

    lv_screen_load(bildschirm);
    if(alt) lv_obj_delete(alt);
    fokus = (neuer_fokus >= 0 && neuer_fokus < anzahl) ? neuer_fokus : 0;
    tvs_ereignis("ansicht", "{\"name\":\"%s\",\"elemente\":%d,\"sprache\":\"%s\",\"schrift\":\"%s\",\"stufe\":%d}", a->name,
                 anzahl, tvs_sprache_kuerzel(einst->sprache), einst->schrift_gross ? "gross" : "normal", stufe);
    zeige_fokus();
    tvs_taetigkeit(NULL, NULL);
}

/* Stufe anwenden und die aktuelle Ansicht neu aufbauen. */
static void setze_stufe(int s, const char *quelle, int messwert)
{
    if(s > hoechste) s = hoechste;
    if(s < 0) s = 0;
    stufe = s;
    stile_anlegen(s);
    proben_n = proben_i = 0;
    /* Im Spieler nicht neu aufbauen: Ein Neuaufbau schloesse die Wiedergabe (Film begaenne von vorn). Die Stile
     * gelten sofort fuer die vorhandenen Elemente; die uebrigen Ansichten entstehen ohnehin neu. */
    int neubau = aktuell && aktuell != &A_SPIELER;
    tvs_ereignis("darstellung", "{\"stufe\":%d,\"name\":\"%s\",\"quelle\":\"%s\",\"p95_ms\":%d,\"hoechste\":%d,\"neubau\":%d}", s,
                 TVS_DARSTELLUNG_NAMEN[s], quelle, messwert, hoechste, neubau);
    if(neubau) wechsle(aktuell, fokus);
    else if(aktuell) lv_obj_report_style_change(NULL);
}

/* ---------- Start ---------- */
/* Startseite ab 0.10: Fernsehen als Hauptfunktion vorn (Reihenfolge laut Auftrag USB-01), danach die bisherigen
 * Bereiche; Netzwerk, System, Neu starten und Ausschalten bleiben eigene Kacheln. Die Emulator-Abnahmen steuern
 * ueber die Kachelnamen (startKachel in werkzeuge/os-abnahme-08.mjs), nicht ueber feste Plaetze. */
enum { S_FERNSEHEN, S_SENDER, S_PROGRAMM, S_RADIO, S_APPS, S_MEDIEN, S_EINST, S_NETZ, S_SYSTEM, S_NEUSTART, S_AUS, START_N };
static const char *const START_EINTRAEGE[START_N] = { "fernsehen", "sender_favoriten", "programmfuehrer_kachel", "radio", "smart_apps",
                                                      "medien", "einstellungen", "netzwerk", "system", "neustart", "ausschalten" };
#define START_SPALTEN 4
static void start_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 0);
    int gross = einst->schrift_gross;
    /* Drei Reihen muessen auch bei 720 Zeilen passen: Hoehe hoechstens (verfuegbar - Abstaende) / 3 */
    int zeilen = (START_N + START_SPALTEN - 1) / START_SPALTEN, h = gross ? 190 : 170;
    int frei = (int)lv_obj_get_content_height(inhalt);
    if(frei <= 0) frei = hal->anzeige->hoehe() - (gross ? 140 : 124) - 90;
    int max = (frei - (zeilen - 1) * 22 - (stufe >= 3 ? 28 : 0)) / zeilen;
    if(max > 60 && h > max) h = max;
    int b = hal->anzeige->breite() - 112;
    b = (b - (START_SPALTEN - 1) * 24 - (stufe >= 3 ? 28 : 0)) / START_SPALTEN;
    for(int i = 0; i < START_N; i++) element(r, tx(START_EINTRAEGE[i]), b, h);
}
static const char *frage_text;
static void (*frage_aktion)(void);
static const ansicht_t *frage_zurueck;
static int frage_zurueck_fokus;
static void frage(const char *text, void (*aktion)(void), int zurueck_fokus)
{
    frage_text = text;
    frage_aktion = aktion;
    frage_zurueck = aktuell;
    frage_zurueck_fokus = zurueck_fokus;
    wechsle(&A_FRAGE, 0);
}
static void neu_starten(void)
{
    tvs_ereignis("herunterfahren", "{\"art\":\"neustart\"}");
    setze_hinweis(tx("neustart"));
    if(hal->bsp) hal->bsp->neustart();
}
static void abschalten(void)
{
    tvs_ereignis("herunterfahren", "{\"art\":\"ausschalten\"}");
    setze_hinweis(tx("ausschalten"));
    if(hal->bsp) hal->bsp->ausschalten();
}
static void start_ok(int i)
{
    switch(i) {
        case S_FERNSEHEN: tv_fernsehen(); break;
        case S_SENDER: tv_modus = 0; tv_seite = 0; wechsle(&A_TV, 0); break;
        case S_PROGRAMM: wechsle(&A_PROGRAMM, 0); break;
        case S_RADIO: tv_modus = 1; tv_seite = 0; wechsle(&A_TV, 0); break;
        case S_APPS: wechsle(&A_APPS, 0); break;
        case S_MEDIEN: wechsle(&A_MEDIEN, 0); break;
        case S_EINST: wechsle(&A_EINST, 0); break;
        case S_NETZ: wechsle(&A_NETZ, 0); break;
        case S_SYSTEM: wechsle(&A_SYSTEM, 0); break;
        case S_NEUSTART: frage("frage_neustart", neu_starten, S_NEUSTART); break;
        case S_AUS: frage("frage_ausschalten", abschalten, S_AUS); break;
    }
}
static const ansicht_t A_START = { "start", "start", start_baue, start_ok, NULL, NULL, NULL, NULL, START_SPALTEN, NULL };

/* ---------- Rueckfrage ---------- */
static void frage_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 1);
    lv_obj_t *l = lv_label_create(r);
    setze_text(l, tx(frage_text));
    lv_obj_t *z = raster(r, 0);
    lv_obj_set_height(z, LV_SIZE_CONTENT);
    element(z, tx("nein"), 260, 110);
    element(z, tx("ja"), 260, 110);
}
static void frage_ok(int i)
{
    if(i == 1 && frage_aktion) frage_aktion();
    else wechsle(frage_zurueck, frage_zurueck_fokus);
}
static void frage_ab(void) { wechsle(frage_zurueck, frage_zurueck_fokus); }
static const ansicht_t A_FRAGE = { "frage", "start", frage_baue, frage_ok, NULL, frage_ab, NULL, NULL, 2, NULL };

/* ---------- Medien ---------- */
static void medien_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 0);
    element(r, tx("bild"), 344, 170);
    element(r, tx("ton"), 344, 170);
    element(r, tx("mediathek"), 344, 170);
}
static void medien_ok(int i) { wechsle(i == 0 ? &A_BILD : i == 1 ? &A_TON : &A_THEK, 0); }
static void zur_medien_bild(void) { wechsle(&A_MEDIEN, 0); }
static void zur_medien_ton(void) { wechsle(&A_MEDIEN, 1); }
static void zum_start(void) { wechsle(startansicht(), S_MEDIEN); }
static const ansicht_t A_MEDIEN = { "medien", "medien", medien_baue, medien_ok, NULL, zum_start, NULL, NULL, 3, NULL };

static void bild_baue(lv_obj_t *inhalt)
{
    lv_obj_t *bild = lv_image_create(inhalt);
    lv_image_set_src(bild, "A:" MEDIEN "testbild.png");
    lv_obj_center(bild);
    int32_t b = lv_image_get_src_width(bild), h = lv_image_get_src_height(bild);
    if(b > 0 && h > 0) tvs_ereignis("medien", "{\"art\":\"bild\",\"status\":\"angezeigt\",\"breite\":%d,\"hoehe\":%d}", (int)b, (int)h);
    else tvs_ereignis("fehler", "{\"modul\":\"medien\",\"text\":\"Bild nicht lesbar\"}");
}
static const ansicht_t A_BILD = { "bild", "bild", bild_baue, NULL, NULL, zur_medien_bild, NULL, NULL, 0, NULL };

static lv_obj_t *ton_status;
static int ton_lief;
static void ton_baue(lv_obj_t *inhalt)
{
    ton_status = lv_label_create(inhalt);
    ton_lief = 0;
    if(hal->audio && hal->audio->spiele_wav(MEDIEN "testton.wav", einst->lautstaerke) == 0) {
        ton_lief = 1;
        lv_label_set_text_fmt(ton_status, "%s (%s %d %%)", tx("ton_laeuft"), tx("lautstaerke"), einst->lautstaerke);
        tvs_ereignis("medien", "{\"art\":\"ton\",\"status\":\"laeuft\",\"lautstaerke\":%d}", einst->lautstaerke);
    } else {
        setze_text(ton_status, tx("ton_fehler"));
        tvs_ereignis("fehler", "{\"modul\":\"audio\",\"text\":\"Ton nicht verfuegbar\"}");
    }
}
static void ton_takt(void)
{
    if(ton_lief && !hal->audio->laeuft()) {
        ton_lief = 0;
        setze_text(ton_status, tx("ton_fertig"));
        tvs_ereignis("medien", "{\"art\":\"ton\",\"status\":\"fertig\"}");
    }
}
static void ton_verlassen(void) { if(hal->audio) hal->audio->stopp(); ton_lief = 0; }
static const ansicht_t A_TON = { "ton", "ton", ton_baue, NULL, NULL, zur_medien_ton, ton_takt, ton_verlassen, 0, NULL };

/* ---------- Mediathek ---------- */
#define MAX_DATEIEN 14
static char dateien[MAX_DATEIEN][160];
static int dateien_n, thek_fokus;

static int medienendung(const char *n)
{
    static const char *const E[] = { ".mp4", ".mkv", ".avi", ".webm", ".mov", ".m4a", ".mp3", ".ogg", ".oga", ".flac", ".wav", ".ts", NULL };
    const char *p = strrchr(n, '.');
    if(!p) return 0;
    for(int i = 0; E[i]; i++) if(!strcasecmp(p, E[i])) return 1;
    return 0;
}

static int vergleiche(const void *a, const void *b) { return strcmp((const char *)a, (const char *)b); }

static void dateien_suchen(void)
{
    char daten[160];
    snprintf(daten, sizeof(daten), "%s/medien", hal->speicher ? hal->speicher->datenpfad() : "/daten");
    const char *ordner[] = { MEDIEN, daten };
    dateien_n = 0;
    for(int o = 0; o < 2; o++) {
        DIR *d = opendir(ordner[o]);
        if(!d) continue;
        struct dirent *e;
        int beginn = dateien_n;
        while((e = readdir(d)) && dateien_n < MAX_DATEIEN) {
            if(e->d_name[0] == '.' || !medienendung(e->d_name)) continue;
            snprintf(dateien[dateien_n++], sizeof(dateien[0]), "%s%s%s", ordner[o], o ? "/" : "", e->d_name);
        }
        closedir(d);
        qsort(dateien[beginn], (size_t)(dateien_n - beginn), sizeof(dateien[0]), vergleiche);
    }
}

static const char *dateiname(const char *pfad) { const char *s = strrchr(pfad, '/'); return s ? s + 1 : pfad; }

static void thek_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 1);
    lv_obj_set_style_pad_row(r, 12, 0);
    dateien_suchen();
    int h = einst->schrift_gross ? 70 : 60;
    for(int i = 0; i < dateien_n; i++) element(r, dateiname(dateien[i]), 900, h);
    if(!dateien_n) zeile(r, "", tx("keine_medien"));
    char liste[1200] = "";
    for(int i = 0; i < dateien_n; i++) {
        strncat(liste, i ? ",\"" : "\"", sizeof(liste) - strlen(liste) - 1);
        strncat(liste, tvs_json(dateiname(dateien[i])), sizeof(liste) - strlen(liste) - 1);
        strncat(liste, "\"", sizeof(liste) - strlen(liste) - 1);
    }
    tvs_ereignis("mediathek", "{\"anzahl\":%d,\"dateien\":[%s]}", dateien_n, liste);
}
static char spieler_datei[160];
static void thek_ok(int i)
{
    if(i >= dateien_n) return;
    thek_fokus = i;
    spieler_von_tv = 0;
    snprintf(spieler_datei, sizeof(spieler_datei), "%s", dateien[i]);
    wechsle(&A_SPIELER, 0);
}
static void zur_medien_thek(void) { wechsle(&A_MEDIEN, 2); }
static const ansicht_t A_THEK = { "mediathek", "mediathek", thek_baue, thek_ok, NULL, zur_medien_thek, NULL, NULL, 1, NULL };

/* ---------- Spieler ---------- */
static tvs_wiedergabe_t *wg;
static lv_obj_t *wg_bild, *wg_status;
static lv_image_dsc_t wg_dsc;
static uint8_t *wg_puffer;
static int wg_b, wg_h;
static tvs_wg_zustand_t wg_zustand;
static unsigned long wg_mess_zeit;
static long wg_cpu_vorher;
static int wg_fehler_gemeldet;
static int wg_max_b, wg_max_h;

/* Oeffnen im eigenen Faden. Der Auftrag gehoert dem Faden, bis er fertig ist; verlaesst man den Spieler vorher,
 * wird er nur als verworfen markiert, und der Faden schliesst die Wiedergabe selbst und gibt ihn frei. */
typedef struct {
    char datei[256];
    int lautstaerke, max_b, max_h;
    unsigned long beginn, dauer_ms;
    long cpu_ms;
    int fertig, verworfen;
    tvs_wiedergabe_t *w;
    tvs_wg_status_t st;
} oeffnen_auftrag_t;
static pthread_mutex_t oeffnen_m = PTHREAD_MUTEX_INITIALIZER;
static oeffnen_auftrag_t *oeffnen_laufend;
static void spieler_bereit(tvs_wiedergabe_t *w, tvs_wg_status_t *stp, unsigned long dauer_ms, long cpu_ms, int synchron);

static long cpu_faden_ms(void)
{
    struct timespec c;
    clock_gettime(CLOCK_THREAD_CPUTIME_ID, &c);
    return (long)c.tv_sec * 1000L + c.tv_nsec / 1000000L;
}

/* Immer nur ein Oeffnen zugleich: Die Tonausgabe hat einen Strom; ein verworfener Auftrag schliesst seinen erst,
 * bevor der naechste oeffnet. */
static pthread_mutex_t oeffnen_folge = PTHREAD_MUTEX_INITIALIZER;

static void *oeffne_faden(void *arg)
{
    oeffnen_auftrag_t *a = arg;
    pthread_mutex_lock(&oeffnen_folge);
    long c0 = cpu_faden_ms();
    tvs_wg_status_t st;
    tvs_wiedergabe_t *w = hal->video->oeffne(a->datei, hal->audio, a->lautstaerke, a->max_b, a->max_h, &st);
    long cpu = cpu_faden_ms() - c0;
    pthread_mutex_lock(&oeffnen_m);
    if(a->verworfen) {
        pthread_mutex_unlock(&oeffnen_m);
        if(w) hal->video->schliesse(w);
        pthread_mutex_unlock(&oeffnen_folge);
        free(a);
        return NULL;
    }
    a->w = w;
    a->st = st;
    a->cpu_ms = cpu;
    a->dauer_ms = tvs_uptime_ms() - a->beginn;
    a->fertig = 1;
    pthread_mutex_unlock(&oeffnen_m);
    pthread_mutex_unlock(&oeffnen_folge);
    return NULL;
}
static long cpu_ticks(void)
{
    char t[512];
    if(tvs_lies_datei("/proc/self/stat", t, sizeof(t)) != 0) return -1;
    const char *p = strrchr(t, ')');
    if(!p) return -1;
    long utime = 0, stime = 0;
    /* nach ")" folgen Feld 3 (Zustand) ... Feld 14 utime, 15 stime */
    int feld = 2;
    for(const char *z = p + 1; *z; z++) {
        if(*z == ' ') {
            feld++;
            if(feld == 14) utime = atol(z + 1);
            if(feld == 15) { stime = atol(z + 1); break; }
        }
    }
    return utime + stime;
}

static const char *zustand_name(tvs_wg_zustand_t z)
{
    switch(z) {
        case TVS_WG_LAEUFT: return "laeuft";
        case TVS_WG_PAUSE: return "pause";
        case TVS_WG_GESTOPPT: return "gestoppt";
        case TVS_WG_ENDE: return "ende";
        default: return "fehler";
    }
}

static void wg_anzeige(const tvs_wg_status_t *st)
{
    if(!wg_status) return;
    char zeit[48];
    if(st->dauer_ms > 0) snprintf(zeit, sizeof(zeit), "%ld:%02ld / %ld:%02ld", st->position_ms / 60000, (st->position_ms / 1000) % 60,
                                  st->dauer_ms / 60000, (st->dauer_ms / 1000) % 60);
    else snprintf(zeit, sizeof(zeit), "%ld:%02ld", st->position_ms / 60000, (st->position_ms / 1000) % 60);
    char spuren[80];
    snprintf(spuren, sizeof(spuren), "%s%s%s", st->hat_video ? st->video_codec : "", st->hat_video && st->hat_ton ? " + " : "",
             st->hat_ton ? st->ton_codec : "");
    const char *z = st->zustand == TVS_WG_LAEUFT ? tx("wg_laeuft") : st->zustand == TVS_WG_PAUSE ? tx("wg_pause")
                  : st->zustand == TVS_WG_GESTOPPT ? tx("wg_gestoppt") : tx("wg_ende");
    if(st->fehler[0]) lv_label_set_text_fmt(wg_status, "%s  %s  %s: %s", z, zeit, tx(st->fehler), st->detail);
    else lv_label_set_text_fmt(wg_status, "%s  %s  %s  %s %d %%", z, zeit, spuren, tx("lautstaerke"), einst->lautstaerke);
}

static void spieler_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 1);
    lv_obj_set_style_pad_row(r, 10, 0);
    lv_obj_set_flex_align(r, LV_FLEX_ALIGN_START, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER);
    lv_obj_t *titel = zeile(r, "", dateiname(spieler_datei));
    lv_obj_set_style_text_align(titel, LV_TEXT_ALIGN_CENTER, 0);
    wg_bild = lv_image_create(r);
    wg_status = zeile(r, "", "");
    lv_obj_set_style_text_align(wg_status, LV_TEXT_ALIGN_CENTER, 0);
    wg_b = wg_h = 0;
    wg_fehler_gemeldet = 0;
    wg_max_b = hal->anzeige->breite() - 112;
    wg_max_h = hal->anzeige->hoehe() - (einst->schrift_gross ? 140 : 124) - 90 - 110;
    tvs_wg_status_t st;
    if(!hal->video) {
        memset(&st, 0, sizeof(st));
        st.zustand = TVS_WG_FEHLER;
        snprintf(st.fehler, sizeof(st.fehler), "video_fehler");
        spieler_bereit(NULL, &st, 0, 0, 1);
        return;
    }
    /* Oeffnen liest die Datei und dekodiert zur Probe (avformat_find_stream_info). Das dauert unter Last
     * Sekunden; in der Hauptschleife stuende solange die Oberflaeche (Watchdog). Daher in einem eigenen Faden.
     * Nur der Testeingriff "oeffnen-synchron" (Emulator) oeffnet wie bisher in der Hauptschleife, zum Vergleich. */
    if(hal->bsp && tvs_eingriff_hat(hal->bsp->testeingriff(), "oeffnen-synchron")) {
        unsigned long t0 = tvs_uptime_ms();
        tvs_taetigkeit("medien_oeffnen", "synchron");
        long c0 = cpu_faden_ms();
        tvs_wiedergabe_t *w = hal->video->oeffne(spieler_datei, hal->audio, einst->lautstaerke, wg_max_b, wg_max_h, &st);
        long c1 = cpu_faden_ms();
        tvs_taetigkeit(NULL, NULL);
        spieler_bereit(w, &st, tvs_uptime_ms() - t0, c1 - c0, 1);
        return;
    }
    lv_label_set_text(wg_status, tx("wg_oeffnen"));
    oeffnen_auftrag_t *a = calloc(1, sizeof(*a));
    if(!a) { memset(&st, 0, sizeof(st)); st.zustand = TVS_WG_FEHLER; snprintf(st.fehler, sizeof(st.fehler), "medien_speicher"); spieler_bereit(NULL, &st, 0, 0, 0); return; }
    snprintf(a->datei, sizeof(a->datei), "%s", spieler_datei);
    a->lautstaerke = einst->lautstaerke;
    a->max_b = wg_max_b;
    a->max_h = wg_max_h;
    a->beginn = tvs_uptime_ms();
    pthread_t f;
    pthread_attr_t at;
    pthread_attr_init(&at);
    pthread_attr_setdetachstate(&at, PTHREAD_CREATE_DETACHED);
    if(pthread_create(&f, &at, oeffne_faden, a) != 0) {
        free(a);
        memset(&st, 0, sizeof(st));
        st.zustand = TVS_WG_FEHLER;
        snprintf(st.fehler, sizeof(st.fehler), "medien_speicher");
        spieler_bereit(NULL, &st, 0, 0, 0);
    } else {
        pthread_setname_np(f, "tvs-oeffnen");
        oeffnen_laufend = a;
    }
    pthread_attr_destroy(&at);
}

/* Wiedergabe geoeffnet (oder gescheitert): Anzeige einrichten und melden. */
static void spieler_bereit(tvs_wiedergabe_t *w, tvs_wg_status_t *stp, unsigned long dauer_ms, long cpu_ms, int synchron)
{
    tvs_wg_status_t st = *stp;
    wg = w;
    tvs_ereignis("medien_oeffnen", "{\"datei\":\"%s\",\"ok\":%d,\"synchron\":%d,\"ms\":%lu,\"cpu_ms\":%ld,\"datei_ms\":%ld,\"info_ms\":%ld,\"dekoder_ms\":%ld,\"dekoder\":\"%s\"}",
                 tvs_json(dateiname(spieler_datei)), w != NULL, synchron, dauer_ms, cpu_ms, st.oeffnen_datei_ms, st.oeffnen_info_ms,
                 st.oeffnen_dekoder_ms, st.dekoder[0] ? st.dekoder : "-");
    tvs_stillstand_wiedergabe(hal->video, wg);
    wg_zustand = st.zustand;
    wg_mess_zeit = tvs_uptime_ms();
    wg_cpu_vorher = cpu_ticks();
    if(!wg) {
        lv_label_set_text_fmt(wg_status, "%s (%s)", tx(st.fehler), st.detail);
        tvs_ereignis("wiedergabe", "{\"ereignis\":\"fehler\",\"datei\":\"%s\",\"fehler\":\"%s\",\"detail\":\"%s\"}",
                     tvs_json(dateiname(spieler_datei)), st.fehler, tvs_json(st.detail));
        wg_fehler_gemeldet = 1;
        return;
    }
    if(st.hat_video) {
        lv_obj_set_size(wg_bild, wg_max_b, wg_max_h);
    } else {
        lv_obj_t *l = lv_label_create(wg_bild);
        setze_text(l, tx("nur_ton"));
    }
    tvs_ereignis("wiedergabe",
                 "{\"ereignis\":\"start\",\"datei\":\"%s\",\"video\":\"%s\",\"ton\":\"%s\",\"breite\":%d,\"hoehe\":%d,\"rate\":%d,"
                 "\"kanaele\":%d,\"dauer_ms\":%ld,\"hinweis\":\"%s\",\"fernsehen\":%d,\"programm\":%d,\"ton_pid\":%d,\"ut_pid\":%d}",
                 tvs_json(dateiname(spieler_datei)), st.hat_video ? st.video_codec : "", st.hat_ton ? st.ton_codec : "", st.breite,
                 st.hoehe, st.rate, st.kanaele, st.dauer_ms, tvs_json(st.detail), spieler_von_tv, st.programm, st.ton_pid, st.ut_pid);
    wg_anzeige(&st);
}

static long meminfo(const char *feld);   /* Systemspeicher fuer die Wiedergabemessung, unten definiert */
static void spieler_bildtakt(void)
{
    if(!wg || !hal->video) return;
    if(!wg_puffer) {
        /* Puffer fuer die volle Inhaltsflaeche, das Bild ist hoechstens so gross. */
        int max_b = hal->anzeige->breite(), max_h = hal->anzeige->hoehe();
        wg_puffer = malloc((size_t)max_b * (size_t)max_h * 4);
        if(!wg_puffer) return;
    }
    int b, h;
    if(hal->video->bild(wg, wg_puffer, hal->anzeige->breite() * 4, &b, &h) != 1) return;
    if(b != wg_b || h != wg_h) {
        memset(&wg_dsc, 0, sizeof(wg_dsc));
        wg_dsc.header.magic = LV_IMAGE_HEADER_MAGIC;
        wg_dsc.header.cf = LV_COLOR_FORMAT_XRGB8888;
        wg_dsc.header.w = (uint32_t)b;
        wg_dsc.header.h = (uint32_t)h;
        wg_dsc.header.stride = (uint32_t)(hal->anzeige->breite() * 4);
        wg_dsc.data = wg_puffer;
        wg_dsc.data_size = (uint32_t)(wg_dsc.header.stride * (uint32_t)h);
        lv_obj_set_size(wg_bild, b, h);
        lv_image_set_src(wg_bild, &wg_dsc);
        wg_b = b;
        wg_h = h;
    }
    lv_image_cache_drop(&wg_dsc);
    lv_obj_invalidate(wg_bild);
}

static void spieler_takt(void)
{
    if(oeffnen_laufend) {
        oeffnen_auftrag_t *a = NULL;
        pthread_mutex_lock(&oeffnen_m);
        if(oeffnen_laufend->fertig) { a = oeffnen_laufend; oeffnen_laufend = NULL; }
        pthread_mutex_unlock(&oeffnen_m);
        if(a) {
            spieler_bereit(a->w, &a->st, a->dauer_ms, a->cpu_ms, 0);
            free(a);
        }
    }
    if(!wg) return;
    tvs_wg_status_t st;
    hal->video->status(wg, &st);
    if(st.zustand != wg_zustand) {
        if(st.zustand == TVS_WG_ENDE)
            tvs_ereignis("wiedergabe", "{\"ereignis\":\"ende\",\"datei\":\"%s\",\"position_ms\":%ld,\"bilder\":%ld,\"verworfen\":%ld,"
                         "\"ton_rahmen\":%ld,\"fehler\":\"%s\",\"detail\":\"%s\"}",
                         tvs_json(dateiname(spieler_datei)), st.position_ms, st.bilder, st.verworfen, st.ton_rahmen, st.fehler,
                         tvs_json(st.detail));
        wg_zustand = st.zustand;
    }
    if(st.fehler[0] && !wg_fehler_gemeldet) {
        wg_fehler_gemeldet = 1;
        tvs_ereignis("wiedergabe", "{\"ereignis\":\"fehler\",\"datei\":\"%s\",\"fehler\":\"%s\",\"detail\":\"%s\"}",
                     tvs_json(dateiname(spieler_datei)), st.fehler, tvs_json(st.detail));
    }
    wg_anzeige(&st);
    unsigned long jetzt = tvs_uptime_ms();
    /* Testeingriff (Emulator): Darstellungsstufe waehrend der Wiedergabe wechseln, einmal je Wiedergabe nach 4 s.
     * Belegt, dass ein Stufenwechsel den Film weder neu startet noch die Position verliert. */
    static tvs_wiedergabe_t *gewechselt_fuer;
    if(gewechselt_fuer != wg && st.position_ms > 4000 && st.zustand == TVS_WG_LAEUFT && hal->bsp &&
       tvs_eingriff_hat(hal->bsp->testeingriff(), "stufe-im-spieler")) {
        gewechselt_fuer = wg;
        tvs_ereignis("testeingriff", "{\"art\":\"stufe-im-spieler\",\"position_ms\":%ld,\"stufe\":%d}", st.position_ms, stufe);
        setze_stufe(stufe > 0 ? stufe - 1 : 1, "testeingriff", 0);
    }
    if(jetzt - wg_mess_zeit >= 2000) {
        long cpu = cpu_ticks();
        long hz = sysconf(_SC_CLK_TCK);
        double prozent = (cpu >= 0 && wg_cpu_vorher >= 0 && hz > 0) ? 100.0 * (double)(cpu - wg_cpu_vorher) / (double)hz / ((double)(jetzt - wg_mess_zeit) / 1000.0) : -1;
        tvs_ereignis("wiedergabe_mess",
                     "{\"zustand\":\"%s\",\"position_ms\":%ld,\"dauer_ms\":%ld,\"bilder\":%ld,\"verworfen\":%ld,\"ton_rahmen\":%ld,"
                     "\"cpu_prozent\":%.1f,\"rss_kb\":%ld,\"breite\":%d,\"hoehe\":%d,\"untertitel\":%ld,\"untertitel_bilder\":%ld,"
                     "\"mem_total_kb\":%ld,\"mem_avail_kb\":%ld}",
                     zustand_name(st.zustand), st.position_ms, st.dauer_ms, st.bilder, st.verworfen, st.ton_rahmen, prozent, tvs_rss_kb(),
                     st.breite, st.hoehe, st.untertitel, st.untertitel_bilder, meminfo("MemTotal"), meminfo("MemAvailable"));
        wg_mess_zeit = jetzt;
        wg_cpu_vorher = cpu;
    }
}

static void spieler_verlassen(void)
{
    if(oeffnen_laufend) {
        /* Noch beim Oeffnen: Der Faden schliesst die Wiedergabe selbst, sobald er fertig ist. */
        pthread_mutex_lock(&oeffnen_m);
        if(oeffnen_laufend->fertig) {
            if(oeffnen_laufend->w) hal->video->schliesse(oeffnen_laufend->w);
            free(oeffnen_laufend);
        } else {
            oeffnen_laufend->verworfen = 1;
        }
        oeffnen_laufend = NULL;
        pthread_mutex_unlock(&oeffnen_m);
        tvs_ereignis("wiedergabe", "{\"ereignis\":\"oeffnen_verworfen\",\"datei\":\"%s\"}", tvs_json(dateiname(spieler_datei)));
    }
    tvs_stillstand_wiedergabe(NULL, NULL);
    if(wg) {
        tvs_wg_status_t st;
        hal->video->status(wg, &st);
        tvs_taetigkeit("medien_schliessen", "");
        hal->video->schliesse(wg);
        tvs_taetigkeit(NULL, NULL);
        tvs_ereignis("wiedergabe", "{\"ereignis\":\"beendet\",\"datei\":\"%s\",\"position_ms\":%ld,\"bilder\":%ld,\"verworfen\":%ld}",
                     tvs_json(dateiname(spieler_datei)), st.position_ms, st.bilder, st.verworfen);
    }
    wg = NULL;
    wg_bild = wg_status = NULL;
    free(wg_puffer);
    wg_puffer = NULL;
}

static int spieler_taste(tvs_taste_t t)
{
    if(spieler_von_tv && (t == TVS_TASTE_SEITE_VOR || t == TVS_TASTE_SEITE_ZURUECK)) {
        tv_programm_wechsel(t == TVS_TASTE_SEITE_VOR ? 1 : -1);   /* Programm +/- im laufenden Bild */
        return 1;
    }
    if(!wg) return 0;
    tvs_wg_status_t st;
    hal->video->status(wg, &st);
    const char *was = NULL;
    switch(t) {
        case TVS_TASTE_OK:
        case TVS_TASTE_WIEDERGABE:
            if(st.zustand == TVS_WG_LAEUFT) { hal->video->pause(wg, 1); was = "pause"; }
            else if(st.zustand == TVS_WG_ENDE) { hal->video->stopp(wg); hal->video->pause(wg, 0); was = "neu"; }
            else { hal->video->pause(wg, 0); was = "weiter"; }
            break;
        case TVS_TASTE_STOPP:
        case TVS_TASTE_RUNTER: hal->video->stopp(wg); was = "stopp"; break;
        case TVS_TASTE_LINKS: hal->video->suche(wg, -10000); was = "zurueck_10s"; break;
        case TVS_TASTE_RECHTS: hal->video->suche(wg, 10000); was = "vor_10s"; break;
        default: return 0;
    }
    tvs_ereignis("wiedergabe", "{\"ereignis\":\"%s\",\"datei\":\"%s\",\"position_ms\":%ld}", was,
                 tvs_json(dateiname(spieler_datei)), st.position_ms);
    return 1;
}
static void zur_thek(void)
{
    if(spieler_von_tv) { spieler_von_tv = 0; wechsle(&A_SENDER, 0); }
    else wechsle(&A_THEK, thek_fokus);
}
static const ansicht_t A_SPIELER = { "spieler", "mediathek", spieler_baue, NULL, NULL, zur_thek, spieler_takt, spieler_verlassen, 0,
                                     spieler_taste };

/* ---------- Fernsehen und Radio ---------- */
#include "fernsehen.c"

/* ---------- Netzwerk ---------- */
static lv_obj_t *netz_info[8];
static tvs_netzstatus_t netz_alt;
static int netz_gemeldet, netz_auftrag_laeuft;
static char netz_auftrag_art[12];
static tvs_netzkonfig_t netz_neu;       /* bearbeitete Einstellung, wirkt erst mit Uebernehmen */
static int edit_feld = -1, edit_oktett, edit_wert[4];

static char *netz_feld(int i) { return i == 1 ? netz_neu.ipv4 : i == 3 ? netz_neu.gateway : netz_neu.dns; }

static void netz_elemente(void)
{
    char t[96];
    snprintf(t, sizeof(t), "%s: %s", tx("netz_modus"), tx(netz_neu.statisch ? "netz_statisch" : "netz_dhcp"));
    setze_element(0, t);
    for(int i = 1; i <= 4; i++) {
        const char *name = i == 1 ? tx("adresse") : i == 2 ? tx("netz_praefix") : i == 3 ? tx("gateway") : tx("dns");
        if(i == 2) snprintf(t, sizeof(t), "%s: /%d", name, netz_neu.praefix);
        else if(edit_feld == i)
            snprintf(t, sizeof(t), "%s: %s%d%s.%s%d%s.%s%d%s.%s%d%s", name, edit_oktett == 0 ? "[" : "", edit_wert[0], edit_oktett == 0 ? "]" : "",
                     edit_oktett == 1 ? "[" : "", edit_wert[1], edit_oktett == 1 ? "]" : "", edit_oktett == 2 ? "[" : "", edit_wert[2],
                     edit_oktett == 2 ? "]" : "", edit_oktett == 3 ? "[" : "", edit_wert[3], edit_oktett == 3 ? "]" : "");
        else snprintf(t, sizeof(t), "%s: %s", name, netz_feld(i)[0] ? netz_feld(i) : "-");
        setze_element(i, t);
        if(i < anzahl) {
            if(netz_neu.statisch) lv_obj_remove_state(elemente[i], LV_STATE_DISABLED);
            else lv_obj_add_state(elemente[i], LV_STATE_DISABLED);
            lv_obj_set_style_opa(elemente[i], netz_neu.statisch ? LV_OPA_COVER : 120, 0);
        }
    }
}

static void netz_fuelle(void)
{
    tvs_netzstatus_t s;
    if(!hal->netz || hal->netz->status(&s) != 0) memset(&s, 0, sizeof(s));
    const char *zustand = !s.vorhanden ? tx("fehlt") : s.verbunden ? tx("verbunden") : s.verbindung ? tx("ohne_adresse") : tx("getrennt");
    if(netz_info[0]) {
        lv_label_set_text_fmt(netz_info[1], "%s: %s (%s)", tx("status"), zustand, s.dhcp ? "DHCP" : tx("netz_statisch"));
        if(s.ipv4[0]) lv_label_set_text_fmt(netz_info[2], "%s: %s/%d", tx("adresse"), s.ipv4, s.praefix);
        else lv_label_set_text_fmt(netz_info[2], "%s: -", tx("adresse"));
        lv_label_set_text_fmt(netz_info[3], "%s: %s  %s: %s", tx("gateway"), s.gateway[0] ? s.gateway : "-", tx("dns"), s.dns[0] ? s.dns : "-");
        lv_label_set_text_fmt(netz_info[4], "%s: %s", tx("mac"), s.mac[0] ? s.mac : "-");
    }
    if(!netz_gemeldet || s.verbunden != netz_alt.verbunden || s.verbindung != netz_alt.verbindung || strcmp(s.ipv4, netz_alt.ipv4) ||
       strcmp(s.gateway, netz_alt.gateway) || s.dhcp != netz_alt.dhcp) {
        tvs_ereignis("netz", "{\"schnittstelle\":\"%s\",\"art\":\"%s\",\"vorhanden\":%d,\"verbindung\":%d,\"verbunden\":%d,\"dhcp\":%d,"
                     "\"ipv4\":\"%s\",\"praefix\":%d,\"gateway\":\"%s\",\"dns\":\"%s\",\"mac\":\"%s\"}",
                     tvs_json(s.schnittstelle), s.art, s.vorhanden, s.verbindung, s.verbunden, s.dhcp, s.ipv4, s.praefix, s.gateway,
                     tvs_json(s.dns), s.mac);
        netz_alt = s;
        netz_gemeldet = 1;
    }
    if(netz_auftrag_laeuft && hal->netz) {
        char erg[512];
        int laeuft = hal->netz->auftrag(erg, sizeof(erg));
        if(!laeuft) {
            netz_auftrag_laeuft = 0;
            int fehler = strstr(erg, "=fehler") != NULL;
            char json[640] = "", *rest = erg, *z;
            while((z = strsep(&rest, "\n"))) {
                char *gl = strchr(z, '=');
                if(!gl) continue;
                *gl = 0;
                char teil[200];
                snprintf(teil, sizeof(teil), "%s\"%s\":\"%s\"", json[0] ? "," : "", tvs_json(z), tvs_json(gl + 1));
                strncat(json, teil, sizeof(json) - strlen(json) - 1);
                *gl = '=';
            }
            tvs_ereignis("netz_auftrag", "{\"art\":\"%s\",\"ok\":%d,\"schritte\":{%s}}", netz_auftrag_art, !fehler, json);
            /* Ergebnis lesbar zeigen: Zeilen mit Haken oder Kreuz */
            char text[600] = "";
            tvs_lies_datei("/run/tvs/netz-auftrag", erg, sizeof(erg));
            rest = erg;
            while((z = strsep(&rest, "\n"))) {
                if(!*z) continue;
                char *gl = strchr(z, '=');
                if(!gl) continue;
                *gl++ = 0;
                char *d = strchr(gl, ' ');
                char teil[160];
                snprintf(teil, sizeof(teil), "%s%s %s%s%s", text[0] ? "\n" : "",
                         !strncmp(gl, "ok", 2) ? "\xE2\x9C\x93" : !strncmp(gl, "fehler", 6) ? "\xE2\x9C\x97" : "-", z, d ? ":" : "", d ? d : "");
                strncat(text, teil, sizeof(text) - strlen(text) - 1);
            }
            if(netz_info[6]) setze_text(netz_info[6], text);
            if(netz_info[5]) setze_text(netz_info[5], tx(fehler ? "netz_fehler" : "netz_ok"));
        }
    }
}

static void netz_baue(lv_obj_t *inhalt)
{
    lv_obj_t *z = lv_obj_create(inhalt);
    lv_obj_remove_style_all(z);
    lv_obj_set_size(z, LV_PCT(100), LV_PCT(100));
    lv_obj_set_flex_flow(z, LV_FLEX_FLOW_ROW);
    lv_obj_set_style_pad_column(z, 28, 0);
    lv_obj_t *links = raster(z, 1);
    lv_obj_set_size(links, LV_PCT(46), LV_PCT(100));
    lv_obj_set_style_pad_row(links, 10, 0);
    int h = einst->schrift_gross ? 62 : 52;
    for(int i = 0; i < 7; i++) element(links, "", LV_PCT(100), h);
    setze_element(5, tx("netz_uebernehmen"));
    setze_element(6, tx("netz_pruefen"));
    lv_obj_t *rechts = raster(z, 1);
    lv_obj_set_size(rechts, LV_PCT(52), LV_PCT(100));
    lv_obj_set_style_pad_row(rechts, 4, 0);
    memset(netz_info, 0, sizeof(netz_info));
    tvs_netzstatus_t alle[6];
    int n = hal->netz && hal->netz->liste ? hal->netz->liste(alle, 6) : 0;
    char t[200] = "";
    for(int i = 0; i < n; i++) {
        char teil[64];
        snprintf(teil, sizeof(teil), "%s%s (%s, %s)", i ? ", " : "", alle[i].schnittstelle, alle[i].art,
                 alle[i].verbindung ? tx("verbunden") : tx("getrennt"));
        strncat(t, teil, sizeof(t) - strlen(t) - 1);
    }
    netz_info[0] = zeile(rechts, tx("schnittstellen_netz"), n ? t : "-");
    for(int i = 1; i < 5; i++) netz_info[i] = zeile(rechts, "", "");
    netz_info[5] = zeile(rechts, "", "");
    netz_info[6] = zeile(rechts, "", "");
    char json[600] = "";
    for(int i = 0; i < n; i++) {
        char teil[160];
        snprintf(teil, sizeof(teil), "%s{\"name\":\"%s\",\"art\":\"%s\",\"verbindung\":%d,\"ipv4\":\"%s\",\"mac\":\"%s\"}", i ? "," : "",
                 tvs_json(alle[i].schnittstelle), alle[i].art, alle[i].verbindung, alle[i].ipv4, alle[i].mac);
        strncat(json, teil, sizeof(json) - strlen(json) - 1);
    }
    tvs_ereignis("netz_schnittstellen", "{\"anzahl\":%d,\"liste\":[%s]}", n, json);
    netz_neu = einst->netz;
    /* Fuer den Wechsel auf statisch die aktuelle DHCP-Zuweisung als Vorschlag nehmen. */
    if(!netz_neu.ipv4[0]) {
        tvs_netzstatus_t s;
        if(hal->netz && hal->netz->status(&s) == 0 && s.ipv4[0]) {
            snprintf(netz_neu.ipv4, sizeof(netz_neu.ipv4), "%s", s.ipv4);
            snprintf(netz_neu.gateway, sizeof(netz_neu.gateway), "%s", s.gateway);
            snprintf(netz_neu.dns, sizeof(netz_neu.dns), "%.15s", s.dns);
            if(s.praefix) netz_neu.praefix = s.praefix;
        }
    }
    edit_feld = -1;
    netz_gemeldet = 0;
    netz_elemente();
    netz_fuelle();
}

static void netz_starte(const char *art, int r)
{
    snprintf(netz_auftrag_art, sizeof(netz_auftrag_art), "%s", art);
    netz_auftrag_laeuft = r == 0;
    if(netz_info[5]) setze_text(netz_info[5], tx(r == 0 ? "netz_laeuft" : "netz_belegt"));
    if(netz_info[6]) setze_text(netz_info[6], "");
    tvs_ereignis("netz_auftrag_start", "{\"art\":\"%s\",\"gestartet\":%d}", art, r == 0);
}

static void netz_ok(int i)
{
    if(i >= 1 && i <= 4 && i != 2 && netz_neu.statisch) {
        edit_feld = i;
        edit_oktett = 0;
        unsigned a = 0, b = 0, c = 0, d = 0;
        if(sscanf(netz_feld(i), "%u.%u.%u.%u", &a, &b, &c, &d) != 4) a = b = c = d = 0;
        edit_wert[0] = (int)a; edit_wert[1] = (int)b; edit_wert[2] = (int)c; edit_wert[3] = (int)d;
        netz_elemente();
        setze_hinweis(tx("hilfe_ip"));
        zeige_fokus();
        tvs_ereignis("netz_eingabe", "{\"feld\":%d,\"stelle\":0,\"wert\":\"%d.%d.%d.%d\",\"beginn\":1}", i, edit_wert[0], edit_wert[1],
                     edit_wert[2], edit_wert[3]);
        return;
    }
    if(i == 0) { netz_neu.statisch = !netz_neu.statisch; netz_elemente(); zeige_fokus(); return; }
    if(i == 5) {
        if(netz_neu.statisch && (!tvs_ipv4_gueltig(netz_neu.ipv4) || !tvs_ipv4_gueltig(netz_neu.gateway))) {
            if(netz_info[5]) setze_text(netz_info[5], tx("netz_ungueltig"));
            tvs_ereignis("netz_auftrag_start", "{\"art\":\"setzen\",\"gestartet\":0,\"grund\":\"ungueltig\"}");
            return;
        }
        einst->netz = netz_neu;
        speichere("netz.modus", netz_neu.statisch ? "statisch" : "dhcp");
        netz_starte(netz_neu.statisch ? "statisch" : "dhcp", hal->netz ? hal->netz->setze(&netz_neu) : -1);
    } else if(i == 6) {
        netz_starte("diagnose", hal->netz ? hal->netz->diagnose() : -1);
    }
}

static void netz_wert(int i, int r)
{
    if(i == 0) netz_neu.statisch = !netz_neu.statisch;
    else if(i == 2 && netz_neu.statisch) { netz_neu.praefix += r; if(netz_neu.praefix < 1) netz_neu.praefix = 1; if(netz_neu.praefix > 32) netz_neu.praefix = 32; }
    else return;
    netz_elemente();
    zeige_fokus();
}

/* Adresseingabe: links/rechts waehlen die Stelle, hoch/runter aendern um 1, Programm um 10. */
static int netz_taste(tvs_taste_t t)
{
    if(edit_feld < 0) return 0;
    int *w = &edit_wert[edit_oktett];
    switch(t) {
        case TVS_TASTE_LINKS: if(edit_oktett > 0) edit_oktett--; break;
        case TVS_TASTE_RECHTS: if(edit_oktett < 3) edit_oktett++; break;
        case TVS_TASTE_HOCH: *w = (*w + 1) % 256; break;
        case TVS_TASTE_RUNTER: *w = (*w + 255) % 256; break;
        case TVS_TASTE_SEITE_VOR: *w = (*w + 10) % 256; break;
        case TVS_TASTE_SEITE_ZURUECK: *w = (*w + 246) % 256; break;
        case TVS_TASTE_OK:
            snprintf(netz_feld(edit_feld), 16, "%d.%d.%d.%d", edit_wert[0], edit_wert[1], edit_wert[2], edit_wert[3]);
            tvs_ereignis("netz_eingabe", "{\"feld\":%d,\"wert\":\"%s\"}", edit_feld, netz_feld(edit_feld));
            edit_feld = -1;
            setze_hinweis(tx("hilfe_netz"));
            break;
        case TVS_TASTE_ZURUECK: edit_feld = -1; setze_hinweis(tx("hilfe_netz")); break;
        default: return 1;
    }
    netz_elemente();
    if(edit_feld >= 0)
        tvs_ereignis("netz_eingabe", "{\"feld\":%d,\"stelle\":%d,\"wert\":\"%d.%d.%d.%d\"}", edit_feld, edit_oktett, edit_wert[0],
                     edit_wert[1], edit_wert[2], edit_wert[3]);
    return 1;
}
static void zur_start_netz(void) { wechsle(&A_START, S_NETZ); }
static const ansicht_t A_NETZ = { "netzwerk", "netzwerk", netz_baue, netz_ok, netz_wert, zur_start_netz, netz_fuelle, NULL, 1, netz_taste };

/* ---------- Einstellungen ---------- */
static void speichere(const char *schluessel, const char *wert)
{
    int gespeichert = tvs_einstellungen_speichere(hal->speicher, einst) == 0;
    int bestaendig = gespeichert && hal->speicher->bestaendig();
    tvs_ereignis("einstellung", "{\"schluessel\":\"%s\",\"wert\":\"%s\",\"gespeichert\":%d,\"bestaendig\":%d}",
                 schluessel, tvs_json(wert), gespeichert, bestaendig);
}

static void einst_texte(void)
{
    char t[128];
    snprintf(t, sizeof(t), "%s: %s", tx("sprache"), tvs_sprache_name(einst->sprache));
    setze_element(0, t);
    snprintf(t, sizeof(t), "%s: %s", tx("schrift"), tx(einst->schrift_gross ? "schrift_gross" : "schrift_normal"));
    setze_element(1, t);
    snprintf(t, sizeof(t), "%s: %d %%", tx("lautstaerke"), einst->lautstaerke);
    setze_element(2, t);
    if(einst->darstellung == TVS_DARSTELLUNG_AUTO)
        snprintf(t, sizeof(t), "%s: %s (%s)", tx("darstellung"), tx("darstellung_auto"), tx(TVS_DARSTELLUNG_NAMEN[stufe]));
    else
        snprintf(t, sizeof(t), "%s: %s%s", tx("darstellung"), tx(TVS_DARSTELLUNG_NAMEN[einst->darstellung]),
                 einst->darstellung > hoechste ? tx("darstellung_nicht_moeglich") : "");
    setze_element(3, t);
    setze_element(4, tx("update"));
}
static void einst_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 1);
    int h = einst->schrift_gross ? 84 : 72;
    lv_obj_set_style_pad_row(r, 14, 0);
    for(int i = 0; i < 5; i++) element(r, "", 860, h);
    einst_texte();
    if(hal->speicher && !hal->speicher->bestaendig()) {
        lv_obj_t *l = lv_label_create(r);
        setze_text(l, tx("nicht_gespeichert"));
    }
}
static void einst_wert(int i, int richtung)
{
    const char *schluessel = "";
    char wert[16];
    int neu_bauen = 0;
    if(i == 0) {
        einst->sprache = (tvs_sprache_t)((einst->sprache + TVS_SPRACHE_ANZAHL + richtung) % TVS_SPRACHE_ANZAHL);
        tvs_texte_sprache(einst->sprache);
        schluessel = "sprache";
        snprintf(wert, sizeof(wert), "%s", tvs_sprache_kuerzel(einst->sprache));
        neu_bauen = 1;
    } else if(i == 1) {
        einst->schrift_gross = !einst->schrift_gross;
        schriften_laden();
        schluessel = "schrift";
        snprintf(wert, sizeof(wert), "%s", einst->schrift_gross ? "gross" : "normal");
        neu_bauen = 1;
    } else if(i == 2) {
        int v = einst->lautstaerke + richtung * 10;
        einst->lautstaerke = v < 0 ? 0 : v > 100 ? 100 : v;
        schluessel = "lautstaerke";
        snprintf(wert, sizeof(wert), "%d", einst->lautstaerke);
    } else if(i == 3) {
        /* auto, flach, glas, milchglas, raum; nur bis zur hoechsten Stufe, die die Engine kann */
        int d = einst->darstellung + 1 + richtung;      /* 0 = auto */
        int n = hoechste + 2;
        d = (d % n + n) % n;
        einst->darstellung = d - 1;
        schluessel = "darstellung";
        snprintf(wert, sizeof(wert), "%s", einst->darstellung < 0 ? "auto" : TVS_DARSTELLUNG_NAMEN[einst->darstellung]);
        speichere(schluessel, wert);
        setze_stufe(einst->darstellung < 0 ? (einst->gemessen >= 0 ? einst->gemessen : hoechste) : einst->darstellung,
                    einst->darstellung < 0 ? "auto" : "fest", 0);
        return;
    } else {
        return;
    }
    speichere(schluessel, wert);
    if(neu_bauen) wechsle(&A_EINST, i);
    else einst_texte();
}
static void einst_ok(int i)
{
    if(i == 4) { wechsle(&A_UPDATE, 0); return; }
    einst_wert(i, 1);
}
static void zur_start_einst(void) { wechsle(&A_START, S_EINST); }
static const ansicht_t A_EINST = { "einstellungen", "einstellungen", einst_baue, einst_ok, einst_wert, zur_start_einst, NULL, NULL, 1, NULL };

/* ---------- Aktualisierung ---------- */
static lv_obj_t *upd_zeilen[6];
static char upd_phase[16];
static unsigned long upd_fertig_zeit;
static void upd_fuelle(void)
{
    tvs_updatestatus_t s;
    if(!hal->update || !hal->update->lage || hal->update->lage(&s) != 0) {
        if(upd_zeilen[0]) setze_text(upd_zeilen[0], hal->update ? tx(hal->update->status()) : "-");
        return;
    }
    char t[160];
    snprintf(t, sizeof(t), "%s %s, %s %s", tx("partition"), s.aktiv, tx("version"), s.version[0] ? s.version : "-");
    setze_text(upd_zeilen[0], t);
    if(s.rueckfall == 2) snprintf(t, sizeof(t), "%s", tx("update_rueckfall_wache"));
    else if(s.rueckfall) snprintf(t, sizeof(t), "%s %s", tx("update_rueckfall"), s.rueckfall_version);
    else if(s.probe[0]) snprintf(t, sizeof(t), "%s %s (%d)", tx("update_probe"), s.probe, s.probe_rest);
    else snprintf(t, sizeof(t), "%s: %s %s", tx("update_inaktiv"), tx("partition"), s.inaktiv);
    setze_text(upd_zeilen[1], t);
    if(s.medium == 1) snprintf(t, sizeof(t), "%s: %s, %lld MB", tx("update_medium"), s.medium_version, s.medium_bytes >> 20);
    else snprintf(t, sizeof(t), "%s: %s", tx("update_medium"), tx(s.medium < 0 ? "update_medium_ungueltig" : "update_kein_medium"));
    setze_text(upd_zeilen[2], t);
    if(s.phase[0]) {
        if(!strcmp(s.phase, "fehler")) snprintf(t, sizeof(t), "%s: %s", tx("update_fehler"), tx(s.grund[0] ? s.grund : "update_abbruch"));
        else snprintf(t, sizeof(t), "%s %d %%", tx(!strcmp(s.phase, "pruefen") ? "update_pruefen" : !strcmp(s.phase, "schreiben") ? "update_schreiben"
                                         : !strcmp(s.phase, "kontrolle") ? "update_kontrolle" : "update_fertig"), s.fortschritt);
        setze_text(upd_zeilen[3], t);
    }
    if(strcmp(s.phase, upd_phase) || (!strcmp(s.phase, "schreiben") && s.fortschritt % 25 == 0)) {
        if(strcmp(s.phase, upd_phase))
            tvs_ereignis("update_phase", "{\"phase\":\"%s\",\"fortschritt\":%d,\"grund\":\"%s\",\"aktiv\":\"%s\",\"medium\":\"%s\"}",
                         s.phase, s.fortschritt, s.grund, s.aktiv, tvs_json(s.medium_version));
        snprintf(upd_phase, sizeof(upd_phase), "%s", s.phase);
    }
    /* Nach erfolgreichem Schreiben kontrolliert neu starten; der Bootlader startet die neue Partition zur Probe. */
    if(!strcmp(s.phase, "fertig")) {
        unsigned long jetzt = tvs_uptime_ms();
        if(!upd_fertig_zeit) upd_fertig_zeit = jetzt;
        else if(jetzt - upd_fertig_zeit > 3000) {
            upd_fertig_zeit = 0;
            neu_starten();
        }
    }
}
static void upd_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 1);
    lv_obj_set_style_pad_row(r, 8, 0);
    for(int i = 0; i < 4; i++) upd_zeilen[i] = zeile(r, "", "");
    element(r, tx("update_installieren"), 700, einst->schrift_gross ? 84 : 72);
    upd_phase[0] = 0;
    upd_fertig_zeit = 0;
    tvs_updatestatus_t s;
    if(hal->update && hal->update->lage && hal->update->lage(&s) == 0)
        tvs_ereignis("update_lage", "{\"aktiv\":\"%s\",\"version\":\"%s\",\"probe\":\"%s\",\"rueckfall\":%d,\"medium\":%d,\"medium_version\":\"%s\"}",
                     s.aktiv, tvs_json(s.version), s.probe, s.rueckfall, s.medium, tvs_json(s.medium_version));
    upd_fuelle();
}
static void upd_installieren(void)
{
    int r = hal->update && hal->update->installiere ? hal->update->installiere() : -1;
    tvs_ereignis("update_start", "{\"gestartet\":%d}", r == 0);
    wechsle(&A_UPDATE, 0);
}
static void upd_ok(int i)
{
    (void)i;
    tvs_updatestatus_t s;
    if(!hal->update || !hal->update->lage || hal->update->lage(&s) != 0 || s.medium != 1 || s.probe[0] ||
       !strcmp(s.phase, "pruefen") || !strcmp(s.phase, "schreiben") || !strcmp(s.phase, "kontrolle")) {
        tvs_ereignis("update_start", "{\"gestartet\":0,\"grund\":\"nicht_moeglich\"}");
        return;
    }
    frage("frage_update", upd_installieren, 0);
}
static void zur_einst_upd(void) { wechsle(&A_EINST, 4); }
static const ansicht_t A_UPDATE = { "aktualisierung", "update", upd_baue, upd_ok, NULL, zur_einst_upd, upd_fuelle, NULL, 1, NULL };

/* ---------- System ---------- */
static long meminfo(const char *feld)
{
    FILE *f = fopen("/proc/meminfo", "r");
    char zeile_[128], name[64];
    long kb = -1, v;
    while(f && fgets(zeile_, sizeof(zeile_), f))
        if(sscanf(zeile_, "%63[^:]: %ld", name, &v) == 2 && !strcmp(name, feld)) { kb = v; break; }
    if(f) fclose(f);
    return kb;
}
static void system_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 1);
    lv_obj_add_flag(r, LV_OBJ_FLAG_SCROLLABLE);
    lv_obj_set_style_pad_row(r, 6, 0);
    rollbereich = r;
    char t[160];
    struct utsname u;
    uname(&u);
    tvs_updatestatus_t us;
    int ab = hal->update && hal->update->lage && hal->update->lage(&us) == 0;
    snprintf(t, sizeof(t), "%s%s%s", ab ? us.version : TVS_VERSION, ab ? ", " : "", ab ? us.aktiv : "");
    zeile(r, tx("version"), t);
    snprintf(t, sizeof(t), "%s (%s)", tvs_profil_wert(hal->profil, "name", "?"), tvs_profil_wert(hal->profil, "klasse", "?"));
    zeile(r, tx("profil"), t);
    zeile(r, tx("modus"), tx(wiederherstellung() ? "wiederherstellung" : "normal"));
    zeile(r, tx("board"), hal->bsp ? hal->bsp->board() : "-");
    zeile(r, tx("prozessor"), hal->bsp ? hal->bsp->prozessor() : "-");
    snprintf(t, sizeof(t), "Linux %s (%s)", u.release, u.machine);
    zeile(r, "Kernel", t);
    snprintf(t, sizeof(t), "%lu s", tvs_uptime_ms() / 1000);
    zeile(r, tx("laufzeit"), t);
    snprintf(t, sizeof(t), "%ld / %ld MB", meminfo("MemAvailable") / 1024, meminfo("MemTotal") / 1024);
    zeile(r, tx("arbeitsspeicher"), t);
    snprintf(t, sizeof(t), "%ld MB", tvs_rss_kb() / 1024);
    zeile(r, tx("oberflaeche_speicher"), t);
    snprintf(t, sizeof(t), "%s (%s %s)", tx(TVS_DARSTELLUNG_NAMEN[stufe]), tx("darstellung_hoechste"), tx(TVS_DARSTELLUNG_NAMEN[hoechste]));
    zeile(r, tx("darstellung"), t);
    unsigned long long frei = 0, gesamt = 0;
    if(hal->speicher && hal->speicher->belegung(&frei, &gesamt) == 0)
        snprintf(t, sizeof(t), "%llu / %llu MB%s", frei >> 20, gesamt >> 20, hal->speicher->bestaendig() ? "" : " (tmpfs)");
    else
        snprintf(t, sizeof(t), "-");
    zeile(r, tx("datenspeicher"), t);
    zeile(r, tx("update"), hal->update ? tx(hal->update->status()) : "-");
    lv_obj_t *k = lv_label_create(r);
    lv_obj_add_style(k, &st_titel, 0);
    lv_obj_set_style_text_font(k, schrift ? schrift : LV_FONT_DEFAULT, 0);
    setze_text(k, tx("schnittstellen"));
    for(int i = 0; i < TVS_MODUL_ANZAHL; i++) {
        const tvs_modulstatus_t *m = &hal->status[i];
        snprintf(t, sizeof(t), "%s, %s%s%s", m->art[0] ? m->art : "-", tx(m->bereit ? "bereit" : "nicht_bereit"),
                 m->grund[0] ? ": " : "", m->grund);
        zeile(r, m->schnittstelle, t);
    }
    lv_obj_t *rt = lv_label_create(r);
    lv_obj_add_style(rt, &st_titel, 0);
    lv_obj_set_style_text_font(rt, schrift ? schrift : LV_FONT_DEFAULT, 0);
    setze_text(rt, tx("rechtliches"));
    zeile(r, tx("impressum"), tx("impressum_wert"));
    zeile(r, tx("datenschutz"), tx("datenschutz_wert"));
}
static void zur_start_system(void) { wechsle(&A_START, S_SYSTEM); }
static const ansicht_t A_SYSTEM = { "system", "system", system_baue, NULL, NULL, zur_start_system, NULL, NULL, 0, NULL };

/* ---------- Wiederherstellung ---------- */
static void wieder_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 1);
    element(r, tx("zuruecksetzen"), 820, 84);
    element(r, tx("neustart"), 820, 84);
    element(r, tx("ausschalten"), 820, 84);
}
static void zuruecksetzen(void)
{
    int ok = hal->speicher && hal->speicher->entferne("einstellungen.conf") == 0 && hal->speicher->entferne("einstellungen.alt") == 0;
    tvs_einstellungen_vorgabe(einst);
    tvs_texte_sprache(einst->sprache);
    schriften_laden();
    tvs_ereignis("zurueckgesetzt", "{\"ok\":%d}", ok);
    snprintf(meldung, sizeof(meldung), "%s", tx("zurueckgesetzt"));
    wechsle(&A_WIEDER, 0);
    meldung[0] = 0;
}
static void wieder_ok(int i)
{
    if(i == 0) frage("frage_zuruecksetzen", zuruecksetzen, 0);
    else if(i == 1) frage("frage_neustart", neu_starten, 1);
    else frage("frage_ausschalten", abschalten, 2);
}
static const ansicht_t A_WIEDER = { "wiederherstellung", "wiederherstellung", wieder_baue, wieder_ok, NULL, NULL, NULL, NULL, 1, NULL };

/* ---------- USB-Installationsmenue (dritter Boot-Modus "installer") ----------
 * Nutzt dieselben Bausteine wie die TV-Oberflaeche (Fernbedienung, Kacheln, Infozeilen). Die Bewertung kommt
 * aus der exportierten Kompatibilitaetstabelle (installer_logik.c), nicht aus hier nachgebauter Logik.
 * Die Installation bleibt auf unbekannten realen Geraeten gesperrt; nur das Emulatorprofil (installer_testziel=1)
 * erlaubt eine Simulation ohne Nachweis an echter Hardware. */
static tvs_kompat_t kompat;
static int kompat_geladen;              /* 0 noch nicht, 1 geladen, -1 Datei fehlt/leer */
static int erkannt_idx = -2;            /* -2 noch nicht geprueft, sonst Index oder -1 */

static const char *erk_modell(void) { return tvs_profil_wert(hal->profil, "modell", tvs_profil_wert(hal->profil, "name", "")); }
static int installer_testziel(void) { return (hal && hal->profil) ? tvs_profil_zahl(hal->profil, "installer_testziel", 0) : 0; }

static void kompat_laden(void)
{
    static char puffer[16384];
    if(kompat_geladen) return;
    if(tvs_lies_datei(KOMPAT_DATEI, puffer, sizeof(puffer)) == 0 && puffer[0]) {
        tvs_kompat_lies(&kompat, puffer);
        kompat_geladen = 1;
    } else {
        memset(&kompat, 0, sizeof(kompat));
        kompat_geladen = -1;
    }
    tvs_ereignis("installer_daten", "{\"datei\":\"%s\",\"geladen\":%d,\"geraete\":%d}", KOMPAT_DATEI, kompat_geladen, kompat.anzahl);
}

static int erkannt(void)
{
    kompat_laden();
    if(erkannt_idx == -2) erkannt_idx = tvs_kompat_finde(&kompat, erk_modell(), hal->bsp ? hal->bsp->prozessor() : "");
    return erkannt_idx;
}

enum { I_ERKENNEN, I_KOMPAT, I_PROFIL, I_INSTALLIEREN, I_DIAGNOSE, I_BEENDEN, INST_N };
static const char *const INST_EINTRAEGE[INST_N] = { "inst_erkennen", "inst_kompat", "inst_profil", "inst_installieren", "inst_diagnose", "inst_beenden" };
static void installer_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 1);
    for(int i = 0; i < INST_N; i++) element(r, tx(INST_EINTRAEGE[i]), 900, 84);
}

static void erkennen_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 0);
    char t[160];
    struct utsname u;
    uname(&u);
    zeile(r, tx("board"), hal->bsp ? hal->bsp->board() : "-");
    zeile(r, tx("prozessor"), hal->bsp ? hal->bsp->prozessor() : "-");
    zeile(r, tx("inst_modell"), erk_modell()[0] ? erk_modell() : tx("inst_unbekannt"));
    snprintf(t, sizeof(t), "Linux %s (%s)", u.release, u.machine);
    zeile(r, "Kernel", t);
    snprintf(t, sizeof(t), "%ld / %ld MB", meminfo("MemAvailable") / 1024, meminfo("MemTotal") / 1024);
    zeile(r, tx("arbeitsspeicher"), t);
    for(int i = 0; i < TVS_MODUL_ANZAHL; i++) {
        const tvs_modulstatus_t *m = &hal->status[i];
        snprintf(t, sizeof(t), "%s, %s", m->art[0] ? m->art : "-", tx(m->bereit ? "bereit" : "nicht_bereit"));
        zeile(r, m->schnittstelle, t);
    }
    tvs_ereignis("installer_erkennung", "{\"board\":\"%s\",\"prozessor\":\"%s\",\"modell\":\"%s\"}",
                 tvs_json(hal->bsp ? hal->bsp->board() : "-"), tvs_json(hal->bsp ? hal->bsp->prozessor() : "-"), tvs_json(erk_modell()));
}

static void kompat_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 0);
    int idx = erkannt();
    char grund[200];
    tvs_inst_entscheidung_t e = tvs_kompat_installentscheidung(&kompat, idx, installer_testziel(), grund, sizeof(grund));
    zeile(r, tx("inst_modell"), erk_modell()[0] ? erk_modell() : tx("inst_unbekannt"));
    if(idx >= 0) {
        zeile(r, tx("inst_geraet"), kompat.geraete[idx].id);
        zeile(r, tx("inst_einstufung"), kompat.geraete[idx].einstufung_text);
        zeile(r, "Boot", kompat.geraete[idx].boot);
    } else {
        zeile(r, tx("inst_einstufung"), tx("inst_unbekannt"));
    }
    zeile(r, tx("inst_ergebnis"), (e == TVS_INST_ERLAUBT_TEST) ? tx("inst_erlaubt_test") : tx("inst_gesperrt"));
    zeile(r, "", grund);
    tvs_ereignis("installer_kompat", "{\"idx\":%d,\"id\":\"%s\",\"einstufung\":\"%s\",\"entscheidung\":%d}",
                 idx, tvs_json(idx >= 0 ? kompat.geraete[idx].id : ""),
                 tvs_json(idx >= 0 ? kompat.geraete[idx].einstufung : "unbekannt"), e);
}

static void profil_baue(lv_obj_t *inhalt)
{
    lv_obj_t *r = raster(inhalt, 0);
    char t[160];
    kompat_laden();
    zeile(r, tx("inst_profil_titel"), kompat.profil_titel[0] ? kompat.profil_titel : "-");
    snprintf(t, sizeof(t), "%lld MB", kompat.profil_flash / (1024 * 1024));
    zeile(r, tx("inst_bedarf_flash"), t);
    snprintf(t, sizeof(t), "%lld MB", kompat.profil_ram / (1024 * 1024));
    zeile(r, tx("inst_bedarf_ram"), t);
    unsigned long long frei = 0, gesamt = 0;
    if(hal->speicher && hal->speicher->belegung(&frei, &gesamt) == 0)
        snprintf(t, sizeof(t), "%llu / %llu MB", frei >> 20, gesamt >> 20);
    else
        snprintf(t, sizeof(t), "-");
    zeile(r, tx("datenspeicher"), t);
    snprintf(t, sizeof(t), "%ld MB", meminfo("MemTotal") / 1024);
    zeile(r, tx("arbeitsspeicher"), t);
}

static void installer_simulieren(void)
{
    tvs_ereignis("installer_install", "{\"status\":\"simulation\",\"geltung\":\"kein Nachweis an echter Hardware\"}");
    snprintf(meldung, sizeof(meldung), "%s", tx("inst_sim_fertig"));
    wechsle(&A_INSTALLER, I_INSTALLIEREN);
    meldung[0] = 0;
}

static void diagnose_speichern(void)
{
    int idx = erkannt();
    struct utsname u;
    uname(&u);
    char text[1200];
    int n = snprintf(text, sizeof(text),
        "{\"werkzeug\":\"usb-installer-v1\",\"version\":\"%s\",\"board\":\"%s\",\"prozessor\":\"%s\","
        "\"kernel\":\"%s %s\",\"modell\":\"%s\",\"erkannt\":\"%s\",\"einstufung\":\"%s\","
        "\"ram_total_mb\":%ld,\"profil_flash_mb\":%lld,\"profil_ram_mb\":%lld}\n",
        TVS_VERSION, tvs_json(hal->bsp ? hal->bsp->board() : "-"), tvs_json(hal->bsp ? hal->bsp->prozessor() : "-"),
        u.sysname, u.release, tvs_json(erk_modell()),
        tvs_json(idx >= 0 ? kompat.geraete[idx].id : "unbekannt"),
        tvs_json(idx >= 0 ? kompat.geraete[idx].einstufung : "unbekannt"),
        meminfo("MemTotal") / 1024, kompat.profil_flash / (1024 * 1024), kompat.profil_ram / (1024 * 1024));
    int ok = hal->speicher && n > 0 && n < (int)sizeof(text) && hal->speicher->schreibe_atomar("diagnose.json", text) == 0;
    const char *ort = hal->speicher ? hal->speicher->datenpfad() : "-";
    tvs_ereignis("installer_diagnose", "{\"ok\":%d,\"datei\":\"diagnose.json\",\"ort\":\"%s\",\"bytes\":%d}", ok, tvs_json(ort), n);
    snprintf(meldung, sizeof(meldung), "%s %s", tx(ok ? "inst_diag_ok" : "inst_diag_fehler"), ok ? ort : "");
    wechsle(&A_INSTALLER, I_DIAGNOSE);
    meldung[0] = 0;
}

static void installer_ok(int i)
{
    switch(i) {
        case I_ERKENNEN: wechsle(&A_INST_ERKENNEN, 0); break;
        case I_KOMPAT: erkannt_idx = -2; wechsle(&A_INST_KOMPAT, 0); break;
        case I_PROFIL: wechsle(&A_INST_PROFIL, 0); break;
        case I_INSTALLIEREN: {
            int idx = erkannt();
            char grund[200];
            tvs_inst_entscheidung_t e = tvs_kompat_installentscheidung(&kompat, idx, installer_testziel(), grund, sizeof(grund));
            tvs_ereignis("installer_install_pruefung", "{\"entscheidung\":%d,\"testumgebung\":%d,\"grund\":\"%s\"}",
                         e, installer_testziel(), tvs_json(grund));
            if(e == TVS_INST_ERLAUBT_TEST) {
                frage("inst_frage_installieren", installer_simulieren, I_INSTALLIEREN);
            } else {
                snprintf(meldung, sizeof(meldung), "%s", grund);
                wechsle(&A_INSTALLER, I_INSTALLIEREN);
                meldung[0] = 0;
            }
            break;
        }
        case I_DIAGNOSE: diagnose_speichern(); break;
        case I_BEENDEN: frage("frage_ausschalten", abschalten, I_BEENDEN); break;
        default: break;
    }
}

static void zur_installer(void) { wechsle(&A_INSTALLER, 0); }
static const ansicht_t A_INSTALLER = { "installer", "installer", installer_baue, installer_ok, NULL, NULL, NULL, NULL, 1, NULL };
static const ansicht_t A_INST_ERKENNEN = { "installer_erkennen", "inst_erkennen", erkennen_baue, NULL, NULL, zur_installer, NULL, NULL, 0, NULL };
static const ansicht_t A_INST_KOMPAT = { "installer_kompat", "inst_kompat", kompat_baue, NULL, NULL, zur_installer, NULL, NULL, 0, NULL };
static const ansicht_t A_INST_PROFIL = { "installer_profil", "inst_profil", profil_baue, NULL, NULL, zur_installer, NULL, NULL, 0, NULL };

/* ---------- Steuerung ---------- */
static void bewege(int dx, int dy)
{
    int sp = aktuell->spalten;
    if(!anzahl || sp <= 0) return;
    int neu = fokus;
    if(dx < 0 && fokus % sp > 0) neu = fokus - 1;
    if(dx > 0 && fokus % sp < sp - 1 && fokus + 1 < anzahl) neu = fokus + 1;
    if(dy < 0 && fokus - sp >= 0) neu = fokus - sp;
    if(dy > 0 && fokus + sp < anzahl) neu = fokus + sp;
    if(neu != fokus) {
        fokus = neu;
        zeige_fokus();
    }
}

static void blaettere(int richtung)
{
    if(rollbereich) {
        lv_obj_scroll_by_bounded(rollbereich, 0, -richtung * (lv_obj_get_height(rollbereich) / 2), LV_ANIM_OFF);
        lv_obj_update_layout(rollbereich);
        tvs_ereignis("blaettern", "{\"ansicht\":\"%s\",\"y\":%d,\"rest\":%d}", aktuell->name,
                     (int)lv_obj_get_scroll_y(rollbereich), (int)lv_obj_get_scroll_bottom(rollbereich));
    } else if(aktuell->spalten == 1 && anzahl) {
        int neu = fokus + richtung * 4;
        neu = neu < 0 ? 0 : neu >= anzahl ? anzahl - 1 : neu;
        if(neu != fokus) { fokus = neu; zeige_fokus(); }
    }
}

void tvs_oberflaeche_taste(tvs_taste_t t)
{
    tvs_ereignis("taste", "{\"name\":\"%s\",\"ansicht\":\"%s\"}", tvs_taste_name(t), aktuell->name);
    taste_zeit = tvs_uptime_ms();
    taste_kernel = tvs_eingabe_zeitstempel_ms;
    taste_zeichnen = 0;
    /* Bild direkt nach der Verarbeitung zeichnen, statt bis zu einem Bildtakt (33 ms) zu warten. */
    lv_display_t *anz = lv_display_get_default();
    if(anz && lv_display_get_refr_timer(anz)) lv_timer_ready(lv_display_get_refr_timer(anz));
    if(aktuell->taste && aktuell->taste(t)) return;
    int liste = aktuell->spalten == 1 && aktuell->wert;
    switch(t) {
        case TVS_TASTE_HOCH: bewege(0, -1); break;
        case TVS_TASTE_RUNTER: bewege(0, 1); break;
        case TVS_TASTE_LINKS: if(liste) aktuell->wert(fokus, -1); else bewege(-1, 0); break;
        case TVS_TASTE_RECHTS: if(liste) aktuell->wert(fokus, 1); else bewege(1, 0); break;
        case TVS_TASTE_OK: if(aktuell->ok && anzahl) aktuell->ok(fokus); break;
        case TVS_TASTE_ZURUECK: if(aktuell->zurueck) aktuell->zurueck(); break;
        case TVS_TASTE_START: wechsle(startansicht(), 0); break;  /* immer Startseite, erste Kachel */
        case TVS_TASTE_MENUE: if(!wiederherstellung() && !installer_modus() && aktuell != &A_EINST) wechsle(&A_EINST, 0); break;
        case TVS_TASTE_SEITE_VOR: blaettere(1); break;
        case TVS_TASTE_SEITE_ZURUECK: blaettere(-1); break;
        default: break;
    }
}

/* ---------- Messung: Bildaufbau und Taste bis Bild ---------- */
static void zeichnen_beginnt(lv_event_t *e)
{
    (void)e;
    bild_beginn = tvs_uptime_ms();
    if(taste_zeit && !taste_zeichnen) taste_zeichnen = bild_beginn;
}

static void ungueltig(lv_event_t *e)
{
    const lv_area_t *a = lv_event_get_param(e);
    if(a) flaeche_bild += (unsigned long)lv_area_get_size(a);
}

static void zeichnen_fertig(lv_event_t *e)
{
    (void)e;
    unsigned long jetzt = tvs_uptime_ms();
    if(bild_beginn) {
        bildzeit[bildzeit_i] = (int)(jetzt - bild_beginn);
        bildzeit_i = (bildzeit_i + 1) % PROBEN;
        if(bildzeit_n < PROBEN) bildzeit_n++;
        bild_beginn = 0;
    }
    unsigned long flaeche = flaeche_bild;
    flaeche_summe += flaeche_bild;
    bilder_summe++;
    flaeche_bild = 0;
    if(!taste_zeit) return;
    int ms = (int)(jetzt - taste_zeit);
    /* eingang: Kernel bis Programm (Warteschlange, Hauptschleife); verarbeitung: Programm bis Zeichenbeginn
     * (Reaktion auf die Taste, Warten auf den Bildtakt); bild: Zeichnen; ms = verarbeitung + bild (Grundlage der
     * Rueckfallregel wie bisher); gesamt: Kernel bis fertiges Bild. -1 = nicht bekannt. */
    int eingang = taste_kernel && taste_kernel <= taste_zeit ? (int)(taste_zeit - taste_kernel) : -1;
    int verarbeitung = taste_zeichnen ? (int)(taste_zeichnen - taste_zeit) : -1;
    taste_zeit = 0;
    taste_zeichnen = 0;
    /* Waehrend der Wiedergabe misst die Latenz vor allem die Last des Videodekoders, nicht die der Oberflaeche;
     * ein Stufenwechsel wuerde ausserdem die Ansicht neu aufbauen und den Film von vorn beginnen lassen
     * (gefunden in abnahme-05, Teil X). Daher dort keine Proben fuer die Rueckfallregel und kein Wechsel. */
    int im_spieler = aktuell == &A_SPIELER;
    if(!im_spieler) {
        proben[proben_i] = ms;
        proben_i = (proben_i + 1) % PROBEN;
        if(proben_n < PROBEN) proben_n++;
    }
    tvs_ereignis("latenz", "{\"ms\":%d,\"stufe\":%d,\"bild_ms\":%d,\"eingang_ms\":%d,\"verarbeitung_ms\":%d,\"gesamt_ms\":%d,\"flaeche_px\":%lu}", ms, stufe,
                 bildzeit[(bildzeit_i + PROBEN - 1) % PROBEN], eingang, verarbeitung, eingang >= 0 ? eingang + ms : -1, flaeche);
    /* Rueckfall: nur in der automatischen Wahl und erst mit vollem Messfenster. */
    if(!im_spieler && einst->darstellung == TVS_DARSTELLUNG_AUTO && proben_n >= PROBEN && stufe > 0) {
        int p = p95(proben, proben_n);
        if(p >= GRENZE_MS) {
            einst->gemessen = stufe - 1;
            einst->gemessen_p95 = p;
            char w[8];
            snprintf(w, sizeof(w), "%d", einst->gemessen);
            speichere("darstellung.gemessen", w);
            setze_stufe(stufe - 1, "rueckfall", p);
        }
    }
}

/* Startmessung: je Stufe acht Fokuswechsel mit sofortigem Zeichnen, hoechste Stufe unter der Grenze gewinnt. */
static int miss_stufe(int s, int *median)
{
    setze_stufe(s, "probe", 0);
    int werte[PROBEN], n = 0;
    /* Testeingriff (Emulator): jedes Messbild 1,5 s langsamer, wie eine normale, aber langwierige Messung auf
     * schwacher Hardware. 8 Bilder je Stufe ergeben 12 s, mehr als die Pulsfrist von 10 s; jedes einzelne Bild
     * bleibt darunter. Die gemessenen Bildzeiten (und damit die Wahl der Stufe) enthalten die Pause nicht. */
    static int langsam = -1;
    if(langsam < 0) langsam = hal && hal->bsp && tvs_eingriff_hat(hal->bsp->testeingriff(), "messung-langsam");
    lv_refr_now(NULL);
    tvs_puls();
    for(int k = 0; k < 8; k++) {
        fokus = (fokus + 1) % (anzahl ? anzahl : 1);
        for(int i = 0; i < anzahl; i++) lv_obj_remove_state(elemente[i], LV_STATE_FOCUSED);
        if(anzahl) lv_obj_add_state(elemente[fokus], LV_STATE_FOCUSED);
        unsigned long t0 = tvs_uptime_ms();
        lv_refr_now(NULL);
        werte[n++] = (int)(tvs_uptime_ms() - t0);
        if(langsam) usleep(1500000);
        /* Jedes gezeichnete Bild ist Fortschritt: Lebenszeichen fuer den Watchdog. */
        tvs_puls();
    }
    if(langsam) tvs_ereignis("testeingriff", "{\"art\":\"messung-langsam\",\"stufe\":%d,\"bilder\":%d}", s, n);
    int s_[PROBEN];
    memcpy(s_, werte, sizeof(int) * (size_t)n);
    for(int i = 1; i < n; i++) for(int k = i; k > 0 && s_[k - 1] > s_[k]; k--) { int x = s_[k]; s_[k] = s_[k - 1]; s_[k - 1] = x; }
    *median = s_[n / 2];
    int p = p95(werte, n);
    tvs_ereignis("darstellung_mess", "{\"stufe\":%d,\"name\":\"%s\",\"bilder\":%d,\"median_ms\":%d,\"p95_ms\":%d,\"rss_kb\":%ld,\"ok\":%d}", s,
                 TVS_DARSTELLUNG_NAMEN[s], n, *median, p, tvs_rss_kb(), p < GRENZE_MS);
    return p;
}

static void darstellung_waehlen(void)
{
    faehigkeiten_pruefen();
    if(einst->darstellung != TVS_DARSTELLUNG_AUTO) {
        setze_stufe(einst->darstellung, "fest", 0);
        return;
    }
    if(einst->gemessen >= 0 && einst->gemessen <= hoechste) {
        setze_stufe(einst->gemessen, "gespeichert", einst->gemessen_p95);
        return;
    }
    int gewaehlt = 0, p = 0, median;
    for(int s = hoechste; s >= 0; s--) {
        p = miss_stufe(s, &median);
        if(p < GRENZE_MS || s == 0) { gewaehlt = s; break; }
    }
    einst->gemessen = gewaehlt;
    einst->gemessen_p95 = p;
    char w[8];
    snprintf(w, sizeof(w), "%d", gewaehlt);
    speichere("darstellung.gemessen", w);
    fokus = 0;
    setze_stufe(gewaehlt, "messung", p);
}

/* Auslastung des ganzen Gastsystems seit der letzten Messung (alle Kerne, /proc/stat), in Prozent. */
static double gast_cpu(void)
{
    static unsigned long long alt_summe, alt_leer;
    unsigned long long w[8] = { 0 };
    FILE *f = fopen("/proc/stat", "r");
    if(!f) return -1;
    int n = fscanf(f, "cpu %llu %llu %llu %llu %llu %llu %llu %llu", &w[0], &w[1], &w[2], &w[3], &w[4], &w[5], &w[6], &w[7]);
    fclose(f);
    if(n < 4) return -1;
    unsigned long long summe = 0, leer = w[3] + w[4];
    for(int i = 0; i < 8; i++) summe += w[i];
    double p = alt_summe && summe > alt_summe ? 100.0 * (1.0 - (double)(leer - alt_leer) / (double)(summe - alt_summe)) : -1;
    alt_summe = summe;
    alt_leer = leer;
    return p;
}

static void messung(void)
{
    double last = 0;
    FILE *f = fopen("/proc/loadavg", "r");
    if(f) { if(fscanf(f, "%lf", &last) != 1) last = 0; fclose(f); }
    tvs_ereignis("mess", "{\"uptime_ms\":%lu,\"rss_kb\":%ld,\"mem_total_kb\":%ld,\"mem_avail_kb\":%ld,\"last1\":%.2f,\"stufe\":%d,"
                 "\"taste_p95_ms\":%d,\"bild_p95_ms\":%d,\"bilder\":%lu,\"flaeche_kpx\":%lu,\"ansicht\":\"%s\",\"gast_cpu_prozent\":%.1f}",
                 tvs_uptime_ms(), tvs_rss_kb(), meminfo("MemTotal"), meminfo("MemAvailable"), last, stufe, p95(proben, proben_n),
                 p95(bildzeit, bildzeit_n), bilder_summe, flaeche_summe / 1000, aktuell ? aktuell->name : "", gast_cpu());
    bilder_summe = 0;
    flaeche_summe = 0;
}

void tvs_oberflaeche_takt(void)
{
    if(aktuell == &A_SPIELER) spieler_bildtakt();
    unsigned long jetzt = tvs_uptime_ms();
    if(jetzt - letzter_takt >= 500) {
        letzter_takt = jetzt;
        if(aktuell && aktuell->takt) aktuell->takt();
    }
    if(jetzt - letzte_messung >= 10000) {
        letzte_messung = jetzt;
        messung();
    }
}

void tvs_oberflaeche_start(tvs_hal_t *h, tvs_einstellungen_t *e)
{
    hal = h;
    einst = e;
    tvs_texte_sprache(e->sprache);
    stile_anlegen(0);
    schriften_laden();
    tv_start();
    letzte_messung = tvs_uptime_ms();
    lv_display_t *d = hal->anzeige->display();
    lv_display_add_event_cb(d, zeichnen_beginnt, LV_EVENT_RENDER_START, NULL);
    lv_display_add_event_cb(d, zeichnen_fertig, LV_EVENT_RENDER_READY, NULL);
    lv_display_add_event_cb(d, ungueltig, LV_EVENT_INVALIDATE_AREA, NULL);
    wechsle(startansicht(), 0);
    darstellung_waehlen();
    messung();
}
