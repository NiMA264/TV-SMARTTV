/* Pruefstand der TV-Oberflaeche auf dem Bauhost: echter Oberflaechencode (ansichten.c, fernsehen.c, texte.c,
 * einstellungen.c), echtes LVGL, echte Empfangsschicht mit der simulierten Anlage. Ersetzt sind nur Anzeige
 * (Speicherbild statt DRM), Eingabe (Tasten aus einem Ablauf statt evdev) und Datenpartition (Ordner).
 * Kein Nachweis fuer einen Fernseher: er zeigt, dass Bedienung, Suchlauf, Senderliste und EPG im Programm
 * zusammenspielen.
 *
 * Aufruf: pruefstand PROFIL DATENORDNER BILDORDNER < ABLAUF
 * Ablauf, je Zeile:  taste NAME | warte EREIGNIS [TEXT] | bild NAME | pause MS | # Kommentar
 * Ausgabe: Ereigniszeilen "TVS:<name> <json>" wie im Abbild, dazu "PRUEF:..." fuer den Ablauf. Exitcode 0 = alles
 * erwartete eingetreten. */
#define _GNU_SOURCE
#include <errno.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/statvfs.h>
#include <time.h>
#include <unistd.h>
#include "app/app.h"

#define BREITE 1280
#define HOEHE 720

/* ---------- Ersatz fuer main.c, protokoll.c, stillstand.c ---------- */
static char letzte[64][512];
static int letzte_n;

unsigned long tvs_uptime_ms(void)
{
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (unsigned long)t.tv_sec * 1000ul + (unsigned long)(t.tv_nsec / 1000000);
}
long tvs_rss_kb(void) { return 0; }
void tvs_puls(void) {}
void tvs_taetigkeit(const char *art, const char *name) { (void)art; (void)name; }
void tvs_stillstand_wiedergabe(const tvs_video_t *v, tvs_wiedergabe_t *w) { (void)v; (void)w; }
void tvs_protokoll_start(const tvs_speicher_t *s) { (void)s; }
int tvs_eingriff_hat(const char *liste, const char *name) { (void)liste; (void)name; return 0; }
unsigned long tvs_eingabe_zeitstempel_ms;   /* sonst hal.c */
int tvs_lies_datei(const char *pfad, char *ziel, size_t n)   /* sonst hintergrund.c */
{
    FILE *f = fopen(pfad, "r");
    if(!f || !n) { if(f) fclose(f); return -1; }
    size_t k = fread(ziel, 1, n - 1, f);
    ziel[k] = 0;
    fclose(f);
    return 0;
}

const char *tvs_json(const char *text)
{
    static char puf[4][1024];
    static int k;
    char *z = puf[k = (k + 1) % 4];
    size_t n = 0;
    for(; text && *text && n + 7 < sizeof(puf[0]); text++) {
        unsigned char c = (unsigned char)*text;
        if(c == '"' || c == '\\') { z[n++] = '\\'; z[n++] = (char)c; }
        else if(c == '\n') { z[n++] = '\\'; z[n++] = 'n'; }
        else if(c < 0x20) n += (size_t)snprintf(z + n, 7, "\\u%04x", c);
        else z[n++] = (char)c;
    }
    z[n] = 0;
    return z;
}

void tvs_ereignis(const char *name, const char *fmt, ...)
{
    char json[480];
    va_list v;
    va_start(v, fmt);
    vsnprintf(json, sizeof(json), fmt, v);
    va_end(v);
    snprintf(letzte[letzte_n % 64], sizeof(letzte[0]), "%s %s", name, json);
    letzte_n++;
    printf("TVS:%s %s\n", name, json);
    fflush(stdout);
}

/* ---------- Anzeige: Speicherbild ---------- */
static lv_display_t *anzeige_d;
static uint8_t *bild;
static void flush(lv_display_t *d, const lv_area_t *a, uint8_t *px) { (void)a; (void)px; lv_display_flush_ready(d); }
static int a_start(const tvs_profil_t *p)
{
    (void)p;
    bild = calloc(BREITE * HOEHE, 4);
    anzeige_d = lv_display_create(BREITE, HOEHE);
    lv_display_set_buffers(anzeige_d, bild, NULL, BREITE * HOEHE * 4, LV_DISPLAY_RENDER_MODE_DIRECT);
    lv_display_set_flush_cb(anzeige_d, flush);
    return 0;
}
static lv_display_t *a_display(void) { return anzeige_d; }
static int a_breite(void) { return BREITE; }
static int a_hoehe(void) { return HOEHE; }
static const tvs_anzeige_t anzeige = { "pruefstand", a_start, a_display, a_breite, a_hoehe };

