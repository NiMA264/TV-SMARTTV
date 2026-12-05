/* Einstellungen in <daten>/einstellungen.conf.
 *
 * Format 2: Zeilen schluessel=wert, erste Wertzeile format=2, letzte Zeile pruefsumme=<CRC-32 aller Bytes davor>.
 * Geschrieben wird atomar (temporaere Datei, fsync, rename). Vor jedem Schreiben wird die bisherige gueltige
 * Fassung als einstellungen.alt gesichert. Beim Laden gilt: Hauptdatei gueltig -> Hauptdatei; sonst gueltige
 * Sicherung; sonst Vorgaben. Dateien aus 0.7.0 (ohne format und pruefsumme) werden uebernommen, wenn jede Zeile gilt.
 */
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include "app.h"

#define DATEI "einstellungen.conf"
#define SICHERUNG "einstellungen.alt"
#define FORMAT 2

const char *const TVS_DARSTELLUNG_NAMEN[4] = { "flach", "glas", "milchglas", "raum" };
static int testabbruch;

void tvs_einstellungen_testabbruch(int an) { testabbruch = an; }

void tvs_einstellungen_vorgabe(tvs_einstellungen_t *e)
{
    memset(e, 0, sizeof(*e));
    e->sprache = TVS_SPRACHE_DE;
    e->schrift_gross = 0;
    e->lautstaerke = 70;
    e->darstellung = TVS_DARSTELLUNG_AUTO;
    e->gemessen = -1;
    e->gemessen_p95 = 0;
    e->netz.statisch = 0;
    e->netz.praefix = 24;
}

static unsigned long crc32(const char *d, size_t n)
{
    unsigned long c = 0xFFFFFFFFUL;
    for(size_t i = 0; i < n; i++) {
        c ^= (unsigned char)d[i];
        for(int k = 0; k < 8; k++) c = (c >> 1) ^ (0xEDB88320UL & (0UL - (c & 1)));
    }
    return c ^ 0xFFFFFFFFUL;
}

int tvs_ipv4_gueltig(const char *s)
{
    int teile = 0;
    const char *p = s;
    if(!*p) return 0;
    while(*p) {
        if(*p < '0' || *p > '9') return 0;
        int v = 0, ziffern = 0;
        while(*p >= '0' && *p <= '9') { v = v * 10 + (*p - '0'); p++; if(++ziffern > 3) return 0; }
        if(v > 255) return 0;
        teile++;
        if(*p == '.') { p++; if(!*p) return 0; }
        else if(*p) return 0;
    }
    return teile == 4;
}

static int zahl(const char *w, int min, int max, int *ziel)
{
    char *ende;
    if(!*w) return -1;
    long v = strtol(w, &ende, 10);
    if(*ende || v < min || v > max) return -1;
    *ziel = (int)v;
    return 0;
}

/* Wendet eine Zeile an. 0 = gueltig, -1 = ungueltig, 1 = unbekannter Schluessel. */
static int wende_an(tvs_einstellungen_t *e, const char *k, const char *w)
{
    if(!strcmp(k, "sprache")) {
        if(strcmp(w, "de") && strcmp(w, "en")) return -1;
        e->sprache = tvs_sprache_aus_kuerzel(w);
    } else if(!strcmp(k, "schrift")) {
        if(!strcmp(w, "gross")) e->schrift_gross = 1;
        else if(!strcmp(w, "normal")) e->schrift_gross = 0;
        else return -1;
    } else if(!strcmp(k, "lautstaerke")) {
        return zahl(w, 0, 100, &e->lautstaerke);
    } else if(!strcmp(k, "darstellung")) {
        if(!strcmp(w, "auto")) { e->darstellung = TVS_DARSTELLUNG_AUTO; return 0; }
        for(int i = 0; i < 4; i++) if(!strcmp(w, TVS_DARSTELLUNG_NAMEN[i])) { e->darstellung = i; return 0; }
        return -1;
    } else if(!strcmp(k, "darstellung.gemessen")) {
        if(!*w) { e->gemessen = -1; return 0; }
        return zahl(w, 0, 3, &e->gemessen);
    } else if(!strcmp(k, "darstellung.p95_ms")) {
        return zahl(w, 0, 100000, &e->gemessen_p95);
    } else if(!strcmp(k, "netz.modus")) {
        if(!strcmp(w, "dhcp")) e->netz.statisch = 0;
        else if(!strcmp(w, "statisch")) e->netz.statisch = 1;
        else return -1;
    } else if(!strcmp(k, "netz.adresse") || !strcmp(k, "netz.gateway") || !strcmp(k, "netz.dns")) {
        if(*w && !tvs_ipv4_gueltig(w)) return -1;
        char *z = !strcmp(k, "netz.adresse") ? e->netz.ipv4 : !strcmp(k, "netz.gateway") ? e->netz.gateway : e->netz.dns;
        snprintf(z, 16, "%s", w);
    } else if(!strcmp(k, "netz.praefix")) {
        return zahl(w, 1, 32, &e->netz.praefix);
    } else {
        return 1;
    }
    return 0;
}

int tvs_einstellungen_lies_text(const char *text, tvs_einstellungen_t *e, int *format)
{
    tvs_einstellungen_vorgabe(e);
    *format = 0;
    if(!text || !*text) return -1;
    size_t laenge = strlen(text);
    if(laenge > 8192) return -1;
    const char *p = strstr(text, "pruefsumme=");
    while(p && p != text && p[-1] != '\n') p = strstr(p + 1, "pruefsumme=");
    char *kopie = strdup(text);
    if(!kopie) return -1;
    if(p) {
        /* Format 2: Pruefsumme muss die letzte Zeile sein und stimmen. */
        char *ende;
        unsigned long erwartet = strtoul(p + 11, &ende, 16);
        if(ende == p + 11 || (*ende && strcmp(ende, "\n"))) { free(kopie); return -1; }
        if(crc32(text, (size_t)(p - text)) != erwartet) { free(kopie); return -1; }
        kopie[p - text] = 0;
        *format = FORMAT;
    } else {
        *format = 1;
    }
    int fehler = 0, format_gesehen = 0;
    char *rest = kopie, *zeile;
    while((zeile = strsep(&rest, "\n"))) {
        if(!*zeile || *zeile == '#') continue;
        char *w = strchr(zeile, '=');
        if(!w) { fehler = 1; break; }
        *w++ = 0;
        if(!strcmp(zeile, "format")) {
            if(*format != FORMAT || strcmp(w, "2")) { fehler = 1; break; }
            format_gesehen = 1;
            continue;
        }
        int r = wende_an(e, zeile, w);
        /* Format 1 kannte nur drei Schluessel; ein unbekannter gilt dort als Fehler. Neuere Fassungen
         * duerfen Schluessel ergaenzen, die diese Fassung ueberliest. */
        if(r < 0 || (r > 0 && *format == 1)) { fehler = 1; break; }
        if(*format == 1 && strcmp(zeile, "sprache") && strcmp(zeile, "schrift") && strcmp(zeile, "lautstaerke")) { fehler = 1; break; }
    }
    free(kopie);
    if(*format == FORMAT && !format_gesehen) fehler = 1;
    if(e->netz.statisch && (!e->netz.ipv4[0] || !e->netz.gateway[0])) fehler = 1;
    if(fehler) {
        tvs_einstellungen_vorgabe(e);
        return -1;
    }
    return 0;
}

void tvs_einstellungen_text(const tvs_einstellungen_t *e, char *ziel, size_t n)
{
    char d[16];
    if(e->darstellung == TVS_DARSTELLUNG_AUTO) snprintf(d, sizeof(d), "auto");
    else snprintf(d, sizeof(d), "%s", TVS_DARSTELLUNG_NAMEN[e->darstellung & 3]);
    char gem[12] = "";
    if(e->gemessen >= 0) snprintf(gem, sizeof(gem), "%d", e->gemessen);
    int l = snprintf(ziel, n,
                     "# TV-SMARTTV Einstellungen. Nicht von Hand aendern: die Pruefsumme schuetzt den Inhalt.\n"
                     "format=%d\nsprache=%s\nschrift=%s\nlautstaerke=%d\ndarstellung=%s\n"
                     "darstellung.gemessen=%s\ndarstellung.p95_ms=%d\n"
                     "netz.modus=%s\nnetz.adresse=%s\nnetz.praefix=%d\nnetz.gateway=%s\nnetz.dns=%s\n",
                     FORMAT, tvs_sprache_kuerzel(e->sprache), e->schrift_gross ? "gross" : "normal", e->lautstaerke, d,
                     gem, e->gemessen_p95, e->netz.statisch ? "statisch" : "dhcp", e->netz.ipv4, e->netz.praefix,
                     e->netz.gateway, e->netz.dns);
    if(l < 0 || (size_t)l >= n - 24) { if(n) ziel[0] = 0; return; }
    snprintf(ziel + l, n - (size_t)l, "pruefsumme=%08lx\n", crc32(ziel, (size_t)l));
}