static tvs_taste_t e_lies(void) { return TVS_TASTE_KEINE; }
static int e_start(const tvs_profil_t *p) { (void)p; return 0; }
static int e_geraete(void) { return 0; }
static const tvs_eingabe_t eingabe = { "pruefstand", e_start, e_lies, e_geraete };

/* ---------- Datenpartition: Ordner ---------- */
static char daten[256];
static int s_start(const tvs_profil_t *p) { (void)p; return 0; }
static const char *s_pfad(void) { return daten; }
static int s_bestaendig(void) { return 1; }
static int s_schreibe(const char *name, const char *inhalt)
{
    char p[512], t[520];
    snprintf(p, sizeof(p), "%s/%s", daten, name);
    snprintf(t, sizeof(t), "%s.neu", p);
    FILE *f = fopen(t, "w");
    if(!f) return -1;
    int ok = fputs(inhalt, f) >= 0;
    ok = fclose(f) == 0 && ok;
    return ok && rename(t, p) == 0 ? 0 : -1;
}
static char *s_lies(const char *name)
{
    char p[512];
    snprintf(p, sizeof(p), "%s/%s", daten, name);
    FILE *f = fopen(p, "r");
    if(!f) return NULL;
    fseek(f, 0, SEEK_END);
    long n = ftell(f);
    fseek(f, 0, SEEK_SET);
    char *z = n >= 0 ? malloc((size_t)n + 1) : NULL;
    if(z && fread(z, 1, (size_t)n, f) == (size_t)n) z[n] = 0;
    else { free(z); z = NULL; }
    fclose(f);
    return z;
}
static int s_entferne(const char *name)
{
    char p[512];
    snprintf(p, sizeof(p), "%s/%s", daten, name);
    return unlink(p);
}
static int s_belegung(unsigned long long *frei, unsigned long long *gesamt)
{
    struct statvfs v;
    if(statvfs(daten, &v) != 0) return -1;
    *frei = (unsigned long long)v.f_bavail * v.f_frsize;
    *gesamt = (unsigned long long)v.f_blocks * v.f_frsize;
    return 0;
}
static const tvs_speicher_t speicher = { "ordner", s_start, s_pfad, s_bestaendig, s_schreibe, s_lies, s_entferne, s_belegung };

/* Empfang wie hal.c (waehle_empfang), damit der Pruefstand dieselben Profilwerte nutzt */
static void empfang_waehlen(tvs_hal_t *h, const tvs_profil_t *p)
{
    tvs_modulstatus_t *st = &h->status[TVS_MODUL_EMPFANG];
    st->schnittstelle = "empfang";
    st->art = tvs_profil_wert(p, "empfang", "");
    if(strcmp(st->art, "simuliert")) { snprintf(st->grund, sizeof(st->grund), "%s", !strcmp(st->art, "keins") ? "Geraet ohne nutzbaren Tuner" : "im Profil nicht festgelegt"); return; }
    char g[48];
    h->tuner = tvs_tuner_sim.oeffne(tvs_profil_wert(p, "empfang.ort", ""), g, sizeof(g));
    if(!h->tuner) { snprintf(st->grund, sizeof(st->grund), "%s", g); return; }
    h->empfang = &tvs_tuner_sim;
    st->bereit = 1;
}

/* ---------- Ablauf ---------- */
static void schleife(unsigned long ms)
{
    unsigned long ende = tvs_uptime_ms() + ms;
    do {
        tvs_oberflaeche_takt();
        lv_timer_handler();
        usleep(5000);
    } while(tvs_uptime_ms() < ende);
}

static int gesehen_ab;
static int warte(const char *name, const char *text, unsigned long max_ms)
{
    unsigned long ende = tvs_uptime_ms() + max_ms;
    for(;;) {
        for(int i = gesehen_ab; i < letzte_n; i++) {
            const char *e = letzte[i % 64];
            size_t k = strlen(name);
            /* Ab dem gefundenen Ereignis weitersuchen: eine zweite Zeile darf dasselbe Ereignis weiter pruefen */
            if(!strncmp(e, name, k) && e[k] == ' ' && (!text || strstr(e + k, text))) { gesehen_ab = i; return 1; }
        }
        if(tvs_uptime_ms() > ende) return 0;
        schleife(20);
    }
}