tvs_einst_quelle_t tvs_einstellungen_lade(const tvs_speicher_t *s, tvs_einstellungen_t *e)
{
    tvs_einstellungen_vorgabe(e);
    if(!s) return TVS_EINST_KEINE;
    int format;
    char *haupt = s->lies(DATEI);
    if(haupt && tvs_einstellungen_lies_text(haupt, e, &format) == 0) {
        free(haupt);
        return format == 1 ? TVS_EINST_FORMAT1 : TVS_EINST_DATEI;
    }
    char *alt = s->lies(SICHERUNG);
    int ok = alt && tvs_einstellungen_lies_text(alt, e, &format) == 0;
    int gab_datei = haupt != NULL || alt != NULL;
    free(haupt);
    free(alt);
    if(ok) return TVS_EINST_SICHERUNG;
    tvs_einstellungen_vorgabe(e);
    return gab_datei ? TVS_EINST_FEHLER : TVS_EINST_KEINE;
}

const char *tvs_einstellungen_quelle(tvs_einst_quelle_t q)
{
    switch(q) {
        case TVS_EINST_DATEI: return "datei";
        case TVS_EINST_KEINE: return "vorgabe";
        case TVS_EINST_SICHERUNG: return "sicherung";
        case TVS_EINST_FORMAT1: return "datei_format1";
        default: return "vorgabe_nach_fehler";
    }
}

int tvs_einstellungen_speichere(const tvs_speicher_t *s, const tvs_einstellungen_t *e)
{
    if(!s) return -1;
    char neu[1024];
    tvs_einstellungen_text(e, neu, sizeof(neu));
    if(!neu[0]) return -1;
    /* Bisherige gueltige Fassung sichern, bevor sie ersetzt wird. */
    char *bisher = s->lies(DATEI);
    if(bisher) {
        tvs_einstellungen_t probe;
        int format;
        if(tvs_einstellungen_lies_text(bisher, &probe, &format) == 0 && strcmp(bisher, neu) != 0)
            s->schreibe_atomar(SICHERUNG, bisher);
        free(bisher);
    }
    if(testabbruch) {
        /* Stromausfall mitten im Schreiben nachstellen: halbe temporaere Datei, dann sofort Ende. */
        char pfad[256];
        snprintf(pfad, sizeof(pfad), "%s/%s.neu", s->datenpfad(), DATEI);
        int fd = open(pfad, O_WRONLY | O_CREAT | O_TRUNC, 0644);
        if(fd >= 0) {
            ssize_t r = write(fd, neu, strlen(neu) / 2);
            (void)r;
            fsync(fd);
            close(fd);
        }
        tvs_ereignis("testeingriff", "{\"art\":\"einstellungen-abbruch\"}");
        _exit(70);
    }
    return s->schreibe_atomar(DATEI, neu);
}

void tvs_einstellungen_json(const tvs_einstellungen_t *e, char *ziel, size_t n)
{
    snprintf(ziel, n,
             "{\"sprache\":\"%s\",\"schrift\":\"%s\",\"lautstaerke\":%d,\"darstellung\":\"%s\",\"gemessen\":%d,"
             "\"netz\":{\"modus\":\"%s\",\"adresse\":\"%s\",\"praefix\":%d,\"gateway\":\"%s\",\"dns\":\"%s\"}}",
             tvs_sprache_kuerzel(e->sprache), e->schrift_gross ? "gross" : "normal", e->lautstaerke,
             e->darstellung == TVS_DARSTELLUNG_AUTO ? "auto" : TVS_DARSTELLUNG_NAMEN[e->darstellung & 3], e->gemessen,
             e->netz.statisch ? "statisch" : "dhcp", e->netz.ipv4, e->netz.praefix, e->netz.gateway, e->netz.dns);
}