static int speichere_bild(const char *ordner, const char *name)
{
    lv_obj_invalidate(lv_screen_active());
    lv_refr_now(NULL);
    char p[512];
    snprintf(p, sizeof(p), "%s/%s.ppm", ordner, name);
    FILE *f = fopen(p, "wb");
    if(!f) return -1;
    fprintf(f, "P6\n%d %d\n255\n", BREITE, HOEHE);
    for(int i = 0; i < BREITE * HOEHE; i++) {
        uint8_t rgb[3] = { bild[i * 4 + 2], bild[i * 4 + 1], bild[i * 4 + 0] };   /* XRGB8888, kleines Endian: B G R X */
        fwrite(rgb, 1, 3, f);
    }
    fclose(f);
    return 0;
}

int main(int argc, char **argv)
{
    if(argc != 4) { fprintf(stderr, "Aufruf: pruefstand PROFIL DATENORDNER BILDORDNER < ABLAUF\n"); return 2; }
    snprintf(daten, sizeof(daten), "%s", argv[2]);
    mkdir(daten, 0755);
    lv_init();
    lv_tick_set_cb((lv_tick_get_cb_t)tvs_uptime_ms);
    tvs_profil_t *p = tvs_profil_lade(argv[1]);
    if(!p) { fprintf(stderr, "Profil %s fehlt\n", argv[1]); return 2; }
    static tvs_hal_t hal;
    hal.profil = p;
    static const char *const NAMEN[TVS_MODUL_ANZAHL] = { "anzeige", "eingabe", "audio", "netz", "speicher", "video",
                                                         "bootloader", "update", "bsp", "empfang" };
    for(int i = 0; i < TVS_MODUL_ANZAHL; i++) { hal.status[i].schnittstelle = NAMEN[i]; hal.status[i].art = ""; }
    anzeige.start(p);
    hal.anzeige = &anzeige; hal.eingabe = &eingabe; hal.speicher = &speicher;
    hal.status[TVS_MODUL_ANZEIGE] = (tvs_modulstatus_t){ "anzeige", "pruefstand", 1, "" };
    hal.status[TVS_MODUL_SPEICHER] = (tvs_modulstatus_t){ "speicher", "ordner", 1, "" };
    empfang_waehlen(&hal, p);
    static tvs_einstellungen_t einst;
    tvs_einstellungen_vorgabe(&einst);
    einst.darstellung = tvs_profil_zahl(p, "pruefstand.darstellung", 1);
    tvs_oberflaeche_start(&hal, &einst);
    schleife(200);

    char z[512];
    int fehler = 0, nr = 0;
    while(fgets(z, sizeof(z), stdin)) {
        z[strcspn(z, "\r\n")] = 0;
        if(!z[0] || z[0] == '#') continue;
        nr++;
        char was[16] = "", a1[128] = "", a2[256] = "";
        int n = sscanf(z, "%15s %127s %255[^\n]", was, a1, a2);
        if(!strcmp(was, "taste")) {
            tvs_taste_t t = tvs_taste_aus_name(a1);
            if(t == TVS_TASTE_KEINE) { printf("PRUEF:fehler Zeile %d: Taste %s unbekannt\n", nr, a1); fehler = 1; continue; }
            tvs_oberflaeche_taste(t);
            schleife(60);
        } else if(!strcmp(was, "warte")) {
            int ok = warte(a1, n >= 3 ? a2 : NULL, 60000);
            printf("PRUEF:%s %s %s\n", ok ? "ok" : "fehlt", a1, n >= 3 ? a2 : "");
            if(!ok) fehler = 1;
        } else if(!strcmp(was, "bild")) {
            int ok = speichere_bild(argv[3], a1) == 0;
            printf("PRUEF:bild %s %s\n", a1, ok ? "ok" : "fehler");
            if(!ok) fehler = 1;
        } else if(!strcmp(was, "pause")) {
            schleife((unsigned long)atol(a1));
        } else {
            printf("PRUEF:fehler Zeile %d: %s\n", nr, z);
            fehler = 1;
        }
    }
    if(hal.tuner) hal.empfang->schliesse(hal.tuner);
    printf("PRUEF:ende %s\n", fehler ? "FEHLER" : "bestanden");
    return fehler;
}
